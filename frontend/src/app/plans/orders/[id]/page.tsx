import { Suspense } from "react";
import OrderClient from "./OrderClient";

export const instant = false;

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderClient id={id} />;
}

export default function PlanOrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <Body params={params} />
    </Suspense>
  );
}
