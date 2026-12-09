"use client";

import { useEffect, useRef, useState } from "react";
import { FilePlus2, FileText, Lock } from "lucide-react";
import JengoLoader from "@/components/JengoLoader";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { fetchPlanFiles, uploadPlanFile, type PlanFile } from "@/lib/plans/api";

const T = {
  title: { sw: "Faili kamili za ramani (binafsi)", en: "Full plan files (private)" },
  note: {
    sw: "Hazionekani kwa umma. Kila faili hukaguliwa kwanza; ikiwa bado inakaguliwa haitumwi kwa mtu yeyote.",
    en: "Never shown publicly. Every file is checked first; while it is being checked it is not sent to anyone.",
  },
  add: { sw: "Ongeza faili (PDF, DWG, DXF, ZIP)", en: "Add a file (PDF, DWG, DXF, ZIP)" },
  pending: { sw: "Faili inakaguliwa", en: "Being checked" },
  clean: { sw: "Imekaguliwa", en: "Checked" },
  rejected: { sw: "Imezuiwa", en: "Blocked" },
};

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function DeliverableFiles({ planId, ensurePlan }: { planId: string; ensurePlan: () => Promise<string> }) {
  const { c } = usePlansCopy();
  const [items, setItems] = useState<PlanFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!planId) return;
    let stop = false;
    fetchPlanFiles(planId)
      .then((res) => {
        if (!stop) setItems(res.items || []);
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [planId]);

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    setError("");
    try {
      const id = planId || (await ensurePlan());
      for (const file of Array.from(list)) {
        const saved = await uploadPlanFile(id, file);
        setItems((cur) => [...cur, { ...saved, downloads: 0 }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="wizard-field">
      <span className="wizard-label plan-inline"><span><Lock size={14} aria-hidden />{c(T.title)}</span></span>
      <p className="plan-fine">{c(T.note)}</p>
      {items.length ? (
        <ul className="plan-reg-list">
          {items.map((item) => (
            <li key={item.id}>
              <FileText size={16} aria-hidden />
              <span className="plan-attach-name">{item.name}</span>
              <span className="plan-fine">{mb(item.size)}</span>
              <span className={`plan-badge is-${item.scan_status === "clean" ? "verified" : item.scan_status === "rejected" ? "rejected" : "pending"}`}>
                {c(T[item.scan_status] || T.pending)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="btn-secondary inline-flex items-center justify-center gap-2 px-4 py-3 text-sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <JengoLoader size={16} /> : <FilePlus2 size={16} aria-hidden />}
        {c(T.add)}
      </button>
      <input ref={input} type="file" multiple accept=".pdf,.dwg,.dxf,.zip,application/pdf,application/zip" className="hidden" onChange={(e) => add(e.target.files)} />
      {error ? <p className="wizard-error">{error}</p> : null}
    </div>
  );
}
