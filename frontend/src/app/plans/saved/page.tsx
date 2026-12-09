import { Suspense } from "react";
import SavedClient from "./SavedClient";

export default function SavedPlansPage() {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <SavedClient />
    </Suspense>
  );
}
