"use client";

import Link from "next/link";
import { ChevronRight, Ruler } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { PLANS_ENABLED } from "@/lib/productFlags";
import { pick, type Copy } from "@/lib/plans/copy";
import "./plans.css";

/** A quiet row that points from a general screen (My posts, Favorites, Search) into Ramani. Hidden when the flag is off. */
export default function RamaniLinkCard({ href, title, hint }: { href: string; title: Copy; hint: Copy }) {
  const { lang } = useI18n();
  if (!PLANS_ENABLED) return null;
  const l = lang === "sw" ? "sw" : "en";
  return (
    <Link href={href} className="post-choice ramani-link-card">
      <span className="post-choice-icon" aria-hidden><Ruler size={20} /></span>
      <span className="post-choice-text">
        <strong>{pick(title, l)}</strong>
        <span>{pick(hint, l)}</span>
      </span>
      <ChevronRight size={18} aria-hidden />
    </Link>
  );
}
