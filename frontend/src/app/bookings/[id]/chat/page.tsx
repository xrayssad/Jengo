"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Send } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import { ChatThreadSkeleton } from "@/components/Skeletons";
import { fetchBookingMessages, sendBookingMessage, type ChatMessage } from "@/lib/api";
import { goBack } from "@/lib/navigation";

function Thread() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const [items, setItems] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    fetchBookingMessages(id)
      .then((res) => {
        setItems(res.items || []);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open messages"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    const onPing = () => load({ quiet: true });
    window.addEventListener("jengo-chat", onPing);
    const t = window.setInterval(() => {
      if (!window.__jengoMqtt) load({ quiet: true });
    }, 12000);
    return () => {
      window.removeEventListener("jengo-chat", onPing);
      window.clearInterval(t);
    };
  }, [id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    try {
      const msg = await sendBookingMessage(id, t);
      setItems((cur) => [...cur, msg]);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message was not sent");
    }
  };

  return (
    <main className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--paper)" }}>
      <header className="topbar">
        <div className="canvas-read flex items-center gap-3 px-5">
          <button type="button" onClick={() => goBack(router)} className="soft-icon-btn shrink-0" aria-label="Back">
            <ArrowLeft size={18} color="var(--ink)" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold" style={{ color: "var(--ink)" }}>Write a message</h1>
            <p className="page-note">Buyer and seller only</p>
          </div>
        </div>
      </header>
      {loading ? (
        <ChatThreadSkeleton />
      ) : (
        <div className="flex-1 canvas-read w-full px-5 py-4 space-y-2">
          {error && <p className="text-sm font-semibold" style={{ color: "var(--error)" }}>{error}</p>}
          {items.length === 0 && !error && (
            <p className="text-sm text-center py-10" style={{ color: "var(--muted)" }}>Start this request chat.</p>
          )}
          {items.map((m) => (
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
      <form onSubmit={submit} className="keyboard-dock sticky px-4 py-3" style={{ bottom: "var(--keyboard-inset, 0px)", paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
        <div className="nav-island canvas-read w-full px-3 py-2 flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message..." className="flex-1 bg-transparent px-3 py-2.5 text-sm outline-none" style={{ color: "var(--ink)" }} />
          <button type="submit" className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--ink)", boxShadow: "var(--shadow-float)" }} aria-label="Send message">
            <Send size={18} color="var(--paper)" />
          </button>
        </div>
      </form>
    </main>
  );
}

export default function BookingChatPage() {
  return (
    <AuthGate>
      <Thread />
    </AuthGate>
  );
}
