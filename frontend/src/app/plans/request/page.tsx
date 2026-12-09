import { Suspense } from "react";
import RequestForm from "./RequestForm";

export default function RequestPage() {
  return (
    <Suspense fallback={<main className="wizard-page" />}>
      <RequestForm />
    </Suspense>
  );
}
