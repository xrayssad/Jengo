"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Flag } from "lucide-react";
import { getAuthUser, getToken, redirectToLogin } from "@/lib/api";
import { fetchDesignerReviews, fetchPlanReviews, replyReview, reportReview, type PlanReview, type Rating } from "@/lib/plans/api";
import { REVIEW, REVIEW_CATEGORIES, UI } from "@/lib/plans/copy";
import { shortDate } from "@/lib/plans/orders";
import { RatingLine, Stars } from "./Stars";
import { usePlansCopy } from "./usePlansCopy";

/** Verified reviews for a plan or a designer, with the designer's single reply. */
export default function ReviewList({ planId, designerId }: { planId?: string; designerId?: string }) {
  const { c, lang } = usePlansCopy();
  const [items, setItems] = useState<PlanReview[] | null>(null);
  const [summary, setSummary] = useState<Rating | null>(null);
  const [replyFor, setReplyFor] = useState("");
  const [reply, setReply] = useState("");
  const [reported, setReported] = useState<string[]>([]);
  const [error, setError] = useState("");
  const me = typeof window === "undefined" ? null : getAuthUser();

  useEffect(() => {
    const load = planId ? fetchPlanReviews(planId) : designerId ? fetchDesignerReviews(designerId) : null;
    load
      ?.then((res) => {
        setItems(res.items);
        setSummary(res.summary);
      })
      .catch(() => setItems([]));
  }, [planId, designerId]);

  const sendReply = async (id: string) => {
    setError("");
    try {
      const saved = await replyReview(id, reply.trim());
      setItems((prev) => (prev || []).map((r) => (r.id === id ? { ...r, reply: saved.reply, replied_at: saved.replied_at } : r)));
      setReplyFor("");
      setReply("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    }
  };

  const report = async (id: string) => {
    if (!getToken()) {
      redirectToLogin();
      return;
    }
    try {
      await reportReview(id, "other");
      setReported((prev) => [...prev, id]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    }
  };

  if (items === null) return null;
  return (
    <section className="plan-section" aria-labelledby="plan-reviews-h">
      <h2 id="plan-reviews-h" className="plan-h2">{c(REVIEW.title)}</h2>
      {summary ? (
        <div className="plan-rating-box">
          <RatingLine rating={summary} />
          <dl className="plan-rating-cats">
            {(Object.keys(REVIEW_CATEGORIES) as (keyof typeof REVIEW_CATEGORIES)[]).map((key) => (
              <div key={key}>
                <dt>{c(REVIEW_CATEGORIES[key])}</dt>
                <dd>{summary[key].toFixed(1)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="plan-fine">{c(REVIEW.none)}</p>
      )}
      {items.length ? (
        <ul className="plan-reviews">
          {items.map((r) => (
            <li key={r.id}>
              <div className="plan-review-head">
                <Stars value={r.average} />
                <span className="plan-fine">{[r.reviewer, shortDate(r.created_at, lang)].filter(Boolean).join(" · ")}</span>
              </div>
              <p className="plan-fine plan-review-verified"><BadgeCheck size={13} aria-hidden /> {c(REVIEW.verified)}</p>
              {r.body ? <p className="plan-text">{r.body}</p> : null}
              {r.reply ? (
                <div className="plan-review-reply">
                  <p className="wizard-label">{c(REVIEW.replyFrom)}</p>
                  <p className="plan-text">{r.reply}</p>
                </div>
              ) : me && me.user_id === r.designer_id ? (
                replyFor === r.id ? (
                  <div className="plan-form">
                    <textarea className="wizard-input" rows={2} maxLength={800} value={reply} aria-label={c(REVIEW.reply)} onChange={(e) => setReply(e.target.value)} />
                    <p className="plan-fine">{c(REVIEW.replyOnce)}</p>
                    <button type="button" className="btn-primary w-full" disabled={reply.trim().length < 2} onClick={() => sendReply(r.id)}>{c(REVIEW.replySend)}</button>
                  </div>
                ) : (
                  <button type="button" className="plan-link-btn" onClick={() => { setReplyFor(r.id); setReply(""); }}>{c(REVIEW.reply)}</button>
                )
              ) : null}
              {me && me.user_id !== r.designer_id ? (
                <button type="button" className="plan-link-btn plan-review-report" disabled={reported.includes(r.id)} onClick={() => report(r.id)}>
                  <Flag size={13} aria-hidden />
                  {reported.includes(r.id) ? c(UI.reportSent) : c(REVIEW.report)}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="wizard-error" role="alert">{error}</p> : null}
    </section>
  );
}
