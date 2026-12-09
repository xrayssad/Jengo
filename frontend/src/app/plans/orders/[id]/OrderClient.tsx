"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, Download, FileText, Lock, MessageSquareText, ShieldAlert } from "lucide-react";
import AuthGate from "@/components/AuthGate";
import BottomSheet from "@/components/BottomSheet";
import ScreenHeader from "@/components/ScreenHeader";
import { DetailSkeleton } from "@/components/Skeletons";
import ReviewSheet from "@/components/plans/ReviewSheet";
import { usePlansCopy } from "@/components/plans/usePlansCopy";
import { formatPrice } from "@/lib/api";
import { fetchOrderFiles, fetchPlanOrder, licenceLink, orderAction, orderFileLink, type OrderAction, type OrderFile, type PlanOrder } from "@/lib/plans/api";
import { DISPUTE_REASONS, LICENSES, OFF_APP, ORDER, ORDER_STATUS, PAYMENTS_SOON, READINESS, RESOLUTIONS, SAFETY_TIPS } from "@/lib/plans/copy";
import { closeSheet } from "@/lib/plans/afterSheet";
import { fileSize, orderTone, parsePrice, shortDate } from "@/lib/plans/orders";
import "@/components/plans/plans.css";
import { goBack } from "@/lib/navigation";

type SheetAction = Exclude<OrderAction, "review">;

const TITLES: Record<SheetAction, keyof typeof ORDER> = {
  accept: "acceptOrder",
  decline: "declineOrder",
  cancel: "cancel",
  mark_paid: "markPaid",
  release: "release",
  confirm: "confirm",
  dispute: "dispute",
  refund: "refund",
  revoke: "revoke",
  resolve: "resolve",
};

/** Order of buttons; the first one the role may do is the main button. */
const PRIMARY: SheetAction[] = ["accept", "release", "mark_paid", "confirm", "resolve"];
const SECONDARY: SheetAction[] = ["decline", "cancel", "refund", "revoke", "dispute"];

function Order({ id }: { id: string }) {
  const router = useRouter();
  const { c, lang } = usePlansCopy();
  const [order, setOrder] = useState<PlanOrder | null>(null);
  const [gone, setGone] = useState(false);
  const [files, setFiles] = useState<{ items: OrderFile[]; per_day: number } | null>(null);
  const [fileError, setFileError] = useState("");
  const [busyFile, setBusyFile] = useState("");
  const [sheet, setSheet] = useState<SheetAction | null>(null);
  const [note, setNote] = useState("");
  const [price, setPrice] = useState("");
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);

  const load = useCallback(() => {
    fetchPlanOrder(id).then(setOrder).catch(() => setGone(true));
  }, [id]);
  useEffect(load, [load]);

  useEffect(() => {
    if (!order || order.role !== "buyer" || !order.access) return;
    fetchOrderFiles(order.id).then(setFiles).catch((err) => setFileError(err instanceof Error ? err.message : ""));
  }, [order]);

  if (gone) {
    return (
      <main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }}>
        <ScreenHeader title={c(ORDER.orderNo)} backLabel="Back" onBack={() => goBack(router)} />
        <p className="text-center py-16 px-5 plan-fine">{c(ORDER.notFound)}</p>
      </main>
    );
  }
  if (!order) {
    return (
      <main className="min-h-screen" style={{ backgroundColor: "var(--bg)" }}>
        <DetailSkeleton />
      </main>
    );
  }

  const open = (action: SheetAction) => {
    setNote("");
    setPrice("");
    setChoice("");
    setError("");
    setSheet(action);
  };

  const parsed = parsePrice(price);
  const needsChoice = sheet === "dispute" || sheet === "resolve";
  const needsNote = sheet === "dispute" ? 10 : sheet === "revoke" || sheet === "resolve" ? 3 : 0;
  const ready = !busy && (!needsChoice || Boolean(choice)) && note.trim().length >= needsNote && parsed !== null;

  const submit = async () => {
    if (!sheet) return;
    setBusy(true);
    setError("");
    const body: Record<string, unknown> = { note: note.trim() };
    if (sheet === "accept" && typeof parsed === "number") body.price = parsed;
    if (sheet === "dispute") body.reason = choice;
    if (sheet === "resolve") body.outcome = choice;
    try {
      const next = await orderAction(order.id, sheet, body);
      setOrder(next);
      closeSheet(() => setSheet(null));
    } catch (err) {
      setError(err instanceof Error ? err.message : "");
    } finally {
      setBusy(false);
    }
  };

  const download = async (file: OrderFile) => {
    setBusyFile(file.id);
    setFileError("");
    try {
      window.location.assign((await orderFileLink(order.id, file.id)).url);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "");
    } finally {
      setBusyFile("");
    }
  };

  const certificate = async () => {
    setFileError("");
    try {
      window.location.assign((await licenceLink(order.id)).url);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "");
    }
  };

  const snap = order.snapshot;
  const buyer = order.role === "buyer";
  const seller = order.role === "seller";
  const main = PRIMARY.find((a) => order.actions.includes(a));
  const others = SECONDARY.filter((a) => order.actions.includes(a));
  const waiting = order.status === "requested" || order.status === "awaiting_payment";
  const hint =
    order.role === "admin" ? null
    : order.status === "requested" ? (seller ? ORDER.requestedSeller : ORDER.requestedBuyer)
    : order.status === "awaiting_payment" ? (seller ? ORDER.awaitingSeller : ORDER.awaitingBuyer)
    : order.status === "granted" && buyer ? ORDER.grantedBuyer
    : order.status === "disputed" ? ORDER.disputedAll
    : null;
  const chatHref = `/plans/${order.plan_id}/chat${seller ? `?peer=${encodeURIComponent(order.buyer_id)}` : ""}`;

  return (
    <main className="min-h-screen pb-24" style={{ backgroundColor: "var(--bg)" }}>
      <ScreenHeader title={`${c(ORDER.orderNo)} ${order.code}`} backLabel="Back" onBack={() => router.push(seller ? "/plans/orders?tab=sales" : order.role === "admin" ? "/admin/plans" : "/plans/orders")} />
      <div className="canvas-read px-4 pt-2 space-y-3">
        <section className="seller-card order-head">
          <span className={`order-status is-${orderTone(order.status)}`}>{c(ORDER_STATUS[order.status])}</span>
          <Link href={`/plans/${order.plan_id}`} className="plan-seller-name"><span>{snap.plan_title}</span></Link>
          <p className="plan-fine">{[snap.plan_code, snap.package_name, c(READINESS[snap.readiness]?.label)].filter(Boolean).join(" · ")}</p>
          <dl className="plan-facts-grid is-wide">
            <div><dt>{c(ORDER.licence)}</dt><dd>{c(LICENSES[order.license]?.label)}</dd></div>
            <div><dt>{c(ORDER.price)}</dt><dd>{order.price ? `TSh ${formatPrice(order.price)}` : c(ORDER.orderFree)}</dd></div>
            {snap.list_price !== order.price ? <div><dt>{c(ORDER.listPrice)}</dt><dd>TSh {formatPrice(snap.list_price)}</dd></div> : null}
            {!buyer ? <div><dt>{c(ORDER.buyer)}</dt><dd>{order.buyer_name}</dd></div> : null}
            {snap.seller_name ? <div><dt>{c(ORDER.designer)}</dt><dd>{snap.seller_name}</dd></div> : null}
            {order.granted_at ? <div><dt>{c(ORDER.issued)}</dt><dd>{shortDate(order.granted_at, lang)}</dd></div> : null}
            {order.status === "requested" && order.expires_at ? <div><dt>{c(ORDER.expires)}</dt><dd>{shortDate(order.expires_at, lang)}</dd></div> : null}
          </dl>
          {hint ? <p className="plan-text">{c(hint)}</p> : null}
          {order.buyer_note ? <p className="plan-fine"><strong>{c(ORDER.buyerNote)}:</strong> {order.buyer_note}</p> : null}
          {order.seller_note ? <p className="plan-fine"><strong>{c(ORDER.sellerNote)}:</strong> {order.seller_note}</p> : null}
          {order.buyer_paid_at ? <p className="order-note">{c(ORDER.paidNote)} · {shortDate(order.buyer_paid_at, lang)}{order.buyer_paid_note ? `: ${order.buyer_paid_note}` : ""}</p> : null}
          {order.dispute_reason ? <p className="order-note">{c(ORDER.dispute)}: {c(DISPUTE_REASONS[order.dispute_reason])}{order.dispute_note ? ` · ${order.dispute_note}` : ""}</p> : null}
          {order.resolution ? <p className="order-note">{c(ORDER.resolution)}: {c(RESOLUTIONS[order.resolution])}{order.resolution_note ? ` · ${order.resolution_note}` : ""}</p> : null}
        </section>

        {waiting && order.price > 0 ? (
          <section className="order-offapp" role="note" aria-label={c(ORDER.payTitle)}>
            <p className="order-offapp-head"><ShieldAlert size={16} aria-hidden /> {c(OFF_APP)}</p>
            <p className="wizard-label">{c(ORDER.safety)}</p>
            <ul>{SAFETY_TIPS.map((tip) => <li key={tip.en}>{c(tip)}</li>)}</ul>
            {buyer ? <button type="button" className="btn-secondary w-full order-cta" disabled aria-disabled>{c(PAYMENTS_SOON)}</button> : null}
          </section>
        ) : null}

        {main || others.length ? (
          <section className="order-actions">
            {main ? <button type="button" className="btn-primary w-full order-cta" onClick={() => open(main)}>{c(ORDER[TITLES[main]])}</button> : null}
            {others.length ? (
              <div className="order-actions-row">
                {others.map((a) => <button key={a} type="button" className={a === "dispute" || a === "revoke" ? "plan-link-btn is-danger" : "plan-link-btn"} onClick={() => open(a)}>{c(ORDER[TITLES[a]])}</button>)}
              </div>
            ) : null}
          </section>
        ) : null}

        {order.role !== "admin" ? (
          <Link href={chatHref} className="plan-owned"><MessageSquareText size={18} aria-hidden /><span className="plan-owned-text"><span>{c(ORDER.chat)}</span></span></Link>
        ) : null}

        {order.licence_no ? (
          <section className="plan-owned">
            <Award size={18} aria-hidden />
            <span className="plan-owned-text">
              <span>{c(ORDER.certificate)} <span className="plan-owned-code">{order.licence_no}</span></span>
              <span className="plan-fine">{order.licence_valid ? `${c(ORDER.licensee)}: ${order.buyer_name}` : c(ORDER.licenceVoid)}</span>
            </span>
            {order.licence_valid ? <button type="button" className="btn-secondary order-file-btn" onClick={certificate}><Download size={15} aria-hidden />PDF</button> : null}
          </section>
        ) : null}

        {buyer ? (
          <section className="plan-section">
            <h2 className="plan-h2">{c(ORDER.files)}</h2>
            {!order.access ? (
              <p className="plan-fine order-locked"><Lock size={14} aria-hidden /> {c(ORDER.filesLocked)}</p>
            ) : files ? (
              files.items.length ? (
                <>
                  <ul className="order-files">
                    {files.items.map((file) => (
                      <li key={file.id}>
                        <FileText size={18} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="order-file-name">{file.name}</span>
                          <span className="plan-fine block">{fileSize(file.size)}</span>
                        </span>
                        <button type="button" className="btn-secondary order-file-btn" disabled={busyFile === file.id} onClick={() => download(file)}>
                          <Download size={15} aria-hidden />
                          {c(ORDER.download)}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="plan-fine">{c(ORDER.perDay, { n: files.per_day })} {c(ORDER.stamped)}</p>
                </>
              ) : <p className="plan-fine">{c(ORDER.filesNone)}</p>
            ) : null}
          </section>
        ) : null}
        {fileError ? <p className="wizard-error" role="alert">{fileError}</p> : null}

        {buyer && order.status === "completed" ? (
          order.reviewed ? <p className="wizard-tip">{c(ORDER.reviewed)}</p> : <button type="button" className="btn-primary w-full order-cta" onClick={() => setReviewOpen(true)}>{c(ORDER.review)}</button>
        ) : null}
      </div>

      <BottomSheet open={sheet !== null} title={sheet ? c(ORDER[TITLES[sheet]]) : ""} onClose={() => setSheet(null)}>
        <div className="plan-form">
          {sheet === "release" ? <p className="sheet-copy">{c(ORDER.releaseNote)}</p> : null}
          {sheet === "mark_paid" ? <p className="sheet-copy">{c(ORDER.markPaidNote)}</p> : null}
          {sheet === "refund" || sheet === "revoke" ? <p className="sheet-copy">{c(ORDER.refundNote)}</p> : null}
          {sheet === "dispute" ? <p className="sheet-copy">{c(ORDER.disputeNote)}</p> : null}
          {sheet === "accept" ? (
            <>
              <label className="wizard-label" htmlFor="order-price">{c(ORDER.adjust)}</label>
              <input id="order-price" className="wizard-input" inputMode="numeric" value={price} placeholder={formatPrice(order.price)} onChange={(e) => setPrice(e.target.value)} />
              <p className="plan-fine">{c(OFF_APP)}</p>
            </>
          ) : null}
          {needsChoice ? (
            <div className="wizard-chips" role="radiogroup">
              {Object.entries(sheet === "dispute" ? DISPUTE_REASONS : RESOLUTIONS).map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={choice === key} className={choice === key ? "filter-chip is-on" : "filter-chip"} onClick={() => setChoice(key)}>
                  {c(label)}
                </button>
              ))}
            </div>
          ) : null}
          <textarea className="wizard-input" rows={3} maxLength={600} value={note} aria-label={c(needsNote ? ORDER.noteRequired : ORDER.noteOptional)} placeholder={c(needsNote ? ORDER.noteRequired : ORDER.noteOptional)} onChange={(e) => setNote(e.target.value)} />
          {error ? <p className="wizard-error" role="alert">{error}</p> : null}
          <button type="button" className="btn-primary w-full order-cta" disabled={!ready} onClick={submit}>{c(ORDER.confirmBtn)}</button>
        </div>
      </BottomSheet>

      {buyer && order.status === "completed" && !order.reviewed ? (
        <ReviewSheet key={String(reviewOpen)} open={reviewOpen} source="order" id={order.id} onClose={() => setReviewOpen(false)} onDone={() => setOrder({ ...order, reviewed: true })} />
      ) : null}
    </main>
  );
}

export default function OrderClient({ id }: { id: string }) {
  return (
    <AuthGate>
      <Order id={id} />
    </AuthGate>
  );
}
