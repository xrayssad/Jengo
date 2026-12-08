"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { haptic } from "@/lib/motion";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Native-style bottom sheet: grabber, drag or flick to dismiss, scrim, Android back closes it first,
 * Escape closes it, focus stays inside while open and returns to the opener afterwards.
 * `expandable` adds a second snap point: drag up to grow the sheet to nearly full height.
 */
export default function BottomSheet({
  open,
  title,
  onClose,
  children,
  expandable = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  expandable?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const drag = useRef({ y: 0, start: 0, at: 0, v: 0, on: false });
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const opener = document.activeElement as HTMLElement | null;
    root.dataset.sheet = "1";
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const state = { ...(window.history.state || {}), jengoSheet: 1 };
    window.history.pushState(state, "");
    const onPop = () => closeRef.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (window.history.state?.jengoSheet) window.history.back();
        else closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) {
        event.preventDefault();
        panel.current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    panel.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      if (root.dataset.sheet === "1") delete root.dataset.sheet;
      if (opener && opener.isConnected && typeof opener.focus === "function") opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const close = () => {
    if (window.history.state?.jengoSheet) window.history.back();
    else onClose();
  };

  const paint = (y: number) => {
    const el = panel.current;
    if (!el) return;
    el.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
    if (scrim.current) {
      const h = el.offsetHeight || 1;
      scrim.current.style.opacity = y > 0 ? String(Math.max(0, 1 - y / h)) : "";
    }
  };

  const onDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input, textarea")) return;
    drag.current = { y: 0, start: event.clientY, at: event.timeStamp, v: 0, on: true };
    panel.current?.classList.add("is-dragging");
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.on || !panel.current) return;
    const raw = event.clientY - d.start;
    // Upward drags only matter for expanding; resist them so the sheet never detaches from the bottom.
    const next = raw < 0 ? (expandable ? raw : raw / 4) : raw;
    const dt = Math.max(1, event.timeStamp - d.at);
    d.v = (next - d.y) / dt;
    d.at = event.timeStamp;
    d.y = next;
    paint(Math.max(next, -12));
  };
  const onDragEnd = () => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    const el = panel.current;
    el?.classList.remove("is-dragging");
    if (d.y > 96 || (d.y > 24 && d.v > 0.6)) {
      if (el?.classList.contains("is-expanded") && d.y < 220 && d.v <= 0.6) {
        el.classList.remove("is-expanded");
        paint(0);
        return;
      }
      haptic("light");
      close();
      return;
    }
    if (expandable && el && (d.y < -48 || d.v < -0.6)) {
      el.classList.add("is-expanded");
      haptic("light");
    }
    paint(0);
  };

  const dragProps = {
    onPointerDown: onDragStart,
    onPointerMove: onDragMove,
    onPointerUp: onDragEnd,
    onPointerCancel: onDragEnd,
  };

  return (
    <div className="sheet-root" role="presentation" onClick={close}>
      <div ref={scrim} className="sheet-scrim" aria-hidden />
      <div
        ref={panel}
        className={expandable ? "sheet-panel is-expandable" : "sheet-panel"}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-grab" aria-hidden {...dragProps} />
        <div className="sheet-head" {...dragProps}>
          <p>{title}</p>
          <button type="button" className="soft-icon-btn" aria-label="Close" onClick={close}>
            <X size={16} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
