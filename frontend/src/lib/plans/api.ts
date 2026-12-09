/** Ramani API client. All calls go through the app's request helper (auth, refresh, device id). */

import { apiSend } from "../api";
import { friendlyError, pageLang } from "./errors";

/** apiSend with friendly SW/EN text for rate limits and files under review. */
async function send<T>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    return await apiSend<T>(path, options);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (err instanceof Error && status) {
      const text = friendlyError(status, err.message, pageLang());
      if (text !== err.message) {
        const out = new Error(text) as Error & { status?: number };
        out.status = status;
        throw out;
      }
    }
    throw err;
  }
}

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
  rating?: Rating | null;
  /** False when the seller posts plans without the optional designer profile. */
  has_profile?: boolean;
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
  rating?: Rating | null;
  seller_rating?: Rating | null;
};

export type Rating = { average: number; count: number; accuracy: number; quality: number; communication: number; speed: number };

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
  rating?: Rating | null;
  saved?: boolean;
};

export type MyDesigner = {
  profile: Designer | null;
  verified: boolean;
  registration_level?: "none" | "declared" | "verified";
  /** Seller identity defaults from the account (or the profile, when there is one). */
  account?: { type: string; name: string; phone: string; whatsapp: string };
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

export type ScanStatus = "pending" | "clean" | "rejected";

export type PlanAttachment = { id: string; name: string; mime: string; size: number; scan_status: ScanStatus };

export type PlanFile = { id: string; name: string; size: number; downloads: number; scan_status: ScanStatus };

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
  attachments: PlanAttachment[];
  /** Files a seller cannot open yet: they open once the buyer invites the seller or accepts the quote. */
  attachments_hidden?: number;
  designer_id: string;
  status: "open" | "closed" | "awarded" | "completed" | "expired";
  created_at: string;
  engaged_at?: string | null;
  completed_at?: string | null;
  buyer_name?: string;
  buyer_phone?: string;
  reviewed?: boolean;
  quotes?: PlanQuote[];
  my_quote?: { id: string; price: number; days: number; status: string } | null;
  matched?: number;
};

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export function fetchPlans(query: string) {
  return send<{ items: Plan[]; total: number }>(`/plans${query ? `?${query}` : ""}`);
}

export function fetchPlan(id: string) {
  return send<Plan>(`/plans/${encodeURIComponent(id)}`);
}

export function fetchPlansForPlot(w: number, d: number) {
  return send<{ items: Plan[] }>(`/plans/for-plot?plot_w=${w}&plot_d=${d}&limit=6`);
}

export function fetchMyPlans() {
  return send<{ items: Plan[] }>("/plans/mine");
}

export type PlanStat = { id: string; title: string; status: string; views: number; saves: number; inquiries: number; orders: number; sold: number; rating: Rating | null };

export function fetchDashboard() {
  return send<{
    totals: { plans: number; published: number; views: number; saves: number; inquiries: number; orders?: number; open_orders?: number; sold?: number; sold_value?: number };
    rating?: Rating | null;
    per_plan?: PlanStat[];
    response: string;
    response_minutes: number | null;
    inquiries: { id: string; plan_id: string; plan_title: string; channel: string; message: string; buyer_id?: string; buyer_name: string; buyer_phone: string; created_at: string }[];
  }>("/plans-dashboard");
}

export function createPlan(body: Record<string, unknown>) {
  return send<Plan>("/plans", json(body));
}

export function updatePlan(id: string, body: Record<string, unknown>) {
  return send<Plan>(`/plans/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}

export function publishPlan(id: string) {
  return send<{ ok: boolean }>(`/plans/${id}/publish`, { method: "POST" });
}

export function setPlanStatus(id: string, status: "paused" | "draft") {
  return send<{ ok: boolean }>(`/plans/${id}/status`, json({ status }));
}

export function deletePlan(id: string) {
  return send<{ ok: boolean }>(`/plans/${id}`, { method: "DELETE" });
}

export function uploadPlanMedia(id: string, kind: PlanMedia["kind"], file: File) {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  return send<{ items: PlanMedia[] }>(`/plans/${id}/media`, { method: "POST", body: form });
}

export function deletePlanMedia(id: string, mediaId: string) {
  return send<{ ok: boolean }>(`/plans/${id}/media/${mediaId}`, { method: "DELETE" });
}

export function recordPlanView(id: string) {
  return send<{ counted: boolean; views_count: number }>(`/plans/${id}/view`, { method: "POST" });
}

export function savePlan(id: string, on: boolean) {
  return send<{ saved: boolean; saves_count: number }>(`/plans/${id}/save`, json({ on }));
}

export function inquirePlan(id: string, channel: "call" | "whatsapp") {
  return send<{ ok: boolean; phone: string; whatsapp: string }>(`/plans/${id}/inquiries`, json({ channel }));
}

export type PlanChatMessage = { id: string; body: string; created_at: string; mine: boolean; sender_id: string; sender_name: string };

export type PlanChat = {
  plan: { id: string; code: string; title: string; cover_url: string | null; price_from: number | null; status: string };
  seller_id: string;
  peer: { id: string; name: string };
  blocked: boolean;
  blocked_by_me: boolean;
  items: PlanChatMessage[];
};

export function fetchPlanChat(id: string, peer = "") {
  return send<PlanChat>(`/plans/${id}/chat${peer ? `?peer=${encodeURIComponent(peer)}` : ""}`);
}

export function sendPlanChat(id: string, body: string, peer = "") {
  return send<PlanChatMessage>(`/plans/${id}/chat`, json({ body, peer_id: peer }));
}

/** Plan conversations shaped like /inbox items, merged into Messages when the flag is on. */
export function fetchPlanChats() {
  return send<{ items: Array<{ id: string; thread_key: string; kind: string; body: string; created_at: string; mine: boolean; title: string; href: string; plan_id: string }> }>("/plan-chats");
}

export function blockPlanPerson(userId: string, on: boolean) {
  return send<{ blocked: boolean }>("/plan-chat/blocks", json({ user_id: userId, on }));
}

export function fetchDesigners(query = "") {
  return send<{ items: Designer[] }>(`/designers${query ? `?${query}` : ""}`);
}

export function fetchDesigner(id: string) {
  return send<Designer>(`/designers/${encodeURIComponent(id)}`);
}

export function fetchMyDesigner() {
  return send<MyDesigner>("/designers/me");
}

export function saveMyDesigner(body: Record<string, unknown>) {
  return send<MyDesigner>("/designers/me", { method: "PUT", body: JSON.stringify(body) });
}

export function uploadDesignerImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return send<{ url: string }>("/designers/me/image", { method: "POST", body: form });
}

export function submitRegistration(fields: { body: string; number: string; expires_on: string; holder_name: string; body_other?: string }, file?: File | null) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value || "");
  if (file) form.append("file", file);
  return send<{ id: string; status: string }>("/designers/me/registrations", { method: "POST", body: form });
}

export function createPlanRequest(body: Record<string, unknown>) {
  return send<PlanRequest>("/plan-requests", json(body));
}

export function fetchMyPlanRequests() {
  return send<{ items: PlanRequest[] }>("/plan-requests/mine");
}

export function fetchPlanRequestInbox() {
  return send<{ items: PlanRequest[] }>("/plan-requests/inbox");
}

export function sendPlanQuote(requestId: string, body: { price: number; days: number; message: string }) {
  return send<{ id: string }>(`/plan-requests/${requestId}/quotes`, json(body));
}

export function acceptPlanQuote(requestId: string, quoteId: string) {
  return send<PlanRequest>(`/plan-requests/${requestId}/quotes/${quoteId}/accept`, { method: "POST" });
}

export function uploadRequestAttachment(requestId: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return send<PlanAttachment>(`/plan-requests/${requestId}/attachments`, { method: "POST", body: form });
}

export function removeRequestAttachment(requestId: string, attachmentId: string) {
  return send<{ ok: boolean }>(`/plan-requests/${requestId}/attachments/${attachmentId}`, { method: "DELETE" });
}

/** A short-lived link for one person. Open it at once; it is not stored. */
export function requestAttachmentLink(requestId: string, attachmentId: string) {
  return send<{ url: string; expires_in: number }>(`/plan-requests/${requestId}/attachments/${attachmentId}/link`, { method: "POST" });
}

export function fetchPlanFiles(planId: string) {
  return send<{ items: PlanFile[] }>(`/plans/${planId}/files`);
}

export function uploadPlanFile(planId: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return send<PlanFile>(`/plans/${planId}/files`, { method: "POST", body: form });
}

export function planFileLink(planId: string, fileId: string) {
  return send<{ url: string; expires_in: number; remaining: number }>(`/plans/${planId}/files/${fileId}/link`, { method: "POST" });
}

export type AdminScanItem = { kind: "file" | "attachment" | "registration"; id: string; name: string; scan_status: ScanStatus; note: string; created_at: string };

export function fetchAdminScans() {
  return send<{ mode: string; scanner: string; items: AdminScanItem[] }>("/admin/plans/scans");
}

export function decideScan(kind: AdminScanItem["kind"], id: string, action: "rescan" | "clean" | "rejected", note = "") {
  return send<{ scan_status: ScanStatus }>(`/admin/plans/scans/${kind}/${id}`, json({ action, note }));
}

export function closePlanRequest(requestId: string) {
  return send<{ ok: boolean }>(`/plan-requests/${requestId}/close`, { method: "POST" });
}

export function reportPlanTarget(body: { target_type: "plan" | "designer" | "user"; target_id: string; reason: string; note?: string }) {
  return send<{ ok: boolean }>("/plan-reports", json(body));
}

export function sendTakedown(body: Record<string, unknown>) {
  return send<{ ok: boolean }>("/plan-takedown", json(body));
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
  return send<{ items: AdminRegistration[] }>(`/admin/plans/registrations?status=${status}`);
}

export function fetchAdminRegistration(id: string) {
  return send<{ registration: AdminRegistration; document_url: string | null; document_scan?: ScanStatus; expires_in: number }>(`/admin/plans/registrations/${id}`);
}

export function decideRegistration(id: string, action: "approve" | "reject", note: string) {
  return send<{ ok: boolean; status: string }>(`/admin/plans/registrations/${id}/decision`, json({ action, note }));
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
  return send<{ items: AdminPlanReport[] }>(`/admin/plans/reports?status=${status}`);
}

export function resolvePlanReport(id: string, action: "dismiss" | "pause_plan" | "remove_plan", note: string) {
  return send<{ ok: boolean }>(`/admin/plans/reports/${id}/resolve`, json({ action, note }));
}


// ---------------------------------------------------------------- orders (paid outside Jengo)

export type OrderStatus = "requested" | "awaiting_payment" | "granted" | "completed" | "declined" | "cancelled" | "expired" | "disputed" | "refunded" | "revoked";
export type OrderAction = "accept" | "decline" | "cancel" | "mark_paid" | "release" | "confirm" | "dispute" | "refund" | "revoke" | "resolve" | "review";

export type PlanOrder = {
  id: string;
  code: string;
  status: OrderStatus;
  plan_id: string;
  snapshot: {
    plan_title: string;
    plan_code: string;
    readiness: string;
    cover_url: string;
    package_name: string;
    formats: string[];
    modifications: boolean;
    revisions: number;
    delivery_days: number;
    list_price: number;
    seller_name: string;
    terms_version: string;
  };
  license: PlanPackage["license"];
  price: number;
  currency: string;
  buyer_id: string;
  seller_id: string;
  buyer_name: string;
  buyer_note: string;
  seller_note: string;
  buyer_paid_at: string | null;
  buyer_paid_note: string;
  granted_at: string | null;
  completed_at: string | null;
  close_note: string;
  dispute_reason: string | null;
  dispute_note: string;
  dispute_by: string | null;
  disputed_at: string | null;
  resolution: string | null;
  resolution_note: string;
  refunded_at: string | null;
  licence_no: string | null;
  licence_valid: boolean;
  access: boolean;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  role: "buyer" | "seller" | "admin";
  actions: OrderAction[];
  reviewed: boolean;
};

export type OrderFile = { id: string; name: string; size: number };

export function fetchPaymentsStatus() {
  return send<{ enabled: boolean; provider: string }>("/plan-payments/status");
}

export function createPlanOrder(planId: string, body: { package_id: string; note: string; accept_terms: boolean }) {
  return send<PlanOrder>(`/plans/${planId}/orders`, json(body));
}

export function fetchMyPlanOrders() {
  return send<{ items: PlanOrder[] }>("/plan-orders/mine");
}

export function fetchMyPlanSales() {
  return send<{ items: PlanOrder[]; totals: { open: number; granted: number; value: number; disputed: number } }>("/plan-orders/sales");
}

export function fetchPlanOrder(id: string) {
  return send<PlanOrder>(`/plan-orders/${encodeURIComponent(id)}`);
}

export function orderAction(id: string, action: Exclude<OrderAction, "review">, body: Record<string, unknown> = {}) {
  return send<PlanOrder>(`/plan-orders/${id}/${action}`, json(body));
}

export function fetchOrderFiles(id: string) {
  return send<{ items: OrderFile[]; per_day: number }>(`/plan-orders/${id}/files`);
}

export function orderFileLink(id: string, fileId: string) {
  return send<{ url: string; expires_in: number }>(`/plan-orders/${id}/files/${fileId}/link`, { method: "POST" });
}

export function licenceLink(id: string) {
  return send<{ url: string; expires_in: number }>(`/plan-orders/${id}/licence`, { method: "POST" });
}

export type LicenceCheck = { licence_no: string; valid: boolean; license: PlanPackage["license"]; plan_id: string; plan_code: string; plan_title: string; seller_name: string; licensee: string; issued_at: string | null };

export function checkLicence(no: string) {
  return send<LicenceCheck>(`/plan-licences/${encodeURIComponent(no.trim().toUpperCase())}`);
}

export function fetchAdminOrders(status = "disputed") {
  return send<{ items: PlanOrder[] }>(`/admin/plans/orders?status=${status}`);
}

// ---------------------------------------------------------------- reviews

export type ReviewScores = { accuracy: number; quality: number; communication: number; speed: number };

export type PlanReview = ReviewScores & {
  id: string;
  plan_id: string | null;
  designer_id: string;
  source: "order" | "request";
  average: number;
  body: string;
  reply: string | null;
  replied_at: string | null;
  reviewer: string;
  created_at: string;
  verified: boolean;
  status?: "visible" | "hidden";
  hidden_note?: string | null;
  reports?: { id: string; reason: string; note: string }[];
};

export function fetchPlanReviews(planId: string) {
  return send<{ items: PlanReview[]; summary: Rating | null }>(`/plans/${planId}/reviews`);
}

export function fetchDesignerReviews(designerId: string) {
  return send<{ items: PlanReview[]; summary: Rating | null }>(`/designers/${designerId}/reviews`);
}

export function reviewOrder(orderId: string, body: ReviewScores & { body: string }) {
  return send<PlanReview>(`/plan-orders/${orderId}/review`, json(body));
}

export function reviewRequest(requestId: string, body: ReviewScores & { body: string }) {
  return send<PlanReview>(`/plan-requests/${requestId}/review`, json(body));
}

export function replyReview(id: string, body: string) {
  return send<PlanReview>(`/plan-reviews/${id}/reply`, json({ body }));
}

export function reportReview(id: string, reason: string, note = "") {
  return send<{ ok: boolean }>(`/plan-reviews/${id}/report`, json({ reason, note }));
}

export function fetchAdminReviews(status = "reported") {
  return send<{ items: PlanReview[] }>(`/admin/plans/reviews?status=${status}`);
}

export function setReviewVisibility(id: string, status: "visible" | "hidden", note: string) {
  return send<PlanReview>(`/admin/plans/reviews/${id}/visibility`, json({ status, note }));
}

// ---------------------------------------------------------------- requests, saves

export function declinePlanQuote(requestId: string, quoteId: string) {
  return send<PlanRequest>(`/plan-requests/${requestId}/quotes/${quoteId}/decline`, { method: "POST" });
}

export function completePlanRequest(requestId: string) {
  return send<PlanRequest>(`/plan-requests/${requestId}/complete`, { method: "POST" });
}

export function fetchEngagedRequests() {
  return send<{ items: PlanRequest[] }>("/plan-requests/engaged");
}

export function saveDesigner(id: string, on: boolean) {
  return send<{ saved: boolean }>(`/designers/${id}/save`, json({ on }));
}

export function fetchSavedDesigners() {
  return send<{ items: SellerCard[] }>("/designers-saved");
}

export function fetchSavedPlans() {
  return send<{ items: Plan[] }>("/plans-saved");
}
