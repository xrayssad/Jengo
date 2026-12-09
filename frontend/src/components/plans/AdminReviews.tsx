"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { fetchAdminReviews, setReviewVisibility, type PlanReview } from "@/lib/plans/api";
import { REPORT_REASONS, REVIEW } from "@/lib/plans/copy";
import { Stars } from "./Stars";
import { usePlansCopy } from "./usePlansCopy";

const FILTERS = { reported: { sw: "Zilizoripotiwa", en: "Reported" }, hidden: { sw: "Zilizofichwa", en: "Hidden" }, all: { sw: "Zote", en: "All" } };
const T = {
  empty: { sw: "Hakuna tathmini hapa.", en: "No reviews here." },
  note: { sw: "Sababu (lazima)", en: "Reason (required)" },
};

/** Reported reviews: hide or show them again, with a note for the record. */
export default function AdminReviews() {
  const { c } = usePlansCopy();
  const [status, setStatus] = useState<keyof typeof FILTERS>("reported");
  const [items, setItems] = useState<PlanReview[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const load = useCallback(() => {
    fetchAdminReviews(status)
      .then((res) => {
        setItems(res.items);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : ""));
  }, [status]);
  useEffect(load, [load]);

  const decide = async (id: string, next: "visible" | "hidden") => {
    try {
      await setReviewVisibility(id, next, (notes[id] || "").trim());
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((key) => (
          <button key={key} type="button" className={status === key ? "filter-chip is-on" : "filter-chip"} onClick={() => setStatus(key)}>{c(FILTERS[key])}</button>
        ))}
      </div>
      {error ? <p className="wizard-error">{error}</p> : null}
      {items && !items.length ? <p className="text-sm" style={{ color: "var(--muted)" }}>{c(T.empty)}</p> : null}
      {(items || []).map((r) => (
        <article key={r.id} className="sheet p-4 space-y-2">
          <p className="plan-inline"><Stars value={r.average} /> {r.status === "hidden" ? <span className="plan-badge">{c(REVIEW.hidden)}</span> : null}</p>
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            {r.plan_id ? <Link href={`/plans/${r.plan_id}`}>{r.plan_id.slice(0, 8)}</Link> : null} · <Link href={`/designers/${r.designer_id}`}>{r.designer_id.slice(0, 8)}</Link> · {r.reviewer}
          </p>
          {r.body ? <p className="text-sm">{r.body}</p> : null}
          {r.reply ? <p className="text-sm" style={{ color: "var(--muted)" }}>{c(REVIEW.replyFrom)}: {r.reply}</p> : null}
          {(r.reports || []).map((rep) => <p key={rep.id} className="text-xs">{c(REPORT_REASONS[rep.reason])}{rep.note ? ` · ${rep.note}` : ""}</p>)}
          <input className="wizard-input w-full" placeholder={c(T.note)} value={notes[r.id] || ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
          <div className="plan-inline">
            <button type="button" className="btn-secondary px-3 py-2 text-sm" disabled={(notes[r.id] || "").trim().length < 3} onClick={() => decide(r.id, "visible")}>{c(REVIEW.show)}</button>
            <button type="button" className="btn-primary px-3 py-2 text-sm" disabled={(notes[r.id] || "").trim().length < 3} onClick={() => decide(r.id, "hidden")}>{c(REVIEW.hide)}</button>
          </div>
        </article>
      ))}
    </div>
  );
}
