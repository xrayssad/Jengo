import { Suspense } from "react";
import DesignerClient from "./DesignerClient";

export const instant = false;

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DesignerClient id={id} />;
}

export default function DesignerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <Body params={params} />
    </Suspense>
  );
}
