/** Plan list filters: state, URL query and chip counts. */

export type PlanFilters = {
  q: string;
  sort: "newest" | "price_asc" | "price_desc" | "area_asc" | "area_desc" | "views";
  bedrooms: number | null;
  floors: number | null;
  area_min: number | null;
  area_max: number | null;
  price_min: number | null;
  price_max: number | null;
  cost_min: number | null;
  cost_max: number | null;
  plot_w: number | null;
  plot_d: number | null;
  style: string[];
  readiness: string[];
  license: string[];
  boq: boolean;
  verified: boolean;
  region: string;
};

export const SORTS: PlanFilters["sort"][] = ["newest", "price_asc", "price_desc", "area_asc", "area_desc", "views"];

export const EMPTY_FILTERS: PlanFilters = {
  q: "",
  sort: "newest",
  bedrooms: null,
  floors: null,
  area_min: null,
  area_max: null,
  price_min: null,
  price_max: null,
  cost_min: null,
  cost_max: null,
  plot_w: null,
  plot_d: null,
  style: [],
  readiness: [],
  license: [],
  boq: false,
  verified: false,
  region: "",
};

const NUMBER_KEYS = ["bedrooms", "floors", "area_min", "area_max", "price_min", "price_max", "cost_min", "cost_max", "plot_w", "plot_d"] as const;
const LIST_KEYS = ["style", "readiness", "license"] as const;

function positive(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw.replace(/[, ]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function fromQuery(params: URLSearchParams): PlanFilters {
  const out: PlanFilters = { ...EMPTY_FILTERS, style: [], readiness: [], license: [] };
  out.q = (params.get("q") || "").slice(0, 80);
  const sort = params.get("sort") as PlanFilters["sort"] | null;
  out.sort = sort && SORTS.includes(sort) ? sort : "newest";
  for (const key of NUMBER_KEYS) out[key] = positive(params.get(key));
  for (const key of LIST_KEYS) out[key] = (params.get(key) || "").split(",").filter(Boolean);
  out.boq = params.get("boq") === "true";
  out.verified = params.get("verified") === "true";
  out.region = params.get("region") || "";
  return out;
}

export function toQuery(filters: PlanFilters): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  for (const key of NUMBER_KEYS) {
    const value = filters[key];
    if (value !== null && value !== undefined) params.set(key, String(value));
  }
  for (const key of LIST_KEYS) if (filters[key].length) params.set(key, filters[key].join(","));
  if (filters.boq) params.set("boq", "true");
  if (filters.verified) params.set("verified", "true");
  if (filters.region) params.set("region", filters.region);
  return params.toString();
}

/** How many filters are on, for the badge on the Filters button. Search text and sort are not counted. */
export function activeCount(filters: PlanFilters): number {
  let n = 0;
  if (filters.bedrooms !== null) n += 1;
  if (filters.floors !== null) n += 1;
  if (filters.area_min !== null || filters.area_max !== null) n += 1;
  if (filters.price_min !== null || filters.price_max !== null) n += 1;
  if (filters.cost_min !== null || filters.cost_max !== null) n += 1;
  if (filters.plot_w !== null && filters.plot_d !== null) n += 1;
  n += filters.style.length + filters.readiness.length + filters.license.length;
  if (filters.boq) n += 1;
  if (filters.verified) n += 1;
  if (filters.region) n += 1;
  return n;
}

export function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** Search words that should open Ramani from the home search box. */
export const PLAN_WORDS = ["ramani", "mchoro", "michoro", "plan", "plans", "house plan", "bungalow", "maisonette", "ghorofa", "boq", "nyumba ya vyumba"];

export function looksLikePlanSearch(query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return false;
  return PLAN_WORDS.some((word) => q.includes(word) || (word.length > 4 && word.startsWith(q)));
}
