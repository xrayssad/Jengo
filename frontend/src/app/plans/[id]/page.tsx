import { Suspense } from "react";
import type { Metadata } from "next";
import { planMetadata } from "@/lib/plans/meta";
import PlanDetailClient from "./PlanDetailClient";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return planMetadata(id);
}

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
