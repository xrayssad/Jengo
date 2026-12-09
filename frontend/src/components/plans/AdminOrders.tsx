"use client";

import { useEffect, useState } from "react";
import { fetchAdminOrders, type PlanOrder } from "@/lib/plans/api";
import { OrderRow } from "@/app/plans/orders/OrdersClient";
import { ORDER_STATUS } from "@/lib/plans/copy";
import { usePlansCopy } from "./usePlansCopy";

const FILTERS = ["disputed", "requested", "awaiting_payment", "granted", "completed", "refunded", "revoked", "all"] as const;
const ALL = { sw: "Zote", en: "All" };
const EMPTY = { sw: "Hakuna oda hapa.", en: "No orders here." };

/** Orders for admins: disputes first. Each row opens the order, where admins resolve or revoke. */
export default function AdminOrders() {
  const { c } = usePlansCopy();
  const [status, setStatus] = useState<(typeof FILTERS)[number]>("disputed");
  const [items, setItems] = useState<PlanOrder[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchAdminOrders(status)
      .then((res) => {
        setItems(res.items);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : ""));
  }, [status]);

  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {FILTERS.map((key) => (
          <button key={key} type="button" className={status === key ? "filter-chip is-on" : "filter-chip"} onClick={() => { setItems(null); setStatus(key); }}>
            {key === "all" ? c(ALL) : c(ORDER_STATUS[key])}
          </button>
        ))}
      </div>
      {error ? <p className="wizard-error">{error}</p> : null}
      {items && items.length ? (
        <ul className="plan-mine order-list">{items.map((o) => <OrderRow key={o.id} order={o} />)}</ul>
      ) : items ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>{c(EMPTY)}</p>
      ) : null}
    </div>
  );
}
