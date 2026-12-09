"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import ScreenHeader from "@/components/ScreenHeader";
import DesignerRow from "@/components/plans/DesignerRow";
import PlanCard from "@/components/plans/PlanCard";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { fetchSavedDesigners, fetchSavedPlans, type Designer, type Plan, type SellerCard } from "@/lib/plans/api";
import { EXTRA, UI } from "@/lib/plans/copy";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

export default function SavedClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { c } = usePlansCopy();
  const [tab, setTab] = useState<"plans" | "designers">(params.get("tab") === "designers" ? "designers" : "plans");
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [designers, setDesigners] = useState<SellerCard[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const fail = (err: unknown) => setError(err instanceof Error ? err.message : "");
    if (tab === "plans") fetchSavedPlans().then((res) => setPlans(res.items)).catch(fail);
    else fetchSavedDesigners().then((res) => setDesigners(res.items)).catch(fail);
  }, [tab]);

  const choose = (next: "plans" | "designers") => {
    setError("");
    setTab(next);
    router.replace(next === "designers" ? "/plans/saved?tab=designers" : "/plans/saved", { scroll: false });
  };

  return (
    <AuthGate>
      <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
        <ScreenHeader title={c(EXTRA.saved)} backLabel="Back" onBack={() => goBack(router)} />
        <div className="canvas-read px-4 pt-2 space-y-3">
          <div className="deal-switch plan-tabs" role="tablist">
            {(["plans", "designers"] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => choose(key)}>
                {c(key === "plans" ? EXTRA.savedPlans : EXTRA.savedDesigners)}
              </button>
            ))}
          </div>
          {error ? <p className="wizard-error" role="alert">{error}</p> : null}
          {tab === "plans" ? (
            plans && plans.length ? (
              <div className="listing-grid plan-grid">
                {plans.map((plan, index) => <PlanCard key={plan.id} plan={plan} index={index} />)}
              </div>
            ) : plans ? (
              <div className="plan-empty">
                <p className="plan-fine">{c(EXTRA.savedNone)}</p>
                <Link href="/plans" className="btn-primary inline-flex px-5 py-3 text-sm">{c(UI.tileLong)}</Link>
              </div>
            ) : null
          ) : designers && designers.length ? (
            <div className="space-y-2">
              {designers.map((d) => <DesignerRow key={d.id} designer={{ ...d, price_from: null } as unknown as Designer} />)}
            </div>
          ) : designers ? (
            <div className="plan-empty">
              <p className="plan-fine">{c(EXTRA.savedNoneDesigners)}</p>
              <Link href="/designers" className="btn-primary inline-flex px-5 py-3 text-sm">{c(UI.designers)}</Link>
            </div>
          ) : null}
        </div>
      </main>
    </AuthGate>
  );
}
