import { Suspense } from "react";
import OrdersClient from "./OrdersClient";

export default function PlanOrdersPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <OrdersClient />
    </Suspense>
  );
}
