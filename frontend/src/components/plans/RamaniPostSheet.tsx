"use client";

import Link from "next/link";
import { ChevronRight, LayoutDashboard, Ruler, UserRound } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import { pick, POST_ENTRY, type Lang } from "@/lib/plans/copy";
import "./plans.css";

/** Two clear ways into Ramani from the "+" post flow. It links to the existing routes and does not copy them. */
export default function RamaniPostSheet({ open, lang, onClose }: { open: boolean; lang: Lang; onClose: () => void }) {
  const c = (copy: { sw: string; en: string }) => pick(copy, lang);
  return (
    <BottomSheet open={open} title={c(POST_ENTRY.sheetTitle)} onClose={onClose}>
      <div className="post-choices">
        <Link href="/plans/new" className="post-choice">
          <span className="post-choice-icon" aria-hidden><Ruler size={22} /></span>
          <span className="post-choice-text">
            <strong>{c(POST_ENTRY.plan)}</strong>
            <span>{c(POST_ENTRY.planHint)}</span>
          </span>
          <ChevronRight size={18} aria-hidden />
        </Link>
        <Link href="/designers/me" className="post-choice">
          <span className="post-choice-icon" aria-hidden><UserRound size={22} /></span>
          <span className="post-choice-text">
            <strong>{c(POST_ENTRY.profile)}</strong>
            <span>{c(POST_ENTRY.profileHint)}</span>
          </span>
          <ChevronRight size={18} aria-hidden />
        </Link>
        <Link href="/plans/mine" className="post-choice-quiet">
          <LayoutDashboard size={16} aria-hidden />
          {c(POST_ENTRY.mine)}
        </Link>
      </div>
    </BottomSheet>
  );
}
