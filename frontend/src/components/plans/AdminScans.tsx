"use client";

import { useCallback, useEffect, useState } from "react";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { timeAgo } from "@/lib/api";
import { decideScan, fetchAdminScans, type AdminScanItem } from "@/lib/plans/api";

const T = {
  mode: { sw: "Hali ya ukaguzi: {mode}", en: "Scanner mode: {mode}" },
  none: { sw: "hakuna scanner iliyowekwa", en: "no scanner configured" },
  empty: { sw: "Hakuna faili inayosubiri.", en: "No files waiting." },
  rescan: { sw: "Kagua tena", en: "Scan again" },
  clean: { sw: "Ruhusu", en: "Allow" },
  block: { sw: "Zuia", en: "Block" },
  why: { sw: "Sababu ya uamuzi (lazima kwa Ruhusu/Zuia)", en: "Reason (required to allow or block)" },
  file: { sw: "Faili ya ramani", en: "Plan file" },
  attachment: { sw: "Kiambatisho cha ombi", en: "Request attachment" },
  registration: { sw: "Cheti cha usajili", en: "Registration document" },
  pending: { sw: "Inakaguliwa", en: "Waiting" },
  rejected: { sw: "Imezuiwa", en: "Blocked" },
};

/** Quarantine queue: files that are not served until a scanner or an admin clears them. */
export default function AdminScans() {
  const { c } = usePlansCopy();
  const [data, setData] = useState<{ mode: string; scanner: string; items: AdminScanItem[] } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    fetchAdminScans()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : ""));
  }, []);
  useEffect(load, [load]);

  const act = async (item: AdminScanItem, action: "rescan" | "clean" | "rejected") => {
    setBusy(item.id);
    setError("");
    try {
      await decideScan(item.kind, item.id, action, notes[item.id] || "");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy("");
    }
  };

  if (!data) return error ? <p className="wizard-error">{error}</p> : null;
  return (
    <div className="space-y-2">
      <p className="plan-fine">{c(T.mode, { mode: `${data.mode} · ${data.scanner || c(T.none)}` })}</p>
      {error ? <p className="wizard-error">{error}</p> : null}
      {!data.items.length ? <p className="text-sm" style={{ color: "var(--muted)" }}>{c(T.empty)}</p> : null}
      {data.items.map((item) => {
        const note = notes[item.id] || "";
        return (
          <article key={`${item.kind}-${item.id}`} className="sheet p-4 space-y-2">
            <p className="text-sm font-semibold">{c(T[item.kind])} · {item.name}</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              <span className={`plan-badge is-${item.scan_status}`}>{c(T[item.scan_status === "rejected" ? "rejected" : "pending"])}</span> {item.note} · {timeAgo(item.created_at)}
            </p>
            <input className="wizard-input w-full" placeholder={c(T.why)} value={note} onChange={(e) => setNotes((cur) => ({ ...cur, [item.id]: e.target.value }))} />
            <div className="plan-inline flex-wrap">
              <button type="button" className="btn-secondary px-3 py-2 text-sm" disabled={busy === item.id || !data.scanner} onClick={() => act(item, "rescan")}>{c(T.rescan)}</button>
              <button type="button" className="btn-secondary px-3 py-2 text-sm" disabled={busy === item.id || note.trim().length < 5} onClick={() => act(item, "clean")}>{c(T.clean)}</button>
              <button type="button" className="btn-primary px-3 py-2 text-sm" disabled={busy === item.id || note.trim().length < 5} onClick={() => act(item, "rejected")}>{c(T.block)}</button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
