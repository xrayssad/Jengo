"use client";

import { useState } from "react";
import BottomSheet from "@/components/BottomSheet";
import { reviewOrder, reviewRequest, type ReviewScores } from "@/lib/plans/api";
import { REVIEW, REVIEW_CATEGORIES } from "@/lib/plans/copy";
import { closeSheet } from "@/lib/plans/afterSheet";
import { StarInput } from "./Stars";
import { usePlansCopy } from "./usePlansCopy";

const EMPTY: ReviewScores = { accuracy: 0, quality: 0, communication: 0, speed: 0 };

/** Verified review for a completed order or a completed custom request. Remount with `key` to reset. */
export default function ReviewSheet({ open, source, id, onClose, onDone }: { open: boolean; source: "order" | "request"; id: string; onClose: () => void; onDone: () => void }) {
  const { c } = usePlansCopy();
  const [scores, setScores] = useState<ReviewScores>(EMPTY);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = Object.values(scores).every((n) => n > 0) && !busy;

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const payload = { ...scores, body: body.trim() };
      await (source === "order" ? reviewOrder(id, payload) : reviewRequest(id, payload));
      closeSheet(onClose);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} title={c(REVIEW.title)} onClose={onClose}>
      <div className="plan-form">
        {(Object.keys(REVIEW_CATEGORIES) as (keyof ReviewScores)[]).map((key) => (
          <StarInput key={key} label={c(REVIEW_CATEGORIES[key])} value={scores[key]} onChange={(n) => setScores((prev) => ({ ...prev, [key]: n }))} />
        ))}
        <textarea className="wizard-input" rows={3} maxLength={1500} value={body} placeholder={c(REVIEW.text)} aria-label={c(REVIEW.text)} onChange={(e) => setBody(e.target.value)} />
        {error ? <p className="wizard-error" role="alert">{error}</p> : null}
        <button type="button" className="btn-primary w-full order-cta" disabled={!ready} onClick={send}>{c(REVIEW.send)}</button>
      </div>
    </BottomSheet>
  );
}
