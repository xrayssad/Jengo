"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import { timeAgo } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { fetchReports, resolveReports, type ReportAction, type ReportGroup } from "@/lib/trust";

type Status = "open" | "resolved";

const COPY = {
  sw: {
    title: "Ripoti", note: "Matangazo na akaunti zilizoripotiwa", open: "Zinasubiri", resolved: "Zimeshughulikiwa",
    empty: "Hakuna ripoti hapa.", loading: "Inapakia...", fail: "Imeshindikana kupakia", listing: "Tangazo", profile: "Akaunti",
    people: "waliripoti", gone: "Halipo tena au jina si sahihi", owner: "Mwenye tangazo", by: "kutoka kwa",
    placeholder: "Maelezo ya uamuzi (lazima)", dismiss: "Funga ripoti", hide: "Ficha tangazo", restore: "Rudisha tangazo",
    suspend: "Simamisha akaunti", protected: "Akaunti ya admin haiwezi kusimamishwa hapa.", done: "Uamuzi umehifadhiwa.",
    active: "Hai", hidden: "Imesimamishwa na mwenyewe", rejected: "Imefichwa na Jengo", suspended: "Imesimamishwa", impersonation: "Kujifanya mtu mwingine",
  },
  en: {
    title: "Reports", note: "Reported listings and accounts", open: "Open", resolved: "Handled",
    empty: "No reports here.", loading: "Loading...", fail: "Could not load", listing: "Listing", profile: "Account",
    people: "reported", gone: "No longer exists, or the name is wrong", owner: "Owner", by: "from",
    placeholder: "Decision note (required)", dismiss: "Close report", hide: "Hide listing", restore: "Restore listing",
    suspend: "Suspend account", protected: "An admin account cannot be suspended here.", done: "Decision saved.",
    active: "Live", hidden: "Paused by owner", rejected: "Hidden by Jengo", suspended: "Suspended", impersonation: "Impersonation",
  },
};

function actionsFor(item: ReportGroup): ReportAction[] {
  if (!item.target) return ["dismiss"];
  if (item.target_type === "listing") return item.target.status === "rejected" ? ["dismiss", "restore"] : ["dismiss", "hide"];
  return item.target.owner?.is_admin || item.target.status === "suspended" ? ["dismiss"] : ["dismiss", "suspend"];
}

function ReportCard({ item, open, onDone }: { item: ReportGroup; open: boolean; onDone: () => Promise<void> }) {
  const { t, lang } = useI18n();
  const c = COPY[lang === "sw" ? "sw" : "en"];
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const owner = item.target?.owner;
  const statusText = item.target ? c[item.target.status as "active"] || item.target.status : "";

  const act = async (action: ReportAction) => {
    setBusy(true);
    setError("");
    try {
      await resolveReports({ target_type: item.target_type, target_id: item.target_id, action, note: note.trim() });
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : c.fail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="sheet p-4 space-y-3">
      <div>
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {c[item.target_type]} · {item.people} {c.people}{item.latest_at ? ` · ${timeAgo(item.latest_at)}` : ""}
        </p>
        <p className="text-base font-semibold break-words mt-1">
          {item.target && item.target_type === "listing" ? (
            <Link href={`/tangazo/${item.target_id}`} className="underline underline-offset-2">{item.target.title}</Link>
          ) : item.target?.title || item.target_id}
        </p>
        <p className="text-sm break-words" style={{ color: "var(--muted)" }}>
          {item.target ? statusText : c.gone}
          {owner ? ` · ${item.target_type === "listing" ? `${c.owner}: ` : ""}@${owner.username || "—"}` : ""}
        </p>
      </div>
      <p className="text-sm font-semibold">
        {Object.entries(item.reasons).map(([code, n]) => `${code === "impersonation" ? c.impersonation : t(`report.${code}`)}${n > 1 ? ` (${n})` : ""}`).join(" · ")}
      </p>
      {item.reports.some((row) => row.note) ? (
        <ul className="space-y-1">
          {item.reports.filter((row) => row.note).map((row) => (
            <li key={row.id} className="text-sm break-words">“{row.note}” <span style={{ color: "var(--muted)" }}>{row.reporter ? `${c.by} @${row.reporter}` : ""}</span></li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <>
          <textarea className="input-chocolate w-full px-4 py-3 text-sm" rows={2} maxLength={500} aria-label={c.placeholder} placeholder={c.placeholder} value={note} onChange={(event) => setNote(event.target.value)} />
          {item.target_type === "profile" && owner?.is_admin ? <p className="text-xs" style={{ color: "var(--muted)" }}>{c.protected}</p> : null}
          {error ? <p className="text-sm font-semibold" role="alert" style={{ color: "var(--error)" }}>{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            {actionsFor(item).map((action) => (
              <button key={action} type="button" className={`${action === "dismiss" ? "btn-secondary" : "btn-primary"} px-4 flex-1`} disabled={busy || note.trim().length < 3} onClick={() => void act(action)}>
                {c[action]}
              </button>
            ))}
          </div>
        </>
      ) : item.resolution ? (
        <p className="text-sm break-words"><strong>{c[item.resolution]}</strong>{item.resolution_note ? `: ${item.resolution_note}` : ""}</p>
      ) : null}
    </article>
  );
}

function Desk() {
  const { lang } = useI18n();
  const c = COPY[lang === "sw" ? "sw" : "en"];
  const [status, setStatus] = useState<Status>("open");
  const [loaded, setLoaded] = useState<{ status: Status; items: ReportGroup[]; error: string } | null>(null);
  const [notice, setNotice] = useState(false);

  const load = useCallback(async (isStale: () => boolean = () => false) => {
    try {
      const res = await fetchReports(status);
      if (!isStale()) setLoaded({ status, items: res.items || [], error: "" });
    } catch (err) {
      if (!isStale()) setLoaded({ status, items: [], error: err instanceof Error ? err.message : "error" });
    }
  }, [status]);

  useEffect(() => {
    let stale = false;
    void (async () => { await load(() => stale); })();
    return () => { stale = true; };
  }, [load]);

  const ready = loaded?.status === status ? loaded : null;
  return (
    <main className="min-h-screen pb-10" style={{ backgroundColor: "var(--paper)", color: "var(--ink)" }}>
      <header className="topbar">
        <div className="max-w-5xl mx-auto px-5 flex items-center gap-3">
          <Link href="/admin" className="soft-icon-btn shrink-0" aria-label={lang === "sw" ? "Rudi" : "Back"}>
            <ArrowLeft size={18} color="var(--ink)" />
          </Link>
          <div>
            <h1 className="page-title">{c.title}</h1>
            <p className="page-note">{c.note}</p>
          </div>
        </div>
      </header>
      <div className="max-w-5xl mx-auto px-5 py-5 space-y-4">
        <div className="flex gap-2">
          {(["open", "resolved"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={status === item} className={status === item ? "filter-chip is-on" : "filter-chip"} onClick={() => { setStatus(item); setNotice(false); }}>
              {c[item]}
            </button>
          ))}
        </div>
        {notice ? <p className="text-sm font-semibold" role="status" style={{ color: "var(--success)" }}>{c.done}</p> : null}
        {ready?.error ? <p className="text-sm font-semibold" role="alert" style={{ color: "var(--error)" }}>{ready.error}</p> : null}
        {!ready ? <p className="text-sm" style={{ color: "var(--muted)" }}>{c.loading}</p> : null}
        {ready && !ready.error && !ready.items.length ? <p className="text-sm" style={{ color: "var(--muted)" }}>{c.empty}</p> : null}
        {ready?.items.map((item) => (
          <ReportCard key={`${item.target_type}:${item.target_id}`} item={item} open={status === "open"} onDone={async () => { setNotice(true); await load(); }} />
        ))}
      </div>
    </main>
  );
}

export default function AdminReportsPage() {
  return (
    <AuthGate admin>
      <Desk />
    </AuthGate>
  );
}
