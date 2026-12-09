"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, ShieldX } from "lucide-react";
import ScreenHeader from "@/components/ScreenHeader";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { checkLicence, type LicenceCheck } from "@/lib/plans/api";
import { LICENSES, ORDER } from "@/lib/plans/copy";
import { shortDate } from "@/lib/plans/orders";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

/** Anyone (a builder, an inspector) can check a certificate number. No login needed. */
export default function LicenceCheckClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { c, lang } = usePlansCopy();
  const [number, setNumber] = useState(params.get("no") || "");
  const [result, setResult] = useState<LicenceCheck | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const check = useCallback(async (value: string) => {
    const clean = value.trim().toUpperCase();
    if (clean.length < 4) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await checkLicence(clean));
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setError(status === 404 ? c(ORDER.noLicence) : err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  }, [c]);

  // A link from a printed certificate (?no=…) checks straight away.
  const initial = params.get("no") || "";
  useEffect(() => {
    if (initial.trim().length < 4) return;
    let stop = false;
    checkLicence(initial.trim().toUpperCase())
      .then((res) => {
        if (!stop) setResult(res);
      })
      .catch((err) => {
        if (stop) return;
        const status = (err as { status?: number })?.status;
        setError(status === 404 ? c(ORDER.noLicence) : err instanceof Error ? err.message : "");
      });
    return () => {
      stop = true;
    };
  }, [initial, c]);

  return (
    <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
      <ScreenHeader title={c(ORDER.verifyTitle)} backLabel="Back" onBack={() => goBack(router)} />
      <div className="canvas-read px-4 pt-2 space-y-3">
        <p className="plan-fine">{c(ORDER.verifyNote)}</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            check(number);
          }}
        >
          <input className="wizard-input flex-1" value={number} placeholder="JL-XXXXXXXX" autoCapitalize="characters" spellCheck={false} aria-label={c(ORDER.licenceNo)} onChange={(e) => setNumber(e.target.value)} />
          <button type="submit" className="btn-primary px-5" disabled={busy || number.trim().length < 4}>{c(ORDER.verifyBtn)}</button>
        </form>
        {error ? <p className="wizard-error" role="alert">{error}</p> : null}
        {result ? (
          <section className={result.valid ? "seller-card licence-result is-ok" : "seller-card licence-result is-bad"} aria-live="polite">
            <p className="licence-verdict">
              {result.valid ? <BadgeCheck size={20} aria-hidden /> : <ShieldX size={20} aria-hidden />}
              {result.valid ? c(ORDER.valid) : c(ORDER.invalid)}
            </p>
            <p className="plan-fine">{result.seller_name ? `${c(ORDER.designer)}: ${result.seller_name}` : ""}
            </p>
            <dl className="plan-facts-grid is-wide">
              <div><dt>{c(ORDER.licenceNo)}</dt><dd>{result.licence_no}</dd></div>
              <div><dt>{c(ORDER.plan)}</dt><dd><Link href={`/plans/${result.plan_id}`}>{result.plan_title} ({result.plan_code})</Link></dd></div>
              <div><dt>{c(ORDER.licence)}</dt><dd>{c(LICENSES[result.license]?.label)}</dd></div>
              <div><dt>{c(ORDER.licensee)}</dt><dd>{result.licensee}</dd></div>
              {result.issued_at ? <div><dt>{c(ORDER.issued)}</dt><dd>{shortDate(result.issued_at, lang)}</dd></div> : null}
            </dl>
          </section>
        ) : null}
      </div>
    </main>
  );
}
