/** Ramani API client. All calls go through the app's request helper (auth, refresh, device id). */

import { apiSend } from "../api";

export type PlanPackage = {
  id?: string;
  name: string;
  price: number;
  license: "single_build" | "unlimited_build" | "study_set";
  formats: string[];
  modifications: boolean;
  revisions: number;
  delivery_days: number;
};

export type SellerCard = {
  id: string;
  name: string;
  firm_name: string;
  seller_type: string;
  logo_url: string;
  regions: string[];
  verified: boolean;
  blue_tick: boolean;
  response: "" | "within_hour" | "within_day";
};

export type PlanMedia = { id: string; kind: "cover" | "gallery" | "preview" | "built"; url: string; page: number };

export type Plan = {
  id: string;
  code: string;
  status: "draft" | "published" | "paused" | "removed";
  title: string;
  description: string;
  style: string;
  readiness: "concept" | "developed_design" | "permit_set_signed" | "construction_set";
  floors: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  toilets: number | null;
  built_area_m2: number | null;
  footprint_w: number | null;
  footprint_d: number | null;
  min_plot_w: number | null;
  min_plot_d: number | null;
  min_plot_area: number | null;
  ceiling_height: number | null;
  cost_low: number | null;
  cost_high: number | null;
  price_from: number | null;
  cover_url: string | null;
  views_count: number;
  saves_count: number;
  inquiries_count: number;
  created_at?: string;
  published_at?: string | null;
  attributes: {
    staff_quarters?: boolean;
    roof_type?: string;
    foundation_type?: string;
    structure_type?: string;
    features?: string[];
    finish_level?: string;
    cost_basis?: string;
    cost_assumptions?: string;
    included?: Record<string, boolean>;
    formats?: string[];
    sheet_size?: string;
    scale?: string;
    metric?: boolean;
    signers?: Record<string, string>;
    declarations?: Record<string, unknown>;
    services?: Record<string, { offered?: boolean; quote?: boolean; price_from?: number }>;
  };
  packages: PlanPackage[];
  seller_id: string;
  seller: SellerCard | null;
  seller_verified: boolean;
  concept_label: boolean;
  media?: PlanMedia[];
  saved?: boolean;
  is_owner?: boolean;
  fit?: "fits" | "tight";
};

export type Registration = { body: string; body_other: string; number: string; expires_on: string; status: "none" | "pending" | "verified" | "rejected" | "expired" };

export type PortfolioItem = { url: string; caption: string; region: string; year: number | null; built: boolean };

export type Designer = SellerCard & {
  bio: string;
  services: string[];
  languages: string[];
  price_from: number | null;
  turnaround_days: number | null;
  portfolio: PortfolioItem[];
  phone: string;
  whatsapp: string;
  registration: Registration | null;
  plans?: Plan[];
};

export type MyDesigner = {
  profile: Designer | null;
  verified: boolean;
  registrations: (Registration & { id: string; reviewer_note: string; submitted_at: string })[];
};

export type PlanQuote = {
  id: string;
  price: number;
  days: number;
  message: string;
  status: "sent" | "accepted" | "declined" | "withdrawn";
  created_at: string;
  designer: SellerCard;
  phone?: string;
  whatsapp?: string;
};

export type PlanRequest = {
  id: string;
  region: string;
  plot_w: number | null;
  plot_d: number | null;
  plot_area: number | null;
  bedrooms: number;
  floors: number;
  budget_low: number | null;
  budget_high: number | null;
  style_notes: string;
  timeline: string;
  sketch_url: string;
  designer_id: string;
  status: "open" | "closed" | "awarded";
  created_at: string;
  quotes?: PlanQuote[];
  my_quote?: { id: string; price: number; days: number; status: string } | null;
  matched?: number;
};

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export function fetchPlans(query: string) {
  return apiSend<{ items: Plan[]; total: number }>(`/plans${query ? `?${query}` : ""}`);
}

export function fetchPlan(id: string) {
  return apiSend<Plan>(`/plans/${encodeURIComponent(id)}`);
}

export function fetchPlansForPlot(w: number, d: number) {
  return apiSend<{ items: Plan[] }>(`/plans/for-plot?plot_w=${w}&plot_d=${d}&limit=6`);
}

export function fetchMyPlans() {
  return apiSend<{ items: Plan[] }>("/plans/mine");
}

export function fetchDashboard() {
  return apiSend<{
    totals: { plans: number; published: number; views: number; saves: number; inquiries: number };
    response: string;
    response_minutes: number | null;
    inquiries: { id: string; plan_id: string; plan_title: string; channel: string; message: string; buyer_name: string; buyer_phone: string; created_at: string }[];
  }>("/plans-dashboard");
}

export function createPlan(body: Record<string, unknown>) {
  return apiSend<Plan>("/plans", json(body));
}

export function updatePlan(id: string, body: Record<string, unknown>) {
  return apiSend<Plan>(`/plans/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}

export function publishPlan(id: string) {
  return apiSend<{ ok: boolean }>(`/plans/${id}/publish`, { method: "POST" });
}

export function setPlanStatus(id: string, status: "paused" | "draft") {
  return apiSend<{ ok: boolean }>(`/plans/${id}/status`, json({ status }));
}

export function deletePlan(id: string) {
  return apiSend<{ ok: boolean }>(`/plans/${id}`, { method: "DELETE" });
}

export function uploadPlanMedia(id: string, kind: PlanMedia["kind"], file: File) {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  return apiSend<{ items: PlanMedia[] }>(`/plans/${id}/media`, { method: "POST", body: form });
}

export function deletePlanMedia(id: string, mediaId: string) {
  return apiSend<{ ok: boolean }>(`/plans/${id}/media/${mediaId}`, { method: "DELETE" });
}

export function recordPlanView(id: string) {
  return apiSend<{ counted: boolean; views_count: number }>(`/plans/${id}/view`, { method: "POST" });
}

export function savePlan(id: string, on: boolean) {
  return apiSend<{ saved: boolean; saves_count: number }>(`/plans/${id}/save`, json({ on }));
}

export function inquirePlan(id: string, channel: "call" | "whatsapp" | "message", message = "") {
  return apiSend<{ ok: boolean; phone: string; whatsapp: string }>(`/plans/${id}/inquiries`, json({ channel, message }));
}

export function fetchDesigners(query = "") {
  return apiSend<{ items: Designer[] }>(`/designers${query ? `?${query}` : ""}`);
}

export function fetchDesigner(id: string) {
  return apiSend<Designer>(`/designers/${encodeURIComponent(id)}`);
}

export function fetchMyDesigner() {
  return apiSend<MyDesigner>("/designers/me");
}

export function saveMyDesigner(body: Record<string, unknown>) {
  return apiSend<MyDesigner>("/designers/me", { method: "PUT", body: JSON.stringify(body) });
}

export function uploadDesignerImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiSend<{ url: string }>("/designers/me/image", { method: "POST", body: form });
}

export function submitRegistration(fields: { body: string; number: string; expires_on: string; holder_name: string; body_other?: string }, file: File) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value || "");
  form.append("file", file);
  return apiSend<{ id: string; status: string }>("/designers/me/registrations", { method: "POST", body: form });
}

export function createPlanRequest(body: Record<string, unknown>) {
  return apiSend<PlanRequest>("/plan-requests", json(body));
}

export function fetchMyPlanRequests() {
  return apiSend<{ items: PlanRequest[] }>("/plan-requests/mine");
}

export function fetchPlanRequestInbox() {
  return apiSend<{ items: PlanRequest[] }>("/plan-requests/inbox");
}

export function sendPlanQuote(requestId: string, body: { price: number; days: number; message: string }) {
  return apiSend<{ id: string }>(`/plan-requests/${requestId}/quotes`, json(body));
}

export function acceptPlanQuote(requestId: string, quoteId: string) {
  return apiSend<PlanRequest>(`/plan-requests/${requestId}/quotes/${quoteId}/accept`, { method: "POST" });
}

export function closePlanRequest(requestId: string) {
  return apiSend<{ ok: boolean }>(`/plan-requests/${requestId}/close`, { method: "POST" });
}

export function reportPlanTarget(body: { target_type: "plan" | "designer"; target_id: string; reason: string; note?: string }) {
  return apiSend<{ ok: boolean }>("/plan-reports", json(body));
}

export function sendTakedown(body: Record<string, unknown>) {
  return apiSend<{ ok: boolean }>("/plan-takedown", json(body));
}

export type AdminRegistration = {
  id: string;
  user_id: string;
  designer_name: string;
  seller_type: string;
  body: string;
  body_other: string;
  number: string;
  holder_name: string;
  expires_on: string;
  status: string;
  submitted_at: string;
};

export function fetchAdminRegistrations(status = "pending") {
  return apiSend<{ items: AdminRegistration[] }>(`/admin/plans/registrations?status=${status}`);
}

export function fetchAdminRegistration(id: string) {
  return apiSend<{ registration: AdminRegistration; document_url: string | null; expires_in: number }>(`/admin/plans/registrations/${id}`);
}

export function decideRegistration(id: string, action: "approve" | "reject", note: string) {
  return apiSend<{ ok: boolean; status: string }>(`/admin/plans/registrations/${id}/decision`, json({ action, note }));
}

export type AdminPlanReport = {
  id: string;
  target_type: string;
  target_id: string;
  target_title: string;
  reason: string;
  note: string;
  status: string;
  source: string;
  created_at: string;
  claimant_name?: string;
  claimant_contact?: string;
};

export function fetchAdminPlanReports(status = "open") {
  return apiSend<{ items: AdminPlanReport[] }>(`/admin/plans/reports?status=${status}`);
}

export function resolvePlanReport(id: string, action: "dismiss" | "pause_plan" | "remove_plan", note: string) {
  return apiSend<{ ok: boolean }>(`/admin/plans/reports/${id}/resolve`, json({ action, note }));
}
