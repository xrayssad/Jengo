import { Suspense } from "react";
import PlanDetailClient from "./PlanDetailClient";

export const instant = false;

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlanDetailClient id={id} />;
}

export default function PlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <Body params={params} />
    </Suspense>
  );
}
