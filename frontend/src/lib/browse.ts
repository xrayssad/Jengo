import type { Listing } from "./api";
import { prepareFreshView } from "./viewState";
import { readScoped, writeScoped } from "./userScope";
import { VERIFIED_BOOST } from "./productFlags";
import { moveInAmount } from "./pricing";
import { pricePerM2Of } from "./plots";

export const REGIONS = [
  "Dar es Salaam",
  "Mwanza",
  "Arusha",
  "Dodoma",
  "Mbeya",
  "Morogoro",
  "Zanzibar",
] as const;

export type SortKey = "new" | "price_asc" | "price_desc" | "views" | "featured" | "verified" | "price_sqm" | "photos";
export type ViewMode = "grid" | "large";

export const VIEW_KEY = "jengo_listing_view";
const STATE_PREFIX = "jengo_browse:";

export type BrowsePersist = {
  region: string;
  sort: SortKey;
  view: ViewMode;
  y: number;
  nearLat?: number | null;
  nearLng?: number | null;
  verifiedOnly?: boolean;
};

export type NearPoint = { lat: number; lng: number };

const SORTS = new Set<SortKey>(["new", "price_asc", "price_desc", "views", "featured", "verified", "price_sqm", "photos"]);

export function asView(value: unknown): ViewMode {
  return value === "grid" ? "grid" : "large";
}

export function readView(): ViewMode {
  if (typeof window === "undefined") return "large";
  try {
    return asView(readScoped("view"));
  } catch {
    return "large";
  }
}

export function writeView(mode: ViewMode) {
  try {
    writeScoped("view", mode);
  } catch {
    /* ignore */
  }
}

export function browseKey(path: string) {
  return `${STATE_PREFIX}${path || "/"}`;
}

export function readBrowse(path: string): BrowsePersist | null {
  if (typeof window === "undefined") return null;
  prepareFreshView();
  try {
    const raw = sessionStorage.getItem(browseKey(path));
    if (!raw) return null;
    const data = JSON.parse(raw) as BrowsePersist;
    if (!data || typeof data !== "object") return null;
    return data;
  } catch {
    return null;
  }
}

const REGION_KEY = "jengo_region";
const RECENT_KEY = "jengo_recent_regions";

/** The chosen region is not stored. A reload always starts blank. */
export function readRememberedRegion() {
  return "";
}

export function writeRememberedRegion(_region: string) {
  /* selection stays in memory and history only */
}

export function readRecentRegions(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(readScoped("recent_regions") || "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string" && item !== "all" && item !== "near") : [];
  } catch {
    return [];
  }
}

export function pushRecentRegion(name: string) {
  if (!name || name === "all" || name === "near") return;
  const next = [name, ...readRecentRegions().filter((item) => item !== name)].slice(0, 5);
  try {
    writeScoped("recent_regions", JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function writeBrowse(path: string, data: BrowsePersist) {
  try {
    sessionStorage.setItem(browseKey(path), JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

export function isSortKey(value: string): value is SortKey {
  return SORTS.has(value as SortKey);
}

export function sellerVerified(item: Listing): boolean {
  if (typeof item.is_verified === "boolean") return item.is_verified;
  if (item.owner && typeof item.owner.is_verified === "boolean") return item.owner.is_verified;
  if (typeof item.owner_verified === "boolean") return item.owner_verified;
  if (item.owner && typeof item.owner.verified === "boolean") return item.owner.verified;
  return false;
}

export function verifiedType(item: Listing): "individual" | "business" | null {
  const value = item.verified_type || item.owner?.verified_type;
  return value === "business" || value === "individual" ? value : null;
}

function asCount(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function viewCount(item: Listing): number | null {
  return asCount(item.views_count ?? item.views ?? item.view_count);
}

const warnedViews = new Set<string>();

export function warnMissingViews(id: string, endpoint: string) {
  if (process.env.NODE_ENV === "production" || !id || warnedViews.has(id)) return;
  warnedViews.add(id);
  console.warn(`views_count missing for ${id} from ${endpoint}`);
}

export function formatViews(n: number): string {
  if (n > 999) {
    const k = n / 1000;
    const text = k >= 10 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, "");
    return `${text}k`;
  }
  return String(Math.max(0, Math.round(n)));
}

export function bedCount(item: Listing): number | null {
  const cat = item.category || "";
  if (cat !== "chumba_nyumba" && cat !== "rooms-houses" && cat !== "apartment_airbnb") return null;
  return asCount(item.bedrooms ?? item.beds ?? item.rooms);
}

export function shortPlace(item: Listing): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  const push = (value?: string | null) => {
    for (const bit of String(value || "").split(",")) {
      const text = bit.trim();
      if (!text) continue;
      const key = text.toLowerCase();
      if (key === "tanzania" || key === "tz" || seen.has(key)) continue;
      seen.add(key);
      parts.push(text);
    }
  };
  push(item.location);
  push(item.city);
  return parts.slice(0, 2).join(", ");
}

export function regionSlug(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function blankRegion(region: string) {
  return !region || region === "all";
}

export function regionFromParam(param: string, regions: readonly string[]) {
  const raw = param.trim().toLowerCase();
  if (!raw || raw === "all") return "";
  if (raw === "near") return "near";
  const slug = regionSlug(raw);
  const hit = regions.find((name) => regionSlug(name) === slug || name.toLowerCase() === raw);
  if (hit) return hit;
  return raw.replace(/-/g, " ");
}

export function regionsFor(items: Listing[]): string[] {
  const known = REGIONS.map((region) => region.toLowerCase());
  const extra: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const city = (item.city || "").trim();
    if (!city || city.length > 32) continue;
    const key = city.toLowerCase();
    if (seen.has(key)) continue;
    if (known.some((region) => key === region || key.includes(region) || region.includes(key))) continue;
    seen.add(key);
    extra.push(city);
  }
  extra.sort((a, b) => a.localeCompare(b));
  return [...REGIONS, ...extra];
}

export function inRegion(item: Listing, region: string): boolean {
  const blob = `${item.city || ""} ${item.location || ""}`.toLowerCase();
  return blob.includes(region.toLowerCase());
}

export function priceOf(item: Listing): number {
  const total = moveInAmount(item);
  if (total > 0) return total;
  const n = typeof item.price === "string" ? parseFloat(item.price) : Number(item.price);
  return Number.isFinite(n) ? n : 0;
}

export function createdAt(item: Listing): number {
  const t = item.created_at ? Date.parse(item.created_at) : 0;
  return Number.isNaN(t) ? 0 : t;
}

function asCoord(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function pointOf(item: Listing): { lat: number; lng: number } | null {
  const lat = asCoord(item.lat);
  const lng = asCoord(item.lng);
  if (lat == null || lng == null) return null;
  return { lat, lng };
}

export function hasCoords(item: Listing): boolean {
  return pointOf(item) != null;
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const radius = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * s2 * s2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function anyFeatured(items: Listing[]): boolean {
  return items.some((item) => item.featured === true);
}

export function hasPhoto(item: Listing) {
  return (item.images || []).some(Boolean);
}

function uniqueListings(items: Listing[]) {
  const seen = new Set<string>();
  const out: Listing[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function tie(a: Listing, b: Listing) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Featured flag when the API sends it; otherwise the newest listings that have a photo. */
export function pickFeatured(items: Listing[], limit = 8): Listing[] {
  const pool = uniqueListings(items);
  const flagged = pool.filter((item) => item.featured === true && hasPhoto(item));
  const source = flagged.length
    ? flagged.slice().sort((a, b) => createdAt(b) - createdAt(a) || tie(a, b))
    : pool.filter(hasPhoto).sort((a, b) => createdAt(b) - createdAt(a) || tie(a, b));
  return source.slice(0, limit);
}

/** Newest photo listings. Pass `now` so the seven-day window is chosen after mount, not during prerender. */
export function pickFresh(items: Listing[], limit = 8, now = 0): Listing[] {
  const photos = uniqueListings(items).filter(hasPhoto);
  const recent = now ? photos.filter((item) => createdAt(item) >= now - 7 * 24 * 60 * 60 * 1000) : [];
  const source = recent.length >= 3 ? recent : photos;
  return source.slice().sort((a, b) => createdAt(b) - createdAt(a) || tie(a, b)).slice(0, limit);
}

export function sortListings(items: Listing[], sort: SortKey): Listing[] {
  const next = items.slice();
  next.sort((a, b) => {
    if (sort === "price_asc") return priceOf(a) - priceOf(b) || createdAt(b) - createdAt(a) || tie(a, b);
    if (sort === "price_sqm") {
      const left = pricePerM2Of(a) || Number.MAX_SAFE_INTEGER;
      const right = pricePerM2Of(b) || Number.MAX_SAFE_INTEGER;
      return left - right || createdAt(b) - createdAt(a) || tie(a, b);
    }
    if (sort === "price_desc") return priceOf(b) - priceOf(a) || createdAt(b) - createdAt(a) || tie(a, b);
    if (sort === "views") return (viewCount(b) || 0) - (viewCount(a) || 0) || createdAt(b) - createdAt(a) || tie(a, b);
    if (sort === "featured") return Number(b.featured === true) - Number(a.featured === true) || createdAt(b) - createdAt(a) || tie(a, b);
    if (sort === "verified") return Number(sellerVerified(b)) - Number(sellerVerified(a)) || createdAt(b) - createdAt(a) || tie(a, b);
    if (sort === "photos") return Number(hasPhoto(b)) - Number(hasPhoto(a)) || createdAt(b) - createdAt(a) || tie(a, b);
    const boost = VERIFIED_BOOST ? Number(sellerVerified(b)) - Number(sellerVerified(a)) : 0;
    return createdAt(b) - createdAt(a) || boost || tie(a, b);
  });
  return next;
}

/** Nearest pinned listings, then ones whose written place matches the area around the user. */
export function nearListings(items: Listing[], near: NearPoint, places: string[] = []): Listing[] {
  const ranked = items.flatMap((item) => {
    const point = pointOf(item);
    if (!point) return [];
    return [{ item, distance: distanceKm(near.lat, near.lng, point.lat, point.lng) }];
  });
  ranked.sort((a, b) => a.distance - b.distance || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0));
  const close = ranked.filter((row) => row.distance <= 80).map((row) => row.item);
  const seen = new Set(close.map((item) => item.id));
  const names = places.map((name) => name.trim().toLowerCase()).filter((name) => name.length >= 3);
  const named = items.filter((item) => !seen.has(item.id) && names.some((name) => placeHit(item, name)));
  if (close.length || named.length) return [...close, ...named];
  return ranked.map((row) => row.item);
}

/** A listing's written place matches a resolved area, including short forms like "Dar". */
function placeHit(item: Listing, name: string): boolean {
  const blob = `${item.city || ""} ${item.location || ""}`.toLowerCase();
  if (!blob.trim() || name.length < 3) return false;
  if (blob.includes(name)) return true;
  return blob.split(/[^a-z0-9]+/).some((part) => {
    if (part.length < 3 || !name.startsWith(part)) return false;
    return name.length === part.length || name[part.length] === " ";
  });
}
