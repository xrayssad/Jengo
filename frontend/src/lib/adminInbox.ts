"use client";

import { useSyncExternalStore } from "react";
import { apiSend } from "@/lib/api";

export type AdminQueue = "verification" | "reports" | "plans";
/** null: the server could not read that queue. */
export type AdminCounts = Record<AdminQueue, number | null>;

const QUEUES: AdminQueue[] = ["verification", "reports", "plans"];
/** The live signal comes over a public broker, so a flood of it must not become a flood of requests. */
const MIN_GAP_MS = 3000;

let counts: AdminCounts | null = null;
let lastAt = 0;
let timer: number | undefined;
let run = 0;
const listeners = new Set<() => void>();

function set(next: AdminCounts | null) {
  counts = next;
  listeners.forEach((fn) => fn());
}

export function useAdminCounts() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => counts,
    () => null,
  );
}

export function totalWaiting(value: AdminCounts | null) {
  return value ? QUEUES.reduce((sum, key) => sum + (value[key] || 0), 0) : 0;
}

/** The first queue that grew, or null. An unknown count on either side is not growth. */
export function grewIn(before: AdminCounts | null, after: AdminCounts | null): AdminQueue | null {
  if (!before || !after) return null;
  return QUEUES.find((key) => before[key] !== null && after[key] !== null && after[key]! > before[key]!) || null;
}

export function stopAdminInbox() {
  run += 1;
  window.clearTimeout(timer);
  timer = undefined;
  lastAt = 0;
  if (counts) set(null);
}

/** Fetches now, or once at the end of the quiet gap when called again too soon. */
export function refreshAdminInbox(onTopic?: (topic: string) => void) {
  if (timer !== undefined) return;
  const mine = run;
  timer = window.setTimeout(async () => {
    timer = undefined;
    lastAt = Date.now();
    try {
      const res = await apiSend<{ counts: AdminCounts; topic: string }>("/admin/inbox");
      if (mine !== run) return;
      set(res.counts);
      onTopic?.(res.topic);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (mine === run && (status === 401 || status === 403)) set(null);
      /* otherwise keep the last numbers; the next poll tries again */
    }
  }, Math.max(0, lastAt + MIN_GAP_MS - Date.now()));
}
