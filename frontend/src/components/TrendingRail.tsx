"use client";

import { useEffect, useRef, useState } from "react";
import { fetchTrending, peekTrending, type Listing } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { usePersistentScroll } from "@/lib/listSession";
import ListingCard from "./ListingCard";

/** `within` limits the rail to the place the visitor chose. */
export default function TrendingRail({ within, title }: { within?: Listing[]; title?: string }) {
  const t = useT();
  const railRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Listing[]>(peekTrending);
  useEffect(() => {
    let gone = false;
    fetchTrending().then((next) => {
      if (!gone) setItems(next);
    }).catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);
  const shown = within ? items.filter((item) => within.some((row) => row.id === item.id)) : items;
  const enough = shown.length >= (within ? 1 : 2);
  usePersistentScroll("trending", railRef, enough);
  if (!enough) return null;
  const ids = shown.map((item) => item.id);
  const label = title || t("trending");
  return (
    <section className="fresh-block bleed-cancel" aria-label={label}>
      <div className="fresh-head">
        <h2 className="home-section-title">{label}</h2>
      </div>
      <div ref={railRef} className="fresh-rail no-scrollbar">
        {shown.map((item) => (
          <div key={item.id} className="fresh-slide">
            <ListingCard item={item} frame="trend" listIds={ids} />
          </div>
        ))}
      </div>
    </section>
  );
}
