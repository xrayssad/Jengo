"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import { getToken, redirectToLogin } from "@/lib/api";
import { reportPlanTarget } from "@/lib/plans/api";
import { REPORT_REASONS, UI } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

/** Report a plan or a designer. Reports land in the admin queue. */
export default function ReportSheet({ targetType, targetId }: { targetType: "plan" | "designer"; targetId: string }) {
  const { c } = usePlansCopy();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"" | "sending" | "sent" | "error">("");
  const [error, setError] = useState("");
  const send = async () => {
    if (!reason) return;
    setState("sending");
    try {
      await reportPlanTarget({ target_type: targetType, target_id: targetId, reason, note: note.trim() });
      setState("sent");
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "");
    }
  };
  return (
    <>
      <button
        type="button"
        className="plan-link-btn"
        onClick={() => {
          if (!getToken()) {
            redirectToLogin();
            return;
          }
          setState("");
          setOpen(true);
        }}
      >
        <Flag size={14} aria-hidden />
        {c(UI.report)}
      </button>
      <BottomSheet open={open} title={c(UI.report)} onClose={() => setOpen(false)}>
        {state === "sent" ? (
          <p className="sheet-copy">{c(UI.reportSent)}</p>
        ) : (
          <div className="plan-form">
            <div className="wizard-chips">
              {Object.entries(REPORT_REASONS).map(([key, label]) => (
                <button key={key} type="button" className={reason === key ? "filter-chip is-on" : "filter-chip"} aria-pressed={reason === key} onClick={() => setReason(key)}>
                  {c(label)}
                </button>
              ))}
            </div>
            <textarea className="wizard-input" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} aria-label={c(UI.details)} />
            {state === "error" ? <p className="wizard-error">{error}</p> : null}
            <button type="button" className="btn-primary w-full" disabled={!reason || state === "sending"} onClick={send}>
              {c(UI.report)}
            </button>
          </div>
        )}
      </BottomSheet>
    </>
  );
}
