"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPlansForPlot, type Plan } from "@/lib/plans/api";
import { TYPICAL_SETBACKS, UI } from "@/lib/plans/copy";
import PlanCard from "./PlanCard";
import { usePlansCopy } from "./usePlansCopy";
import "./plans.css";

/** "Ramani zinazofaa kiwanja hiki" on plot listings that give their width and depth. */
export default function PlansForPlot({ width, depth }: { width: number; depth: number }) {
  const { c } = usePlansCopy();
  const [items, setItems] = useState<Plan[]>([]);
  useEffect(() => {
    let stop = false;
    fetchPlansForPlot(width, depth)
      .then((res) => {
        if (!stop) setItems(res.items || []);
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [width, depth]);
  if (!items.length) return null;
  return (
    <section className="plan-section plan-for-plot" aria-labelledby="plans-for-plot">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="plans-for-plot" className="detail-heading">{c(UI.plotBlock)}</h2>
        <Link href={`/plans?plot_w=${width}&plot_d=${depth}`} className="plan-link-btn">{c(UI.tileLong)}</Link>
      </div>
      <div className="plan-rail no-scrollbar">
        {items.map((plan, index) => (
          <PlanCard key={plan.id} plan={plan} index={index} compact />
        ))}
      </div>
      <p className="plan-fine">{c(TYPICAL_SETBACKS)}</p>
    </section>
  );
}
