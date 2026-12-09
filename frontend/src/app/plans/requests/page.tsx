import { Suspense } from "react";
import RequestsClient from "./RequestsClient";

export default function RequestsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <RequestsClient />
    </Suspense>
  );
}
