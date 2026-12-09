"use client";

import Link from "next/link";
import { Info } from "lucide-react";
import { LEGAL, PERMIT_STEPS, UI } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

type Key = keyof typeof LEGAL;

/** Legal notes in the order the spec lists them. Pass `only` to show a subset. */
export default function LegalNotes({ only, compact = false }: { only?: Key[]; compact?: boolean }) {
  const { c } = usePlansCopy();
  const keys: Key[] = only || ["permit", "signatures", "estimate", "copyright", "general"];
  return (
    <ul className={compact ? "plan-legal is-compact" : "plan-legal"}>
      {keys.map((key) => (
        <li key={key}>
          <Info size={14} aria-hidden />
          <span>{c(LEGAL[key])}</span>
        </li>
      ))}
    </ul>
  );
}

export function PermitSteps() {
  const { c } = usePlansCopy();
  return (
    <details className="plan-section plan-steps">
      <summary className="plan-h2">{c(UI.permitSteps)}</summary>
      <ol>
        {PERMIT_STEPS.map((step) => (
          <li key={step.title.en}>
            <strong>{c(step.title)}</strong>
            <span>{c(step.body)}</span>
          </li>
        ))}
      </ol>
      <LegalNotes only={["permit", "general"]} compact />
      <p className="plan-fine">
        <Link href="/plans/takedown">{c(UI.takedown)}</Link>
      </p>
    </details>
  );
}
