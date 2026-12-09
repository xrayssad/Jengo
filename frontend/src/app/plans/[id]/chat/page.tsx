import { Suspense } from "react";
import PlanChatClient from "./PlanChatClient";

export const instant = false;

async function Body({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ peer?: string }> }) {
  const { id } = await params;
  const q = await searchParams;
  return <PlanChatClient id={id} peer={q.peer || ""} />;
}

export default function PlanChatPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ peer?: string }> }) {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--paper)" }} />}>
      <Body params={params} searchParams={searchParams} />
    </Suspense>
  );
}
