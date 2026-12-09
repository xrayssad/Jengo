"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, ShieldCheck } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import ScreenHeader from "@/components/ScreenHeader";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice } from "@/lib/api";
import { fetchMyPlanOrders, fetchMyPlanSales, type PlanOrder } from "@/lib/plans/api";
import { LICENSES, ORDER, ORDER_STATUS, UI } from "@/lib/plans/copy";
import { orderTone, shortDate } from "@/lib/plans/orders";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

type Sales = Awaited<ReturnType<typeof fetchMyPlanSales>>;

export function OrderRow({ order }: { order: PlanOrder }) {
  const { c, lang } = usePlansCopy();
  return (
    <li>
      <Link href={`/plans/orders/${order.id}`} className="seller-card order-row">
        <span className="min-w-0 flex-1">
          <span className="plan-seller-name"><span>{order.snapshot.plan_title || order.snapshot.plan_code}</span></span>
          <span className="plan-fine block">
            {[order.code, order.snapshot.package_name, c(LICENSES[order.license]?.label), shortDate(order.created_at, lang)].filter(Boolean).join(" · ")}
          </span>
          <span className="order-row-foot">
            <span className={`order-status is-${orderTone(order.status)}`}>{c(ORDER_STATUS[order.status])}</span>
            <strong>{order.price ? `TSh ${formatPrice(order.price)}` : c(ORDER.orderFree)}</strong>
          </span>
          {order.role !== "buyer" && order.buyer_name ? <span className="plan-fine block">{c(ORDER.buyer)}: {order.buyer_name}</span> : null}
        </span>
        <ChevronRight size={18} aria-hidden className="order-row-chev" />
      </Link>
    </li>
  );
}

export default function OrdersClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { c } = usePlansCopy();
  const [tab, setTab] = useState<"mine" | "sales">(params.get("tab") === "sales" ? "sales" : "mine");
  const [orders, setOrders] = useState<PlanOrder[] | null>(null);
  const [sales, setSales] = useState<Sales | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const fail = (err: unknown) => setError(err instanceof Error ? err.message : "");
    if (tab === "mine") fetchMyPlanOrders().then((res) => setOrders(res.items)).catch(fail);
    else fetchMyPlanSales().then(setSales).catch(fail);
  }, [tab]);

  const choose = (next: "mine" | "sales") => {
    setError("");
    setTab(next);
    router.replace(next === "sales" ? "/plans/orders?tab=sales" : "/plans/orders", { scroll: false });
  };

  const list = tab === "mine" ? orders : sales?.items ?? null;
  return (
    <AuthGate>
      <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
        <ScreenHeader title={c(tab === "mine" ? ORDER.mine : ORDER.sales)} backLabel="Back" onBack={() => goBack(router)} />
        <div className="canvas-read px-4 pt-2 space-y-3">
          <div className="deal-switch plan-tabs" role="tablist">
            {(["mine", "sales"] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => choose(key)}>
                {c(key === "mine" ? ORDER.mine : ORDER.sales)}
              </button>
            ))}
          </div>

          {tab === "sales" && sales && sales.items.length ? (
            <div className="plan-stats">
              <div><strong>{sales.totals.open}</strong><span>{c(ORDER.open)}</span></div>
              <div><strong>{sales.totals.granted}</strong><span>{c(ORDER.sold)}</span></div>
              <div><strong>{formatPrice(sales.totals.value)}</strong><span>{c(ORDER.value)}</span></div>
              <div><strong>{sales.totals.disputed}</strong><span>{c(ORDER.disputedCount)}</span></div>
            </div>
          ) : null}

          {error ? <p className="wizard-error" role="alert">{error}</p> : null}
          {list && list.length ? (
            <ul className="plan-mine order-list">
              {list.map((order) => <OrderRow key={order.id} order={order} />)}
            </ul>
          ) : list ? (
            <div className="plan-empty">
              <p className="plan-fine">{c(tab === "mine" ? ORDER.noOrders : ORDER.noSales)}</p>
              <Link href={tab === "mine" ? "/plans" : "/plans/new"} className="btn-primary inline-flex px-5 py-3 text-sm">{c(tab === "mine" ? UI.tileLong : UI.sell)}</Link>
            </div>
          ) : null}

          <Link href="/plans/licence" className="plan-link-btn"><ShieldCheck size={14} aria-hidden /> {c(ORDER.verifyTitle)}</Link>
        </div>
      </main>
    </AuthGate>
  );
}
