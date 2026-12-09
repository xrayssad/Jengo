"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import ScreenHeader from "@/components/ScreenHeader";
import { RatingLine } from "@/components/plans/Stars";
import { PlanBlank } from "@/components/plans/PlanCard";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice, getAuthUser } from "@/lib/api";
import { fetchPlan, type Plan } from "@/lib/plans/api";
import { EXTRA, READINESS, STYLES, UI } from "@/lib/plans/copy";
import { readCompare, writeCompare } from "@/lib/plans/orders";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

const ROWS: { label: { sw: string; en: string }; value: (p: Plan, c: ReturnType<typeof usePlansCopy>["c"]) => string }[] = [
  { label: { sw: "Bei", en: "Price" }, value: (p, c) => (p.price_from != null ? c(UI.from, { n: formatPrice(p.price_from) }) : "") },
  { label: { sw: "Hatua", en: "Readiness" }, value: (p, c) => c(READINESS[p.readiness]?.label) },
  { label: { sw: "Mtindo", en: "Style" }, value: (p, c) => c(STYLES[p.style]) },
  { label: { sw: "Vyumba vya kulala", en: "Bedrooms" }, value: (p) => (p.bedrooms != null ? String(p.bedrooms) : "") },
  { label: { sw: "Mabafu", en: "Bathrooms" }, value: (p) => (p.bathrooms != null ? String(p.bathrooms) : "") },
  { label: { sw: "Ghorofa", en: "Floors" }, value: (p) => (p.floors ? String(p.floors) : "") },
  { label: { sw: "Eneo", en: "Area" }, value: (p) => (p.built_area_m2 ? `${p.built_area_m2} m²` : "") },
  { label: { sw: "Kiwanja cha chini", en: "Minimum plot" }, value: (p) => (p.min_plot_w && p.min_plot_d ? `${p.min_plot_w} × ${p.min_plot_d} m` : p.min_plot_area ? `${p.min_plot_area} m²` : "") },
  { label: { sw: "Gharama ya kujenga", en: "Build cost" }, value: (p) => (p.cost_low && p.cost_high ? `${formatPrice(p.cost_low)}–${formatPrice(p.cost_high)}` : "") },
  { label: { sw: "Mbunifu", en: "Designer" }, value: (p) => p.seller?.firm_name || p.seller?.name || "" },
];

const noop = () => () => {};

/** Up to three plans side by side. The list lives on this device, per signed-in person. */
export default function CompareClient() {
  const router = useRouter();
  const { c } = usePlansCopy();
  const [ids, setIds] = useState<string[]>(() => readCompare(getAuthUser()?.user_id));
  const [plans, setPlans] = useState<Record<string, Plan | null>>({});
  // The list is on this device: render it only after hydration so server and client agree.
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  useEffect(() => {
    for (const id of ids) {
      fetchPlan(id)
        .then((plan) => setPlans((prev) => ({ ...prev, [id]: plan })))
        .catch(() => setPlans((prev) => ({ ...prev, [id]: null })));
    }
  }, [ids]);

  const remove = (id: string) => {
    const next = ids.filter((x) => x !== id);
    setIds(next);
    writeCompare(getAuthUser()?.user_id, next);
  };

  const shown = ids.map((id) => plans[id]).filter((p): p is Plan => Boolean(p));
  return (
    <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
      <ScreenHeader title={c(EXTRA.compareTitle)} backLabel="Back" onBack={() => goBack(router)} />
      <div className="canvas-read px-4 pt-2 space-y-3">
        {!mounted ? null : !ids.length ? (
          <div className="plan-empty">
            <p className="plan-fine">{c(EXTRA.compareEmpty)}</p>
            <Link href="/plans" className="btn-primary inline-flex px-5 py-3 text-sm">{c(UI.tileLong)}</Link>
          </div>
        ) : (
          <div className="plan-compare no-scrollbar" role="region" aria-label={c(EXTRA.compareTitle)} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">{c(EXTRA.compare)}</span></th>
                  {shown.map((p) => (
                    <th key={p.id} scope="col">
                      <Link href={`/plans/${p.id}`} className="plan-compare-cover">
                        {p.cover_url ? <img src={p.cover_url} alt="" loading="lazy" /> : <PlanBlank plan={p} />}
                      </Link>
                      <Link href={`/plans/${p.id}`} className="plan-compare-title">{p.title}</Link>
                      <RatingLine rating={p.rating} compact />
                      <button type="button" className="plan-link-btn" onClick={() => remove(p.id)} aria-label={`${c(EXTRA.remove)}: ${p.title}`}>
                        <X size={13} aria-hidden />
                        {c(EXTRA.remove)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label.en}>
                    <th scope="row">{c(row.label)}</th>
                    {shown.map((p) => <td key={p.id}>{row.value(p, c) || "–"}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
