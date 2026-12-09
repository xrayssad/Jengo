import { Suspense } from "react";
import LicenceCheckClient from "./LicenceCheckClient";

export default function PlanLicencePage() {
  return (
    <Suspense fallback={<main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }} />}>
      <LicenceCheckClient />
    </Suspense>
  );
}
