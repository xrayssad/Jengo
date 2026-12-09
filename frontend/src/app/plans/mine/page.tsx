"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Bookmark, MessageSquare, Pause, Pencil, Play, Plus, Trash2, Inbox, ShoppingBag, Star } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import ScreenHeader from "@/components/ScreenHeader";
import { RatingLine } from "@/components/plans/Stars";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice, phoneTelHref, timeAgo } from "@/lib/api";
import { deletePlan, fetchDashboard, fetchMyDesigner, fetchMyPlans, publishPlan, setPlanStatus, type MyDesigner, type Plan } from "@/lib/plans/api";
import { EXTRA, ORDER, UI } from "@/lib/plans/copy";
import "@/components/plans/plans.css";

const T = {
  title: { sw: "Ramani zangu", en: "My plans" },
  note: { sw: "Dashibodi ya mbunifu", en: "Designer dashboard" },
  add: { sw: "Weka ramani mpya", en: "Add a plan" },
  profile: { sw: "Wasifu wangu", en: "My profile" },
  noProfile: { sw: "Tengeneza wasifu wa mbunifu ili uanze kuuza.", en: "Create a designer profile to start selling." },
  plans: { sw: "Ramani", en: "Plans" },
  views: { sw: "Wameona", en: "Views" },
  saves: { sw: "Wamehifadhi", en: "Saves" },
  leads: { sw: "Maulizo", en: "Inquiries" },
  status: {
    draft: { sw: "Rasimu", en: "Draft" },
    published: { sw: "Hewani", en: "Live" },
    paused: { sw: "Imesimamishwa", en: "Paused" },
    removed: { sw: "Imeondolewa", en: "Removed" },
  },
  pause: { sw: "Simamisha", en: "Pause" },
  resume: { sw: "Rudisha hewani", en: "Resume" },
  edit: { sw: "Hariri", en: "Edit" },
  remove: { sw: "Futa", en: "Delete" },
  confirm: { sw: "Futa ramani hii?", en: "Delete this plan?" },
  inbox: { sw: "Maulizo ya wateja", en: "Buyer inquiries" },
  noLeads: { sw: "Bado hakuna maulizo.", en: "No inquiries yet." },
  requests: { sw: "Maombi ya ramani maalum", en: "Custom plan requests" },
  channel: { call: { sw: "Simu", en: "Call" }, whatsapp: { sw: "WhatsApp", en: "WhatsApp" }, message: { sw: "Ujumbe", en: "Message" }, chat: { sw: "Chat", en: "Chat" } },
  reply: { sw: "Jibu kwenye chat", en: "Reply in chat" },
  response: { sw: "Muda wa kujibu", en: "Response time" },
  minutes: { sw: "dakika {n}", en: "{n} min" },
};

export default function MyPlansPage() {
  const router = useRouter();
  const { c } = usePlansCopy();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [me, setMe] = useState<MyDesigner | null>(null);
  const [dash, setDash] = useState<Awaited<ReturnType<typeof fetchDashboard>> | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    fetchMyDesigner().then(setMe).catch(() => {});
    fetchMyPlans().then((res) => setPlans(res.items || [])).catch((err) => setError(err instanceof Error ? err.message : ""));
    fetchDashboard().then(setDash).catch(() => {});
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

  const totals = dash?.totals;
  const stats = Object.fromEntries((dash?.per_plan || []).map((p) => [p.id, p]));
  return (
    <AuthGate>
      <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
        <ScreenHeader title={c(T.title)} note={c(T.note)} backLabel="Back" onBack={() => router.push("/plans")} />
        <div className="canvas-read px-4 pt-2 space-y-3">
          {me && !me.profile ? (
            <div className="wizard-banner">
              <p>{c(T.noProfile)}</p>
              <div><Link href="/designers/me" className="btn-primary px-4">{c(T.profile)}</Link></div>
            </div>
          ) : null}
          <div className="flex gap-2">
            <Link href="/plans/new" className="btn-primary flex-1 inline-flex items-center justify-center gap-2 py-3 text-sm"><Plus size={16} aria-hidden />{c(T.add)}</Link>
            <Link href="/designers/me" className="btn-secondary inline-flex flex-none items-center justify-center whitespace-nowrap px-4 py-3 text-sm">{c(T.profile)}</Link>
          </div>

          {totals ? (
            <div className="plan-stats">
              <div><strong>{totals.published}/{totals.plans}</strong><span>{c(T.plans)}</span></div>
              <div><strong>{totals.views}</strong><span>{c(T.views)}</span></div>
              <div><strong>{totals.saves}</strong><span>{c(T.saves)}</span></div>
              <div><strong>{totals.inquiries}</strong><span>{c(T.leads)}</span></div>
            </div>
          ) : null}
          {totals && totals.orders != null ? (
            <div className="plan-stats">
              <div><strong>{totals.orders}</strong><span>{c(ORDER.orders)}</span></div>
              <div><strong>{totals.open_orders ?? 0}</strong><span>{c(ORDER.open)}</span></div>
              <div><strong>{totals.sold ?? 0}</strong><span>{c(ORDER.sold)}</span></div>
              <div><strong>{formatPrice(totals.sold_value ?? 0)}</strong><span>{c(ORDER.value)}</span></div>
            </div>
          ) : null}
          {dash?.rating ? <p className="plan-fine plan-inline">{c(EXTRA.rating)}: <RatingLine rating={dash.rating} compact /></p> : null}
          <Link href="/plans/orders?tab=sales" className="btn-secondary flex items-center justify-center gap-2 w-full py-3 text-sm">
            <ShoppingBag size={16} aria-hidden />
            {c(ORDER.sales)}{totals?.open_orders ? ` (${totals.open_orders})` : ""}
          </Link>
          {dash?.response_minutes != null ? (
            <p className="plan-fine">{c(T.response)}: {c(T.minutes, { n: Math.round(dash.response_minutes) })}{dash.response === "within_hour" ? ` · ${c(UI.responseHour)}` : dash.response === "within_day" ? ` · ${c(UI.responseDay)}` : ""}</p>
          ) : null}
          {error ? <p className="wizard-error">{error}</p> : null}

          <ul className="plan-mine">
            {plans.map((plan) => (
              <li key={plan.id} className="seller-card">
                <Link href={`/plans/${plan.id}`} className="plan-mine-head">
                  <span className="plan-mine-thumb">{plan.cover_url ? <img src={plan.cover_url} alt="" loading="lazy" /> : null}</span>
                  <span className="min-w-0 flex-1">
                    <span className="plan-seller-name"><span>{plan.title || plan.code}</span></span>
                    <span className="plan-fine block">
                      <span className={`plan-badge is-${plan.status}`}>{c(T.status[plan.status])}</span> {plan.code}
                      {plan.price_from ? ` · ${c(UI.from, { n: formatPrice(plan.price_from) })}` : ""}
                    </span>
                    <span className="plan-fine plan-inline">
                      <span><Eye size={12} aria-hidden /> {plan.views_count}</span>
                      <span><Bookmark size={12} aria-hidden /> {plan.saves_count}</span>
                      <span><MessageSquare size={12} aria-hidden /> {plan.inquiries_count}</span>
                      {stats[plan.id] ? <span><ShoppingBag size={12} aria-hidden /> {stats[plan.id].orders}</span> : null}
                      {stats[plan.id]?.rating ? <span><Star size={12} aria-hidden /> {stats[plan.id].rating?.average.toFixed(1)}</span> : null}
                    </span>
                  </span>
                </Link>
                <div className="plan-mine-actions">
                  <Link href={`/plans/new?id=${plan.id}`} className="plan-link-btn"><Pencil size={14} aria-hidden />{c(T.edit)}</Link>
                  {plan.status === "published" ? (
                    <button type="button" className="plan-link-btn" onClick={() => act(() => setPlanStatus(plan.id, "paused"))}><Pause size={14} aria-hidden />{c(T.pause)}</button>
                  ) : plan.status === "paused" ? (
                    <button type="button" className="plan-link-btn" onClick={() => act(() => publishPlan(plan.id))}><Play size={14} aria-hidden />{c(T.resume)}</button>
                  ) : null}
                  <button type="button" className="plan-link-btn is-danger" onClick={() => window.confirm(c(T.confirm)) && act(() => deletePlan(plan.id))}><Trash2 size={14} aria-hidden />{c(T.remove)}</button>
                </div>
              </li>
            ))}
          </ul>

          <section className="plan-section">
            <h2 className="plan-h2">{c(T.inbox)}</h2>
            {dash?.inquiries.length ? (
              <ul className="plan-leads">
                {dash.inquiries.map((lead) => (
                  <li key={lead.id}>
                    <p><strong>{lead.buyer_name || "—"}</strong> · {c(T.channel[lead.channel as keyof typeof T.channel] || T.channel.message)} · {timeAgo(lead.created_at)}</p>
                    <p className="plan-fine">{lead.plan_title}</p>
                    {lead.message ? <p className="plan-text">{lead.message}</p> : null}
                    {lead.buyer_phone ? <a className="plan-link-btn" href={phoneTelHref(lead.buyer_phone)}>{lead.buyer_phone}</a> : null}
                    {lead.channel === "chat" && lead.buyer_id ? <Link className="plan-link-btn" href={`/plans/${lead.plan_id}/chat?peer=${encodeURIComponent(lead.buyer_id)}`}>{c(T.reply)}</Link> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="plan-fine">{c(T.noLeads)}</p>
            )}
          </section>
          <Link href="/plans/requests?tab=inbox" className="btn-secondary flex items-center justify-center gap-2 w-full py-3 text-sm">
            <Inbox size={16} aria-hidden />
            {c(T.requests)}
          </Link>
        </div>
      </main>
    </AuthGate>
  );
}
