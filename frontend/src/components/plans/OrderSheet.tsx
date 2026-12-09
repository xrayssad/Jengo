"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import BottomSheet from "@/components/BottomSheet";
import { formatPrice } from "@/lib/api";
import { createPlanOrder, type Plan, type PlanOrder } from "@/lib/plans/api";
import { FORMATS, LICENCE_TERMS, LICENSES, OFF_APP, ORDER, PAYMENTS_SOON, SAFETY_TIPS } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

/** Pick a package and send an order. Payment is agreed with the designer outside Jengo.
 * Remount with `key` each time it opens so the form starts clean. */
export default function OrderSheet({ plan, open, onClose, onOrdered }: { plan: Plan; open: boolean; onClose: () => void; onOrdered: (order: PlanOrder) => void }) {
  const { c } = usePlansCopy();
  const packages = plan.packages.filter((p) => p.id);
  const [packageId, setPackageId] = useState(() => (packages.length === 1 ? packages[0].id || "" : ""));
  const [note, setNote] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<PlanOrder | null>(null);
  const chosen = packages.find((p) => p.id === packageId);
  const free = chosen?.price === 0;

  const send = async () => {
    if (!chosen) return;
    setBusy(true);
    setError("");
    try {
      const order = await createPlanOrder(plan.id, { package_id: packageId, note: note.trim(), accept_terms: true });
      setDone(order);
      onOrdered(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} title={c(ORDER.order)} onClose={onClose} expandable>
      {done ? (
        <div className="plan-form checkout-state">
          <span className="checkout-icon is-ok"><CheckCircle2 size={28} aria-hidden /></span>
          <p className="checkout-state-title">{c(ORDER.sentTitle)}</p>
          <p className="sheet-copy">{done.status === "granted" ? c(ORDER.grantedBuyer) : c(ORDER.sentNote)}</p>
          <Link href={`/plans/orders/${done.id}`} className="btn-primary w-full order-cta">{c(ORDER.view)}</Link>
        </div>
      ) : (
        <div className="plan-form">
          <p className="wizard-label">{c(ORDER.pickPackage)}</p>
          <div className="order-packages" role="radiogroup" aria-label={c(ORDER.pickPackage)}>
            {packages.map((pkg) => (
              <button key={pkg.id} type="button" role="radio" aria-checked={packageId === pkg.id} className={packageId === pkg.id ? "order-package is-on" : "order-package"} onClick={() => setPackageId(pkg.id || "")}>
                <span className="plan-package-head">
                  <strong>{pkg.name}</strong>
                  <span>{pkg.price ? `TSh ${formatPrice(pkg.price)}` : c(ORDER.orderFree)}</span>
                </span>
                <span className="plan-fine">{[c(LICENSES[pkg.license]?.label), pkg.formats.map((f) => c(FORMATS[f])).join(", ")].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
          </div>

          {!free ? (
            <div className="order-offapp" role="note">
              <p className="order-offapp-head"><ShieldAlert size={16} aria-hidden /> {c(OFF_APP)}</p>
              <ul>
                {SAFETY_TIPS.slice(0, 3).map((tip) => <li key={tip.en}>{c(tip)}</li>)}
              </ul>
              <button type="button" className="btn-secondary w-full order-cta" disabled aria-disabled>{c(PAYMENTS_SOON)}</button>
            </div>
          ) : null}

          <label className="wizard-label" htmlFor="order-note">{c(ORDER.noteLabel)}</label>
          <textarea id="order-note" className="wizard-input" rows={2} maxLength={600} value={note} placeholder={c(ORDER.notePlaceholder)} onChange={(e) => setNote(e.target.value)} />

          <details className="checkout-terms">
            <summary>{c(LICENSES[chosen?.license || "single_build"]?.label)}</summary>
            <ul>
              {chosen ? <li>{c(LICENSES[chosen.license]?.note)}</li> : null}
              {LICENCE_TERMS.map((t) => <li key={t.en}>{c(t)}</li>)}
            </ul>
          </details>
          <label className="plan-declare">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{c(ORDER.accept)}</span>
          </label>
          {error ? <p className="wizard-error" role="alert">{error}</p> : null}
          <button type="button" className="btn-primary w-full order-cta" disabled={!chosen || !agreed || busy} onClick={send}>
            {free ? c(ORDER.orderFree) : c(ORDER.send)}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
