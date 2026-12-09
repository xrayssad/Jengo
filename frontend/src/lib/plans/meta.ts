/** Open Graph tags for shared plan and designer links (server side). Falls back to "Jengo". */

import type { Metadata } from "next";

const API = process.env.NEXT_PUBLIC_API_URL || "https://jengo-qkq1.onrender.com";

async function getJson(path: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${API}${path}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(4000) });
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function card(title: string, description: string, image: string, path: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", title, description, url: path, images: image ? [image] : [] },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : [] },
  };
}

export async function planMetadata(id: string): Promise<Metadata> {
  const plan = await getJson(`/plans/${encodeURIComponent(id)}`);
  if (!plan || plan.status !== "published") return { title: "Jengo" };
  const title = `${String(plan.title || "Ramani")} · Jengo`;
  const facts = [
    plan.bedrooms ? `vyumba ${plan.bedrooms}` : "",
    plan.built_area_m2 ? `${plan.built_area_m2} m²` : "",
    plan.price_from ? `kuanzia TSh ${Number(plan.price_from).toLocaleString("en-US")}` : "",
    plan.code ? String(plan.code) : "",
  ].filter(Boolean);
  return card(title, `Ramani ya nyumba${facts.length ? `: ${facts.join(" · ")}` : ""}`, String(plan.cover_url || ""), `/plans/${id}`);
}

export async function designerMetadata(id: string): Promise<Metadata> {
  const d = await getJson(`/designers/${encodeURIComponent(id)}`);
  if (!d) return { title: "Jengo" };
  const name = String(d.firm_name || d.name || "Mbunifu");
  const regions = Array.isArray(d.regions) ? d.regions.slice(0, 3).join(", ") : "";
  const description = ["Mbunifu wa ramani kwenye Jengo", regions].filter(Boolean).join(" · ");
  return card(`${name} · Jengo`, description, String(d.logo_url || ""), `/designers/${id}`);
}
