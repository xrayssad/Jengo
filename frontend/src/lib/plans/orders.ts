/** Pure helpers for Ramani orders and extras. They mirror the server; the server decides. */

import type { OrderStatus, Plan } from "./api";
import { ORDER_EVENT, fill, pick, type Lang } from "./copy";

export const ORDER_MARK = "[[order]]";

export function orderTone(status: OrderStatus): "ok" | "wait" | "bad" | "muted" {
  if (status === "granted" || status === "completed") return "ok";
  if (status === "requested" || status === "awaiting_payment") return "wait";
  if (status === "disputed" || status === "revoked") return "bad";
  return "muted";
}

/** An order line in the plan chat: "[[order]] JO-XXXX accepted" -> { code, event }. */
export function parseOrderLine(body: string): { code: string; event: string } | null {
  if (!body.startsWith(ORDER_MARK)) return null;
  const [code = "", event = ""] = body.slice(ORDER_MARK.length).trim().split(/\s+/);
  return code && event ? { code, event } : null;
}

/** The text shown for a chat line: order lines become a readable sentence. */
export function chatText(body: string, lang: Lang): string {
  const line = parseOrderLine(body);
  if (!line) return body;
  const copy = ORDER_EVENT[line.event];
  return copy ? fill(pick(copy, lang), { code: line.code }) : line.code;
}

export function shortDate(iso: string | null | undefined, lang: "sw" | "en"): string {
  if (!iso) return "";
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "";
  return when.toLocaleDateString(lang === "sw" ? "sw-TZ" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fileSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A valid non-negative whole shilling amount, or null. "" means unchanged. */
export function parsePrice(raw: string): number | null | "" {
  const clean = raw.replace(/[\s,]/g, "");
  if (!clean) return "";
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isSafeInteger(n) ? n : null;
}

// ---------------------------------------------------------------- compare (per user, this device)

export const MAX_COMPARE = 3;

function compareKey(userId: string | null | undefined): string {
  return `jengo_plan_compare:${userId || "guest"}`;
}

export function readCompare(userId: string | null | undefined, storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.localStorage): string[] {
  if (!storage) return [];
  try {
    const raw = JSON.parse(storage.getItem(compareKey(userId)) || "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

/** Add or remove a plan. Returns the new list, or null when adding would pass the limit. */
export function toggleCompare(ids: string[], id: string): string[] | null {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  if (ids.length >= MAX_COMPARE) return null;
  return [...ids, id];
}

export function writeCompare(userId: string | null | undefined, ids: string[], storage: Pick<Storage, "setItem"> | null = typeof window === "undefined" ? null : window.localStorage) {
  storage?.setItem(compareKey(userId), JSON.stringify(ids.slice(0, MAX_COMPARE)));
}

// ---------------------------------------------------------------- share and materials

export function whatsappShare(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

export const MATERIALS_NOTE_KEY = "jengo_materials_note";

/** The note that prefills the materials quote form for this house. */
export function materialsNote(plan: Pick<Plan, "code" | "title" | "bedrooms" | "floors" | "built_area_m2" | "attributes">, lang: "sw" | "en"): string {
  const parts = [
    plan.built_area_m2 ? `${plan.built_area_m2} m²` : "",
    plan.bedrooms ? (lang === "sw" ? `vyumba ${plan.bedrooms}` : `${plan.bedrooms} bedrooms`) : "",
    plan.floors ? (lang === "sw" ? `ghorofa ${plan.floors}` : `${plan.floors} floors`) : "",
    plan.attributes?.roof_type ? (lang === "sw" ? `paa: ${plan.attributes.roof_type}` : `roof: ${plan.attributes.roof_type}`) : "",
  ].filter(Boolean);
  const head = lang === "sw" ? `Naomba bei ya vifaa vya kujenga nyumba ya ramani ${plan.code} (${plan.title})` : `Please quote materials to build plan ${plan.code} (${plan.title})`;
  return `${head}${parts.length ? `: ${parts.join(", ")}` : ""}.`;
}
