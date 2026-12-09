import { Suspense } from "react";
import PlanWizard from "./PlanWizard";

export default function NewPlanPage() {
  return (
    <Suspense fallback={<main className="wizard-page" />}>
      <PlanWizard />
    </Suspense>
  );
}
