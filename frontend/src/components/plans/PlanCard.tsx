"use client";

import Link from "next/link";
import { BedDouble, Layers, Ruler, Square } from "lucide-react";
import { formatPrice } from "@/lib/api";
import { READINESS, UI } from "@/lib/plans/copy";
import type { Plan } from "@/lib/plans/api";
import VerifiedBadge from "@/components/VerifiedBadge";
import { usePlansCopy } from "./usePlansCopy";
import "./plans.css";

/** Card used on the plans list, designer profiles and plot pages. The whole card opens the plan. */
export default function PlanCard({ plan, index = 0, compact = false }: { plan: Plan; index?: number; compact?: boolean }) {
  const { c } = usePlansCopy();
  const facts = [
    plan.built_area_m2 ? { icon: <Square size={12} aria-hidden />, text: `${Math.round(plan.built_area_m2)} m²` } : null,
    plan.bedrooms != null ? { icon: <BedDouble size={12} aria-hidden />, text: c(UI.beds, { n: plan.bedrooms }) } : null,
    plan.floors ? { icon: <Layers size={12} aria-hidden />, text: c(UI.floors, { n: plan.floors }) } : null,
  ].filter(Boolean) as { icon: React.ReactNode; text: string }[];
  const plot = plan.min_plot_w && plan.min_plot_d ? c(UI.plotMin, { w: plan.min_plot_w, d: plan.min_plot_d }) : "";
  const badges: string[] = [];
  if (plan.readiness !== "concept") badges.push(c(READINESS[plan.readiness]?.short || READINESS[plan.readiness]?.label));
  if (plan.fit) badges.push(c(plan.fit === "fits" ? UI.fits : UI.tight));
  const tick = plan.seller_verified || plan.seller?.blue_tick;
  // The whole card opens the plan: a tap on the text reuses the photo link, buttons keep their own action.
  const tapCopy = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    if (target.closest("button, a, input, label, [role='button'], [role='dialog']")) return;
    if (window.getSelection()?.toString()) return;
    event.currentTarget.closest("article")?.querySelector<HTMLAnchorElement>(".plan-card-hit")?.click();
  };
  return (
    <article className={["market-tile", "is-standard", "plan-card", index < 8 ? "card-enter" : ""].filter(Boolean).join(" ")} style={index < 8 ? { animationDelay: `${index * 50}ms` } : undefined}>
      <div className="market-tile-media plan-card-media">
        <Link href={`/plans/${plan.id}`} className="plan-card-hit" aria-label={plan.title}>
          {plan.cover_url ? (
            <img src={plan.cover_url} alt="" loading={index < 2 ? "eager" : "lazy"} decoding="async" />
          ) : (
            <PlanBlank plan={plan} />
          )}
        </Link>
        {badges.length ? (
          <span className="plan-card-badges" aria-hidden>
            {badges.slice(0, 2).map((badge) => (
              <span key={badge} className="plan-badge">{badge}</span>
            ))}
          </span>
        ) : null}
      </div>
      <div className="card-copy" onClick={tapCopy}>
          {plan.price_from ? <p className="plan-from">{c(UI.fromWord)}</p> : null}
          <p className="card-price">
            <span>{plan.price_from ? `TSh ${formatPrice(plan.price_from)}` : "—"}</span>
          </p>
          <p className="card-title">
            <span>{plan.title}</span>
            {tick ? <VerifiedBadge size="sm" /> : null}
          </p>
          {!compact && facts.length ? (
            <p className="plan-facts">
              {facts.map((fact) => (
                <span key={fact.text}>{fact.icon}{fact.text}</span>
              ))}
            </p>
          ) : null}
          {!compact && plot ? <p className="card-meta">{plot}</p> : null}
      </div>
    </article>
  );
}

export function PlanBlank({ plan }: { plan: Pick<Plan, "bedrooms" | "floors" | "built_area_m2"> }) {
  const { c } = usePlansCopy();
  const chips = [
    plan.bedrooms != null ? c(UI.beds, { n: plan.bedrooms }) : "",
    plan.built_area_m2 ? `${Math.round(plan.built_area_m2)} m²` : "",
  ].filter(Boolean);
  return (
    <div className="photo-blank">
      <span className="photo-blank-icon" aria-hidden>
        <Ruler size={36} strokeWidth={1.6} />
      </span>
      {chips.length ? (
        <span className="photo-blank-chips">
          {chips.map((chip) => (
            <span key={chip} className="photo-blank-chip">{chip}</span>
          ))}
        </span>
      ) : null}
    </div>
  );
}
