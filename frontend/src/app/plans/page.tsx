import { Suspense } from "react";
import PlansClient from "./PlansClient";

export default function PlansPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <PlansClient />
    </Suspense>
  );
}
