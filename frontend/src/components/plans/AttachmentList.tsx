"use client";

import { useState } from "react";
import { FileText, Image as ImageIcon, Lock } from "lucide-react";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { requestAttachmentLink, type PlanAttachment } from "@/lib/plans/api";

const T = {
  files: { sw: "Viambatisho (binafsi)", en: "Attachments (private)" },
  checking: { sw: "Faili inakaguliwa", en: "Being checked" },
  blocked: { sw: "Imezuiwa", en: "Blocked" },
};

/** Private request files. Each tap asks the server for a five-minute link for this person only. */
export default function AttachmentList({ requestId, items }: { requestId: string; items: PlanAttachment[] }) {
  const { c } = usePlansCopy();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  if (!items?.length) return null;

  const open = async (item: PlanAttachment) => {
    setError("");
    setBusy(item.id);
    // Open the tab inside the tap so the browser allows it, then point it at the link.
    const tab = window.open("", "_blank");
    try {
      const res = await requestAttachmentLink(requestId, item.id);
      if (tab) {
        tab.opener = null;
        tab.location.href = res.url;
      } else {
        window.location.assign(res.url);
      }
    } catch (err) {
      tab?.close();
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="plan-attachments">
      <p className="plan-fine plan-inline"><span><Lock size={12} aria-hidden />{c(T.files)}</span></p>
      <div className="plan-inline">
        {items.map((item) =>
          item.scan_status === "clean" ? (
            <button key={item.id} type="button" className="plan-link-btn" disabled={busy === item.id} onClick={() => open(item)}>
              {item.mime === "application/pdf" ? <FileText size={14} aria-hidden /> : <ImageIcon size={14} aria-hidden />}
              <span className="plan-attach-name">{item.name}</span>
            </button>
          ) : (
            <span key={item.id} className={`plan-badge is-${item.scan_status === "rejected" ? "rejected" : "pending"}`}>
              {item.name} · {c(item.scan_status === "rejected" ? T.blocked : T.checking)}
            </span>
          ),
        )}
      </div>
      {error ? <p className="wizard-error">{error}</p> : null}
    </div>
  );
}
