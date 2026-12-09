"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import BottomSheet from "@/components/BottomSheet";
import ScreenHeader from "@/components/ScreenHeader";
import VerifiedBadge from "@/components/VerifiedBadge";
import AttachmentList from "@/components/plans/AttachmentList";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice, phoneTelHref, phoneWaHref, timeAgo } from "@/lib/api";
import { acceptPlanQuote, closePlanRequest, fetchMyPlanRequests, fetchPlanRequestInbox, sendPlanQuote, type PlanRequest } from "@/lib/plans/api";
import { UI, VERIFIED_MARK } from "@/lib/plans/copy";
import "@/components/plans/plans.css";

const T = {
  title: { sw: "Maombi ya ramani", en: "Plan requests" },
  mine: { sw: "Maombi yangu", en: "My requests" },
  inbox: { sw: "Kwa wabunifu", en: "For designers" },
  none: { sw: "Hakuna maombi bado.", en: "No requests yet." },
  noQuotes: { sw: "Bado hakuna bei. Wabunifu wataleta bei hapa.", en: "No quotes yet. Designers' quotes appear here." },
  accept: { sw: "Chagua huyu", en: "Choose this one" },
  accepted: { sw: "Umechagua", en: "Chosen" },
  close: { sw: "Funga ombi", en: "Close request" },
  status: { open: { sw: "Wazi", en: "Open" }, closed: { sw: "Imefungwa", en: "Closed" }, awarded: { sw: "Umechagua mbunifu", en: "Designer chosen" } },
  quote: { sw: "Tuma bei", en: "Send a quote" },
  update: { sw: "Badilisha bei", en: "Update quote" },
  price: { sw: "Bei (TSh)", en: "Price (TSh)" },
  days: { sw: "Muda (siku)", en: "Timeline (days)" },
  message: { sw: "Ujumbe kwa mteja", en: "Message to the buyer" },
  yourQuote: { sw: "Bei yako: TSh {p} · siku {d}", en: "Your quote: TSh {p} · {d} days" },
  plot: { sw: "Kiwanja", en: "Plot" },
  budget: { sw: "Bajeti", en: "Budget" },
  needProfile: { sw: "Tengeneza wasifu wa mbunifu ili uone maombi.", en: "Create a designer profile to see requests." },
  profile: { sw: "Wasifu", en: "Profile" },
  new: { sw: "Omba ramani maalum", en: "Request a custom plan" },
};

function summary(req: PlanRequest, c: (copy: { sw: string; en: string }, vars?: Record<string, string | number>) => string) {
  const plot = req.plot_w && req.plot_d ? `${req.plot_w}×${req.plot_d} m` : req.plot_area ? `${req.plot_area} m²` : "";
  const budget = req.budget_low || req.budget_high ? `TSh ${formatPrice(req.budget_low || 0)}–${formatPrice(req.budget_high || req.budget_low || 0)}` : "";
  return [req.region, plot ? `${c(T.plot)} ${plot}` : "", c(UI.beds, { n: req.bedrooms }), c(UI.floors, { n: req.floors }), budget ? `${c(T.budget)} ${budget}` : ""].filter(Boolean).join(" · ");
}

export default function RequestsClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { c } = usePlansCopy();
  const [tab, setTab] = useState<"mine" | "inbox">(params?.get("tab") === "inbox" ? "inbox" : "mine");
  const [mine, setMine] = useState<PlanRequest[]>([]);
  const [inbox, setInbox] = useState<PlanRequest[]>([]);
  const [inboxError, setInboxError] = useState("");
  const [error, setError] = useState("");
  const [quoting, setQuoting] = useState<PlanRequest | null>(null);
  const [quote, setQuote] = useState({ price: "", days: "", message: "" });
  const [sending, setSending] = useState(false);

  const load = () => {
    fetchMyPlanRequests().then((res) => setMine(res.items || [])).catch((err) => setError(err instanceof Error ? err.message : ""));
    fetchPlanRequestInbox()
      .then((res) => {
        setInbox(res.items || []);
        setInboxError("");
      })
      .catch((err) => setInboxError(err instanceof Error ? err.message : ""));
  };
  useEffect(load, []);

  const act = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    }
  };

  const send = async () => {
    if (!quoting) return;
    setSending(true);
    setError("");
    try {
      await sendPlanQuote(quoting.id, { price: Number(quote.price.replace(/\D/g, "")), days: Number(quote.days.replace(/\D/g, "")), message: quote.message.trim() });
      if (window.history.state?.jengoSheet) window.history.back();
      setQuoting(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthGate>
      <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
        <ScreenHeader title={c(T.title)} backLabel="Back" onBack={() => router.push("/plans")} />
        <div className="canvas-read px-4 pt-2 space-y-3">
          <div className="deal-switch plan-tabs" role="tablist">
            {(["mine", "inbox"] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => setTab(key)}>
                {c(T[key])}
              </button>
            ))}
          </div>
          {error ? <p className="wizard-error">{error}</p> : null}

          {tab === "mine" ? (
            <>
              <Link href="/plans/request" className="btn-primary flex items-center justify-center w-full py-3 text-sm">{c(T.new)}</Link>
              {!mine.length ? <p className="plan-fine text-center py-6">{c(T.none)}</p> : null}
              {mine.map((req) => (
                <article key={req.id} className="seller-card">
                  <p className="plan-inline"><span className={`plan-badge is-${req.status}`}>{c(T.status[req.status])}</span><span className="plan-fine">{timeAgo(req.created_at)}</span></p>
                  <p className="plan-text mt-1">{summary(req, c)}</p>
                  {req.style_notes ? <p className="plan-fine">{req.style_notes}</p> : null}
                  <AttachmentList requestId={req.id} items={req.attachments} />
                  <div className="plan-quotes">
                    {!req.quotes?.length ? <p className="plan-fine">{c(T.noQuotes)}</p> : null}
                    {(req.quotes || []).slice().sort((a, b) => a.price - b.price).map((q) => (
                      <div key={q.id} className={q.status === "accepted" ? "plan-quote is-on" : "plan-quote"}>
                        <div className="plan-package-head">
                          <strong className="plan-inline">
                            <Link href={`/designers/${q.designer.id}`}>{q.designer.firm_name || q.designer.name}</Link>
                            {q.designer.blue_tick ? <VerifiedBadge size="sm" /> : null}
                            {q.designer.verified ? <span className="plan-badge is-verified">{c(VERIFIED_MARK)}</span> : null}
                          </strong>
                          <span>TSh {formatPrice(q.price)}</span>
                        </div>
                        <p className="plan-fine">{c(UI.days, { n: q.days })}</p>
                        <p className="plan-text">{q.message}</p>
                        {q.status === "accepted" ? (
                          <div className="plan-inline mt-2">
                            <span className="plan-badge is-verified">{c(T.accepted)}</span>
                            {q.phone ? <a className="plan-link-btn" href={phoneTelHref(q.phone)}><Phone size={14} aria-hidden />{c(UI.call)}</a> : null}
                            {q.whatsapp || q.phone ? <a className="plan-link-btn" href={phoneWaHref(q.whatsapp || q.phone || "")} target="_blank" rel="noreferrer"><MessageCircle size={14} aria-hidden />{c(UI.whatsapp)}</a> : null}
                          </div>
                        ) : req.status === "open" ? (
                          <button type="button" className="btn-secondary px-4 py-2 text-sm mt-2" onClick={() => act(() => acceptPlanQuote(req.id, q.id))}>{c(T.accept)}</button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  {req.status === "open" ? <button type="button" className="plan-link-btn mt-2" onClick={() => act(() => closePlanRequest(req.id))}>{c(T.close)}</button> : null}
                </article>
              ))}
            </>
          ) : (
            <>
              {inboxError ? (
                <div className="wizard-banner">
                  <p>{c(T.needProfile)}</p>
                  <div><Link href="/designers/me" className="btn-primary px-4">{c(T.profile)}</Link></div>
                </div>
              ) : null}
              {!inboxError && !inbox.length ? <p className="plan-fine text-center py-6">{c(T.none)}</p> : null}
              {inbox.map((req) => (
                <article key={req.id} className="seller-card">
                  <p className="plan-fine">{timeAgo(req.created_at)}{req.timeline ? ` · ${req.timeline}` : ""}</p>
                  <p className="plan-text mt-1">{summary(req, c)}</p>
                  {req.style_notes ? <p className="plan-fine">{req.style_notes}</p> : null}
                  <AttachmentList requestId={req.id} items={req.attachments} />
                  {req.my_quote ? <p className="plan-fine mt-1">{c(T.yourQuote, { p: formatPrice(req.my_quote.price), d: req.my_quote.days })}</p> : null}
                  <button
                    type="button"
                    className="btn-primary px-4 py-2 text-sm mt-2"
                    onClick={() => {
                      setQuote({ price: req.my_quote ? String(req.my_quote.price) : "", days: req.my_quote ? String(req.my_quote.days) : "", message: "" });
                      setQuoting(req);
                    }}
                  >
                    {req.my_quote ? c(T.update) : c(T.quote)}
                  </button>
                </article>
              ))}
            </>
          )}
        </div>
        <BottomSheet open={Boolean(quoting)} title={c(T.quote)} onClose={() => setQuoting(null)}>
          <div className="plan-form">
            {quoting ? <p className="plan-fine">{summary(quoting, c)}</p> : null}
            <label className="wizard-field">
              <span className="wizard-label">{c(T.price)}</span>
              <input className="wizard-input" inputMode="numeric" value={quote.price} onChange={(e) => setQuote({ ...quote, price: e.target.value })} />
            </label>
            <label className="wizard-field">
              <span className="wizard-label">{c(T.days)}</span>
              <input className="wizard-input" inputMode="numeric" value={quote.days} onChange={(e) => setQuote({ ...quote, days: e.target.value })} />
            </label>
            <label className="wizard-field">
              <span className="wizard-label">{c(T.message)}</span>
              <textarea className="wizard-input" rows={3} maxLength={1000} value={quote.message} onChange={(e) => setQuote({ ...quote, message: e.target.value })} />
            </label>
            <button type="button" className="btn-primary w-full" disabled={sending || !quote.price || !quote.days || quote.message.trim().length < 5} onClick={send}>{c(T.quote)}</button>
          </div>
        </BottomSheet>
      </main>
    </AuthGate>
  );
}
