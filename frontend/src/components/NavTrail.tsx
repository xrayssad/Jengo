"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HOME, isRootTab, recordPath, replaceTo } from "@/lib/navigation";

/**
 * Keeps the in-memory navigation trail (src/lib/navigation.ts) and enforces one rule:
 * pressing back on a root tab other than Home (Reels, Chat, Profile) goes to Home.
 * Sheets and the drawer push history entries without changing the path; those pops are ignored.
 */
export default function NavTrail() {
  const path = usePathname() || HOME;
  const router = useRouter();
  const last = useRef<string | null>(null);
  const popped = useRef(false);

  useEffect(() => {
    // Older builds remembered each tab's last page here; that is what sent Home back to /plans.
    try {
      sessionStorage.removeItem("jengo_tab_stack");
    } catch {
      /* private mode */
    }
    const onPop = () => {
      if (window.location.pathname !== last.current) popped.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const from = last.current;
    const wasPop = popped.current;
    popped.current = false;
    last.current = path;
    recordPath(path, wasPop ? "pop" : "nav");
    if (wasPop && from && from !== HOME && isRootTab(from) && path !== HOME) {
      replaceTo(router, HOME);
    }
  }, [path, router]);

  return null;
}
