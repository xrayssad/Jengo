"use client";

import { Boxes, Building2, Hammer, Home, LandPlot, Store, type LucideIcon } from "lucide-react";
import type { Listing } from "@/lib/api";
import { listingUnit } from "@/lib/api";
import { bedCount } from "@/lib/browse";
import { canonicalCategory } from "@/lib/categories.config";
import { useT } from "@/lib/i18n";
import { readFit } from "@/lib/pricing";

const ICONS: Record<string, LucideIcon> = {
  "rooms-houses": Home,
  apartment_airbnb: Building2,
  plots: LandPlot,
  store_godown: Store,
  vifaa: Boxes,
  jobs: Hammer,
};

function known(t: (key: string, vars?: Record<string, string | number>) => string, key: string) {
  const text = t(key);
  return text === key ? "" : text;
}

export function listingFactChips(item: Listing, t: (key: string, vars?: Record<string, string | number>) => string, limit: number) {
  const cat = canonicalCategory(item.category) || item.category || "";
  const fit = readFit(item);
  const out: string[] = [];
  const push = (value?: string | number | null) => {
    const text = String(value ?? "").trim();
    if (!text || out.length >= limit) return;
    out.push(text);
  };
  if (cat === "rooms-houses") {
    const type = fit.property_type || fit.room_type || "";
    push(known(t, `fit.property.${type}`));
    const beds = bedCount(item);
    if (beds) push(t("bed", { n: beds }));
  } else if (cat === "apartment_airbnb") {
    if (fit.guests) push(t("photo.guests", { n: fit.guests }));
    const beds = bedCount(item) || fit.beds || fit.bedrooms;
    if (beds) push(t("bed", { n: beds }));
  } else if (cat === "plots") {
    if (fit.plot_size) push(`${fit.plot_size} ${fit.plot_unit || "m²"}`);
    if (fit.land_use) push(known(t, `fit.filter.use_${fit.land_use}`) || fit.land_use);
  } else if (cat === "store_godown") {
    const area = fit.size_m2 || fit.built_m2;
    if (area) push(`${area} m²`);
    if (fit.subtype) push(fit.subtype);
  } else if (cat === "vifaa") {
    const unit = listingUnit(item);
    push(known(t, `unit.${unit}`).replace(/^\//, "") || unit);
    if (item.stock != null) push(t("stock", { n: item.stock }));
  } else {
    push(item.title);
  }
  return out.slice(0, limit);
}

export default function PhotoBlank({
  item,
  variant = "grid",
}: {
  item: Listing;
  variant?: "grid" | "large" | "rail" | "detail";
}) {
  const t = useT();
  const cat = canonicalCategory(item.category) || "";
  const Icon = ICONS[cat] || Home;
  const limit = variant === "rail" ? 1 : variant === "large" ? 2 : 3;
  const chips = listingFactChips(item, t, limit);
  const icon = variant === "rail" ? 28 : variant === "large" ? 36 : 48;
  return (
    <div className={variant === "detail" ? "photo-blank is-detail" : "photo-blank"}>
      <span className="photo-blank-icon" aria-hidden>
        <Icon size={icon} strokeWidth={1.6} />
      </span>
      {chips.length ? (
        <span className="photo-blank-chips">
          {chips.map((chip) => (
            <span key={chip} className="photo-blank-chip">{chip}</span>
          ))}
        </span>
      ) : null}
      <span className="photo-blank-label">{t("photo.none")}</span>
    </div>
  );
}
