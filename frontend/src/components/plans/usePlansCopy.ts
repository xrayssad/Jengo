"use client";

import { useCallback } from "react";
import { useI18n } from "@/lib/i18n";
import { fill, pick, type Copy } from "@/lib/plans/copy";

/** `c(copy, vars)` picks the Swahili or English text for the current language. */
export function usePlansCopy() {
  const { lang } = useI18n();
  const c = useCallback((copy: Copy | undefined, vars?: Record<string, string | number>) => {
    const text = pick(copy, lang);
    return vars ? fill(text, vars) : text;
  }, [lang]);
  return { c, lang };
}
