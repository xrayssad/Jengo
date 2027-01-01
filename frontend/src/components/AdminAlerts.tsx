"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useInboxLive } from "./MqttInbox";
import { getAuthUser, getToken } from "@/lib/api";
import { grewIn, refreshAdminInbox, stopAdminInbox, useAdminCounts, type AdminCounts, type AdminQueue } from "@/lib/adminInbox";
import { useI18n } from "@/lib/i18n";

const TEXT: Record<AdminQueue, { sw: string; en: string; href: string }> = {
  verification: { sw: "Ombi jipya la verification", en: "New verification request", href: "/admin/verification" },
  reports: { sw: "Ripoti mpya", en: "New report", href: "/admin/reports" },
  plans: { sw: "Kazi mpya ya Ramani", en: "New plans work", href: "/admin/plans" },
};

const canNotify = () => "Notification" in window && "serviceWorker" in navigator;

/** No names or details: a notification can show on a locked screen. */
async function systemNotice(body: string, href: string) {
  if (!canNotify() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration();
  await reg?.showNotification("Jengo Admin", { body, tag: `admin:${href}`, icon: "/icon-192.png", data: { href } });
}

/** Listens for admin work while Jengo is open. Renders nothing for everyone else. */
export default function AdminAlerts() {
  const path = usePathname();
  const { lang } = useI18n();
  const { watchTopic } = useInboxLive();
  const counts = useAdminCounts();
  const before = useRef<AdminCounts | null>(null);
  const [admin, setAdmin] = useState("");
  const [fresh, setFresh] = useState<AdminQueue | null>(null);

  // Signing in and out both change the page, so the account is read again on each one.
  useEffect(() => {
    const user = getAuthUser();
    setAdmin(user?.is_admin && getToken() ? user.user_id || "" : "");
  }, [path]);

  useEffect(() => {
    if (!admin) return;
    let topic = "";
    let unwatch = () => {};
    const onTopic = (next: string) => {
      if (!next || next === topic) return;
      unwatch();
      topic = next;
      unwatch = watchTopic(next);
    };
    const refresh = () => refreshAdminInbox(onTopic);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("jengo-admin", refresh);
    document.addEventListener("visibilitychange", onVisible);
    // The broker may be unreachable; this keeps the numbers right without it.
    const poll = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("jengo-admin", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(poll);
      unwatch();
      stopAdminInbox();
      before.current = null;
      setFresh(null);
    };
  }, [admin, watchTopic]);

  useEffect(() => {
    const grew = grewIn(before.current, counts);
    before.current = counts;
    if (!grew) return;
    setFresh(grew);
    if (document.visibilityState === "hidden") void systemNotice(TEXT[grew][lang === "sw" ? "sw" : "en"], TEXT[grew].href).catch(() => undefined);
  }, [counts, lang]);

  useEffect(() => {
    if (!fresh) return;
    const id = window.setTimeout(() => setFresh(null), 12_000);
    return () => window.clearTimeout(id);
  }, [fresh]);

  if (!admin || !fresh) return null;
  const text = TEXT[fresh];
  return (
    <div className="undo-toast" role="status">
      <span>{lang === "sw" ? text.sw : text.en}</span>
      <Link href={text.href} onClick={() => setFresh(null)} className="font-bold underline underline-offset-2">{lang === "sw" ? "Fungua" : "Open"}</Link>
    </div>
  );
}

export function WaitingBadge({ n }: { n: number | null | undefined }) {
  if (n === 0 || n === undefined) return null;
  return (
    <span className="inline-flex items-center justify-center rounded-full text-[11px] font-bold ml-1.5 px-1.5" style={{ minWidth: 20, height: 20, background: "var(--primary)", color: "var(--on-primary)" }} aria-label={n === null ? "Count unavailable" : `${n} waiting`}>
      {n === null ? "?" : n > 99 ? "99+" : n}
    </span>
  );
}

/** Browsers only allow the question after a tap. */
export function NotifyButton() {
  const [state, setState] = useState("");
  useEffect(() => {
    setState(canNotify() ? Notification.permission : "");
  }, []);
  if (state === "denied") return <p className="text-xs" style={{ color: "var(--muted)" }}>Notifications are blocked for Jengo in this browser&apos;s settings.</p>;
  if (state !== "default") return null;
  return (
    <button type="button" className="btn-secondary px-4 text-sm min-h-11" onClick={() => void Notification.requestPermission().then(setState)}>
      Turn on notifications
    </button>
  );
}
