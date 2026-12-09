"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, Send } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import { ChatThreadSkeleton } from "@/components/Skeletons";
import ReportSheet from "@/components/plans/ReportSheet";
import { PlanBlank } from "@/components/plans/PlanCard";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice } from "@/lib/api";
import { blockPlanPerson, fetchPlanChat, sendPlanChat, type PlanChat } from "@/lib/plans/api";
import { UI } from "@/lib/plans/copy";
import { chatText, parseOrderLine } from "@/lib/plans/orders";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

const T = {
  note: { sw: "Mazungumzo kuhusu ramani", en: "Conversation about a plan" },
  empty: { sw: "Uliza bei, vifurushi au marekebisho. Mbunifu atajibu hapa.", en: "Ask about the price, packages or changes. The designer replies here." },
  write: { sw: "Andika ujumbe...", en: "Write a message..." },
  send: { sw: "Tuma", en: "Send" },
  block: { sw: "Zuia", en: "Block" },
  unblock: { sw: "Ondoa kizuizi", en: "Unblock" },
  blockedMe: { sw: "Umemzuia mtu huyu. Hamwezi kutumiana ujumbe.", en: "You blocked this person. Neither of you can send messages." },
  blocked: { sw: "Huwezi kutuma ujumbe kwenye mazungumzo haya.", en: "You can't send messages in this conversation." },
  pay: { sw: "Usilipe nje ya utaratibu unaoeleweka. Jengo haitakuomba ulipe kwa M-Pesa kwenye chat.", en: "Do not pay outside a clear agreement. Jengo never asks you to pay by mobile money in chat." },
  quick1: { sw: "Bei ya PDF ni ngapi?", en: "How much is the PDF set?" },
  quick2: { sw: "Unaweza kubadilisha kwa kiwanja changu?", en: "Can you adapt it to my plot?" },
  quick3: { sw: "Je, ina BoQ?", en: "Does it include a BoQ?" },
};

const PAY_WORDS = /mpesa|m-pesa|tigo\s*pesa|airtel\s*money|lipa|tuma pesa|akaunti|send money/i;

export default function PlanChatClient({ id, peer }: { id: string; peer: string }) {
  const router = useRouter();
  const { c, lang } = usePlansCopy();
  const [chat, setChat] = useState<PlanChat | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetchPlanChat(id, peer)
      .then((res) => {
        setChat(res);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : ""))
      .finally(() => setLoading(false));
  }, [id, peer]);

  useEffect(() => {
    load();
    const onPing = () => load();
    window.addEventListener("jengo-chat", onPing);
    const timer = window.setInterval(() => {
      if (!window.__jengoMqtt) load();
    }, 12000);
    return () => {
      window.removeEventListener("jengo-chat", onPing);
      window.clearInterval(timer);
    };
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const msg = await sendPlanChat(id, body, peer);
      setChat((cur) => (cur ? { ...cur, items: [...cur.items, msg] } : cur));
      setText("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = async () => {
    if (!chat) return;
    try {
      const res = await blockPlanPerson(chat.peer.id, !chat.blocked_by_me);
      setChat({ ...chat, blocked_by_me: res.blocked, blocked: res.blocked || (chat.blocked && !chat.blocked_by_me) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    }
  };

  const plan = chat?.plan;
  return (
    <AuthGate>
      <main className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--paper)" }}>
        <header className="topbar">
          <div className="canvas-read flex items-center gap-3 px-5">
            <button type="button" onClick={() => goBack(router)} className="soft-icon-btn shrink-0" aria-label="Back">
              <ArrowLeft size={18} color="var(--ink)" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="name-line text-lg font-bold" style={{ color: "var(--ink)" }}>
                <span className="truncate">{chat?.peer.name || plan?.title || c(UI.tileLong)}</span>
              </h1>
              <p className="page-note">{c(T.note)}</p>
            </div>
          </div>
        </header>
        {plan ? (
          <Link href={`/plans/${plan.id}`} className="chat-pin plan-chat-pin">
            {/* eslint-disable-next-line @next/next/no-img-element -- small chat pin, same as the listing chat */}
            {plan.cover_url ? <img src={plan.cover_url} alt="" width={48} height={48} decoding="async" /> : <span aria-hidden className="plan-chat-blank"><PlanBlank plan={{ bedrooms: null, floors: 0, built_area_m2: null }} /></span>}
            <span className="chat-pin-copy">
              <strong>{plan.title}</strong>
              <small>{plan.price_from ? c(UI.from, { n: formatPrice(plan.price_from) }) : plan.code}</small>
            </span>
          </Link>
        ) : null}
        {chat ? (
          <div className="canvas-read w-full px-5 pt-2 plan-chat-tools">
            <button type="button" className="plan-link-btn" onClick={toggleBlock}>
              <Ban size={14} aria-hidden />
              {c(chat.blocked_by_me ? T.unblock : T.block)}
            </button>
            <ReportSheet targetType="user" targetId={chat.peer.id} />
          </div>
        ) : null}
        {loading ? (
          <ChatThreadSkeleton />
        ) : (
          <div className="flex-1 canvas-read w-full px-5 py-4 space-y-2">
            {error ? <p className="text-sm font-semibold" style={{ color: "var(--error)" }}>{error}</p> : null}
            {chat?.items.some((m) => !m.mine && !parseOrderLine(m.body || "") && PAY_WORDS.test(m.body || "")) ? <p className="fit-note">{c(T.pay)}</p> : null}
            {chat && !chat.items.length && !error ? <p className="text-sm text-center py-10" style={{ color: "var(--muted)" }}>{c(T.empty)}</p> : null}
            {(chat?.items || []).map((m) => parseOrderLine(m.body || "") ? (
              <p key={m.id} className="plan-chat-system" role="status">{chatText(m.body, lang)}</p>
            ) : (
              <div key={m.id} className="flex" style={{ justifyContent: m.mine ? "flex-end" : "flex-start" }}>
                <div
                  className="chat-bubble max-w-[80%] px-3.5 py-2.5 text-sm"
                  style={
                    m.mine
                      ? { backgroundColor: "var(--ink)", color: "var(--paper)", boxShadow: "var(--shadow-quiet)" }
                      : { backgroundColor: "var(--surface)", color: "var(--ink)", border: "1px solid rgba(var(--caramel-rgb),0.22)", boxShadow: "var(--shadow-quiet)" }
                  }
                >
                  {m.body}
                </div>
              </div>
            ))}
          </div>
        )}
        {chat?.blocked ? (
          <p className="canvas-read w-full px-5 pb-6 plan-fine text-center">{c(chat.blocked_by_me ? T.blockedMe : T.blocked)}</p>
        ) : (
          <form onSubmit={submit} className="keyboard-dock sticky px-4 py-3" style={{ bottom: "var(--keyboard-inset, 0px)", paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
            <div className="nav-island canvas-read w-full px-3 py-2 flex flex-col gap-2">
              {chat && !chat.items.length ? (
                <div className="flex gap-2 overflow-x-auto">
                  {[T.quick1, T.quick2, T.quick3].map((q) => (
                    <button key={q.en} type="button" className="filter-chip shrink-0" onClick={() => setText(c(q))}>{c(q)}</button>
                  ))}
                </div>
              ) : null}
              <div className="flex gap-2 items-center">
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={c(T.write)} maxLength={2000} className="flex-1 bg-transparent px-3 py-2.5 text-sm outline-none" style={{ color: "var(--ink)" }} enterKeyHint="send" aria-label={c(T.write)} />
                <button type="submit" disabled={busy} className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--ink)", boxShadow: "var(--shadow-float)" }} aria-label={c(T.send)}>
                  <Send size={18} color="var(--paper)" />
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
    </AuthGate>
  );
}
