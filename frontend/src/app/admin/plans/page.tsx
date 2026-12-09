"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import AdminOrders from "@/components/plans/AdminOrders";
import AdminReviews from "@/components/plans/AdminReviews";
import AdminScans from "@/components/plans/AdminScans";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { timeAgo } from "@/lib/api";
import {
  decideRegistration,
  fetchAdminPlanReports,
  fetchAdminRegistration,
  fetchAdminRegistrations,
  resolvePlanReport,
  type AdminPlanReport,
  type AdminRegistration,
} from "@/lib/plans/api";
import { REPORT_REASONS, SELLER_TYPES } from "@/lib/plans/copy";
import "@/components/plans/plans.css";

const STATUS: Record<string, { sw: string; en: string }> = {
  pending: { sw: "Zinasubiri", en: "Pending" },
  verified: { sw: "Zimehakikiwa", en: "Verified" },
  rejected: { sw: "Zimekataliwa", en: "Rejected" },
  resolved: { sw: "Zimeshughulikiwa", en: "Resolved" },
};

const T = {
  title: { sw: "Ramani: ukaguzi", en: "Plans review" },
  note: { sw: "Usajili wa wabunifu na ripoti", en: "Designer registrations and reports" },
  regs: { sw: "Usajili", en: "Registrations" },
  reports: { sw: "Ripoti", en: "Reports" },
  scans: { sw: "Faili", en: "Files" },
  orders: { sw: "Oda", en: "Orders" },
  reviews: { sw: "Tathmini", en: "Reviews" },
  review: { sw: "Tathmini", en: "Review" },
  docChecking: { sw: "Cheti bado kinakaguliwa (tazama kichupo cha Faili).", en: "The document is still being checked (see the Files tab)." },
  empty: { sw: "Hakuna kitu kwenye foleni.", en: "Nothing in the queue." },
  doc: { sw: "Fungua cheti (dakika 5)", en: "Open certificate (5 minutes)" },
  check: {
    sw: "Linganisha jina, namba na tarehe na rejista rasmi ya AQRB/ERB kabla ya kuidhinisha.",
    en: "Check the name, number and expiry against the official AQRB/ERB register before approving.",
  },
  note2: { sw: "Maelezo ya uamuzi (lazima)", en: "Decision note (required)" },
  approve: { sw: "Idhinisha", en: "Approve" },
  reject: { sw: "Kataa", en: "Reject" },
  dismiss: { sw: "Puuza", en: "Dismiss" },
  pause: { sw: "Simamisha ramani", en: "Pause plan" },
  remove: { sw: "Ondoa ramani", en: "Remove plan" },
  claimant: { sw: "Mlalamikaji", en: "Claimant" },
  auto: { sw: "Ukaguzi wa kiotomatiki", en: "Automatic check" },
  takedown: { sw: "Taarifa ya kuondoa", en: "Takedown notice" },
};

function Desk() {
  const { c } = usePlansCopy();
  const [tab, setTab] = useState<"regs" | "reports" | "scans" | "orders" | "reviews">("regs");
  const [status, setStatus] = useState("pending");
  const [regs, setRegs] = useState<AdminRegistration[]>([]);
  const [reports, setReports] = useState<AdminPlanReport[]>([]);
  const [open, setOpen] = useState<{ reg: AdminRegistration; url: string | null; scan?: string } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (tab === "scans" || tab === "orders" || tab === "reviews") return;
    if (tab === "regs") fetchAdminRegistrations(status).then((res) => setRegs(res.items || [])).catch((err) => setError(err instanceof Error ? err.message : ""));
    else fetchAdminPlanReports(status === "pending" ? "open" : status).then((res) => setReports(res.items || [])).catch((err) => setError(err instanceof Error ? err.message : ""));
  };
  useEffect(load, [tab, status]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      setError("");
      setNote("");
      setOpen(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const statuses = tab === "regs" ? ["pending", "verified", "rejected"] : ["pending", "resolved"];
  return (
    <main className="min-h-screen pb-10" style={{ backgroundColor: "var(--paper)", color: "var(--ink)" }}>
      <header className="topbar">
        <div className="max-w-5xl mx-auto px-5 flex items-center gap-3">
          <Link href="/admin" className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="var(--ink)" />
          </Link>
          <div>
            <h1 className="page-title">{c(T.title)}</h1>
            <p className="page-note">{c(T.note)}</p>
          </div>
        </div>
      </header>
      <div className="max-w-5xl mx-auto px-5 py-5 space-y-4">
        <div className="deal-switch plan-tabs is-five" role="tablist">
          {(["regs", "reports", "scans", "orders", "reviews"] as const).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => { setTab(key); setStatus("pending"); setOpen(null); }}>
              {c(T[key])}
            </button>
          ))}
        </div>
        {tab === "scans" ? <AdminScans /> : null}
        {tab === "orders" ? <AdminOrders /> : null}
        {tab === "reviews" ? <AdminReviews /> : null}
        <div className="flex gap-2 overflow-x-auto no-scrollbar" hidden={tab === "scans" || tab === "orders" || tab === "reviews"}>
          {statuses.map((item) => (
            <button key={item} type="button" className={status === item ? "filter-chip is-on" : "filter-chip"} onClick={() => { setStatus(item); setOpen(null); }}>
              {c(STATUS[item]) || item}
            </button>
          ))}
        </div>
        {error ? <p className="wizard-error">{error}</p> : null}

        {tab === "regs" && !open ? (
          regs.length ? (
            <div className="space-y-2">
              {regs.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  className="sheet w-full text-left p-4"
                  onClick={() => fetchAdminRegistration(reg.id).then((res) => setOpen({ reg: { ...reg, ...res.registration }, url: res.document_url, scan: res.document_scan })).catch((err) => setError(err instanceof Error ? err.message : ""))}
                >
                  <p className="text-sm font-semibold">{reg.designer_name} · {c(SELLER_TYPES[reg.seller_type])}</p>
                  <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
                    {reg.body === "OTHER" ? reg.body_other : reg.body} {reg.number} · {reg.expires_on} · {c(STATUS[reg.status]) || reg.status} · {timeAgo(reg.submitted_at)}
                  </p>
                </button>
              ))}
            </div>
          ) : <p className="text-sm" style={{ color: "var(--muted)" }}>{c(T.empty)}</p>
        ) : null}

        {tab === "regs" && open ? (
          <section className="sheet p-4 space-y-3">
            <button type="button" className="text-sm font-semibold" onClick={() => setOpen(null)}>←</button>
            <p className="text-lg font-semibold">{open.reg.designer_name || open.reg.holder_name}</p>
            <p className="text-sm">{open.reg.body === "OTHER" ? open.reg.body_other : open.reg.body} · {open.reg.number} · {open.reg.expires_on}</p>
            {open.reg.holder_name ? <p className="text-sm">{open.reg.holder_name}</p> : null}
            {open.url ? <a className="plan-link-btn" href={open.url} target="_blank" rel="noreferrer noopener"><ExternalLink size={14} aria-hidden />{c(T.doc)}</a> : open.scan && open.scan !== "clean" ? <p className="plan-fine">{c(T.docChecking)}</p> : <p className="plan-fine">{c({ sw: "Hakuna cheti kilichotumwa. Hakiki namba kwenye rejista ya AQRB/ERB kabla ya kuthibitisha.", en: "No certificate was sent. Check the number in the AQRB/ERB register before verifying." })}</p>}
            <p className="wizard-tip">{c(T.check)}</p>
            {open.reg.status === "pending" ? (
              <>
                <textarea className="wizard-input w-full" rows={2} placeholder={c(T.note2)} value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="plan-inline">
                  <button type="button" className="btn-primary px-4 py-2" disabled={busy || note.trim().length < 3} onClick={() => run(() => decideRegistration(open.reg.id, "approve", note))}>{c(T.approve)}</button>
                  <button type="button" className="btn-secondary px-4 py-2" disabled={busy || note.trim().length < 3} onClick={() => run(() => decideRegistration(open.reg.id, "reject", note))}>{c(T.reject)}</button>
                </div>
              </>
            ) : null}
          </section>
        ) : null}

        {tab === "reports" ? (
          reports.length ? (
            <div className="space-y-2">
              {reports.map((rep) => (
                <article key={rep.id} className="sheet p-4 space-y-2">
                  <p className="text-sm font-semibold">
                    {c(REPORT_REASONS[rep.reason])} · {rep.source === "duplicate_check" ? c(T.auto) : rep.source === "takedown" ? c(T.takedown) : rep.target_type}
                  </p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    {rep.target_type === "plan" ? <Link href={`/plans/${rep.target_id}`}>{rep.target_title || rep.target_id}</Link> : rep.target_type === "review" ? c(T.review) : <Link href={`/designers/${rep.target_id}`}>{rep.target_id}</Link>} · {timeAgo(rep.created_at)}
                  </p>
                  {rep.note ? <p className="text-sm">{rep.note}</p> : null}
                  {rep.claimant_name ? <p className="text-xs">{c(T.claimant)}: {rep.claimant_name} · {rep.claimant_contact}</p> : null}
                  {rep.status === "open" ? (
                    <>
                      <input className="wizard-input w-full" placeholder={c(T.note2)} value={note} onChange={(e) => setNote(e.target.value)} />
                      <div className="plan-inline flex-wrap">
                        <button type="button" className="btn-secondary px-3 py-2 text-sm" disabled={busy || note.trim().length < 3} onClick={() => run(() => resolvePlanReport(rep.id, "dismiss", note))}>{c(T.dismiss)}</button>
                        {rep.target_type === "plan" ? (
                          <>
                            <button type="button" className="btn-secondary px-3 py-2 text-sm" disabled={busy || note.trim().length < 3} onClick={() => run(() => resolvePlanReport(rep.id, "pause_plan", note))}>{c(T.pause)}</button>
                            <button type="button" className="btn-primary px-3 py-2 text-sm" disabled={busy || note.trim().length < 3} onClick={() => run(() => resolvePlanReport(rep.id, "remove_plan", note))}>{c(T.remove)}</button>
                          </>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </article>
              ))}
            </div>
          ) : <p className="text-sm" style={{ color: "var(--muted)" }}>{c(T.empty)}</p>
        ) : null}
      </div>
    </main>
  );
}

export default function AdminPlansPage() {
  return (
    <AuthGate admin>
      <Desk />
    </AuthGate>
  );
}
