import { Suspense } from "react";
import type { Metadata } from "next";
import { designerMetadata } from "@/lib/plans/meta";
import DesignerClient from "./DesignerClient";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return designerMetadata(id);
}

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
