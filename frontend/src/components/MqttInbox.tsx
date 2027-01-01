"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Send } from "lucide-react";
import { fetchInbox, fetchMqttSession, getAuthUser, getToken, refreshAuth } from "@/lib/api";
import { useT } from "@/lib/i18n";

type Ping = { type?: string; thread_key?: string; id?: string; listing_id?: string; reel_id?: string; likes_count?: number };
type Unwatch = () => void;
type Ctx = { unread: boolean; clear: () => void; watchListing: (id: string) => Unwatch; watchTopic: (topic: string) => Unwatch };

const InboxCtx = createContext<Ctx>({ unread: false, clear: () => {}, watchListing: () => () => {}, watchTopic: () => () => {} });

function unreadKey() {
  const uid = getAuthUser()?.user_id || "";
  return uid ? `jengo_inbox_unread:${uid}` : "jengo_inbox_unread";
}

function seenKey() {
  const uid = getAuthUser()?.user_id || "";
  return uid ? `jengo_inbox_seen:${uid}` : "jengo_inbox_seen";
}

type MqttClient = {
  subscribe: (topic: string) => void;
  unsubscribe: (topic: string) => void;
  end: (force?: boolean) => void;
  on: (ev: string, fn: (...args: unknown[]) => void) => void;
};

export function useInboxLive() {
  return useContext(InboxCtx);
}

function persistUnread(on: boolean) {
  try {
    localStorage.setItem(unreadKey(), on ? "1" : "0");
    if (!on) localStorage.setItem(seenKey(), new Date().toISOString());
  } catch {
    /* quota */
  }
}

function viewingInbox(path: string) {
  return path === "/messages";
}

function skipInbox(path: string) {
  return (
    path.startsWith("/login") ||
    path.startsWith("/register") ||
    path.startsWith("/verify") ||
    path.startsWith("/auth")
  );
}

export function InboxLink({ className }: { className?: string }) {
  const inbox = useInboxLive();
  const t = useT();
  return (
    <Link href="/messages" className={className} aria-label={t("messages")}>
      <span className="relative inline-flex">
        <Send size={18} color="currentColor" />
        {inbox.unread && (
          <span
            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: "var(--accent)", boxShadow: "0 0 0 2px var(--surface)" }}
          />
        )}
      </span>
    </Link>
  );
}

export default function MqttInbox({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "";
  const pathRef = useRef(path);
  pathRef.current = path;
  const [unread, setUnread] = useState(false);
  const clientRef = useRef<MqttClient | null>(null);
  const prefixRef = useRef("");
  const watched = useRef(new Map<string, number>());
  const topics = useRef(new Set<string>());

  const markUnread = useCallback(() => {
    setUnread(true);
    persistUnread(true);
  }, []);

  const clear = useCallback(() => {
    setUnread(false);
    persistUnread(false);
  }, []);

  const subscribeListing = (id: string) => {
    const topic = prefixRef.current && id ? `${prefixRef.current}${id}` : "";
    if (topic) clientRef.current?.subscribe(topic);
  };

  const watchListing = useCallback((id: string) => {
    if (!id) return () => {};
    const n = (watched.current.get(id) || 0) + 1;
    watched.current.set(id, n);
    if (n === 1) subscribeListing(id);
    return () => {
      const left = (watched.current.get(id) || 1) - 1;
      if (left <= 0) {
        watched.current.delete(id);
        const topic = prefixRef.current ? `${prefixRef.current}${id}` : "";
        if (topic) clientRef.current?.unsubscribe(topic);
      } else {
        watched.current.set(id, left);
      }
    };
  }, []);

  /** One watcher per topic. The topic is remembered, so a reconnect subscribes again. */
  const watchTopic = useCallback((topic: string) => {
    topics.current.add(topic);
    clientRef.current?.subscribe(topic);
    return () => {
      topics.current.delete(topic);
      clientRef.current?.unsubscribe(topic);
    };
  }, []);

  const [userId, setUserId] = useState("");

  useEffect(() => {
    setUserId(getAuthUser()?.user_id || "");
  }, []);

  useEffect(() => {
    try {
      if (!localStorage.getItem(seenKey())) localStorage.setItem(seenKey(), new Date().toISOString());
      setUnread(localStorage.getItem(unreadKey()) === "1");
    } catch {
      /* private mode */
    }
  }, [userId]);

  useEffect(() => {
    if (viewingInbox(path)) clear();
  }, [path, clear]);

  useEffect(() => {
    let stop = false;
    let wait: number | undefined;
    let poll: number | undefined;

    const onPing = (ping: Ping) => {
      if (ping.type === "admin") {
        window.dispatchEvent(new Event("jengo-admin"));
        return;
      }
      if (ping.type === "like") {
        window.dispatchEvent(new CustomEvent("jengo-like", { detail: ping }));
        return;
      }
      if (ping.type === "reel_like") {
        window.dispatchEvent(new CustomEvent("jengo-reel-like", { detail: ping }));
        return;
      }
      window.dispatchEvent(new CustomEvent("jengo-chat", { detail: ping }));
      if (!viewingInbox(pathRef.current)) markUnread();
    };

    const signedIn = () => Boolean(getAuthUser() && getToken());

    const checkInbox = async () => {
      if (!signedIn() || skipInbox(pathRef.current)) return;
      try {
        const res = await fetchInbox();
        const seen = localStorage.getItem(seenKey()) || "";
        const hasNew = (res.items || []).some((m) => (m.created_at || "") > seen);
        if (hasNew && !viewingInbox(pathRef.current)) markUnread();
      } catch (err) {
        const status = err && typeof err === "object" && "status" in err ? Number((err as { status?: number }).status) : 0;
        if (status === 401) {
          // Try renew; never wipe a live browsing session from a single inbox poll failure.
          // Definitive expiry is handled inside renewSession (401 on /auth/refresh).
          await refreshAuth();
        }
      }
    };

    const start = async () => {
      if (stop || clientRef.current) return;
      if (!signedIn() || skipInbox(pathRef.current)) return;
      await checkInbox();
      try {
        const mqtt = (await import("mqtt")).default;
        if (stop) return;
        const session = await fetchMqttSession();
        if (stop) return;
        prefixRef.current = session.listing_prefix || "";
        const next = mqtt.connect(session.url, {
          clientId: session.client_id,
          clean: true,
          reconnectPeriod: 2500,
          protocolVersion: 4,
        }) as unknown as MqttClient;
        clientRef.current = next;
        next.on("connect", () => {
          window.__jengoMqtt = true;
          if (session.topic) next.subscribe(session.topic);
          for (const id of watched.current.keys()) subscribeListing(id);
          for (const topic of topics.current) next.subscribe(topic);
        });
        next.on("close", () => {
          window.__jengoMqtt = false;
        });
        next.on("message", (...args: unknown[]) => {
          const buf = args[1] as { toString?: () => string } | undefined;
          let ping: Ping = {};
          try {
            ping = JSON.parse(buf?.toString?.() || "") as Ping;
          } catch {
            return;
          }
          onPing(ping);
        });
      } catch {
        window.__jengoMqtt = false;
        if (!stop && signedIn()) wait = window.setTimeout(start, 2500);
      }
    };

    start();
    poll = window.setInterval(() => {
      if (window.__jengoMqtt) return;
      if (!clientRef.current) start();
      else checkInbox();
    }, 12000);
    const onFocus = () => {
      if (window.__jengoMqtt) return;
      if (!clientRef.current) start();
      else checkInbox();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      stop = true;
      if (wait) window.clearTimeout(wait);
      if (poll) window.clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.__jengoMqtt = false;
      clientRef.current?.end(true);
      clientRef.current = null;
    };
  }, [markUnread, userId]);

  return <InboxCtx.Provider value={{ unread, clear, watchListing, watchTopic }}>{children}</InboxCtx.Provider>;
}

declare global {
  interface Window {
    __jengoMqtt?: boolean;
  }
}
