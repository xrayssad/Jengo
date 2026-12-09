"use client";

import Link from "next/link";
import { MapPin, ShieldCheck } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";
import { formatPrice } from "@/lib/api";
import type { Designer } from "@/lib/plans/api";
import { SELLER_TYPES, UI, VERIFIED_MARK } from "@/lib/plans/copy";
import { RatingLine } from "./Stars";
import { usePlansCopy } from "./usePlansCopy";
import "./plans.css";

export default function DesignerRow({ designer }: { designer: Designer }) {
  const { c } = usePlansCopy();
  const regions = designer.regions.slice(0, 3).join(", ") + (designer.regions.length > 3 ? ` +${designer.regions.length - 3}` : "");
  return (
    <article className="seller-card plan-designer">
      <Link href={`/designers/${designer.id}`} className="plan-designer-hit" aria-label={designer.firm_name || designer.name} />
      <span className="plan-avatar" aria-hidden>
        {designer.logo_url ? <img src={designer.logo_url} alt="" loading="lazy" /> : (designer.name || "?").slice(0, 1)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="plan-seller-name">
          <span>{designer.firm_name || designer.name}</span>
          {designer.blue_tick ? <VerifiedBadge size="sm" /> : null}
        </p>
        <p className="plan-fine">{c(SELLER_TYPES[designer.seller_type])}</p>
        <RatingLine rating={designer.rating} compact />
        <p className="plan-fine plan-inline">
          {designer.verified ? (
            <span className="plan-badge is-verified"><ShieldCheck size={12} aria-hidden />{c(VERIFIED_MARK)}</span>
          ) : null}
          {regions ? <span><MapPin size={12} aria-hidden /> {regions}</span> : null}
        </p>
        {designer.price_from ? <p className="plan-fine">{c(UI.from, { n: formatPrice(designer.price_from) })}</p> : null}
      </div>
    </article>
  );
}
