"use client";

import { Star } from "lucide-react";
import type { Rating } from "@/lib/plans/api";
import { REVIEW } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

/** Read-only stars: filled up to the rounded value. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const { c } = usePlansCopy();
  const full = Math.round(value);
  return (
    <span className="plan-stars" role="img" aria-label={c(REVIEW.stars, { n: value.toFixed(1) })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} aria-hidden className={n <= full ? "is-on" : ""} />
      ))}
    </span>
  );
}

/** "4.3 ★★★★☆ · 12 reviews", or nothing when there are no reviews. */
export function RatingLine({ rating, compact = false }: { rating: Rating | null | undefined; compact?: boolean }) {
  const { c } = usePlansCopy();
  if (!rating || !rating.count) return null;
  return (
    <span className={compact ? "plan-rating is-compact" : "plan-rating"}>
      <strong>{rating.average.toFixed(1)}</strong>
      <Stars value={rating.average} size={compact ? 12 : 14} />
      <span>{rating.count === 1 ? c(REVIEW.countOne) : c(REVIEW.count, { n: rating.count })}</span>
    </span>
  );
}

/** Five buttons, one per star. */
export function StarInput({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const { c } = usePlansCopy();
  return (
    <div className="plan-star-input" role="radiogroup" aria-label={label}>
      <span className="wizard-label">{label}</span>
      <span className="plan-star-row">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={c(REVIEW.stars, { n })} className={n <= value ? "is-on" : ""} onClick={() => onChange(n)}>
            <Star size={24} aria-hidden />
          </button>
        ))}
      </span>
    </div>
  );
}
