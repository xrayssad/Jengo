import { Suspense } from "react";
import CompareClient from "./CompareClient";

export default function ComparePlansPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <CompareClient />
    </Suspense>
  );
}
