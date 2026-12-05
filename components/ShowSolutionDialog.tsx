"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, X } from "lucide-react";
import { useEffect, useRef } from "react";

export function ShowSolutionDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) {
      return;
    }

    // Focus Cancel on open for safe confirmation
    cancelRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
        return;
      }

      if (e.key === "Tab") {
        const focusables = [closeRef.current, cancelRef.current, confirmRef.current].filter(
          (el): el is HTMLButtonElement => el !== null
        );
        if (focusables.length === 0) {
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.15 }}
            onClick={onCancel}
            className="fixed inset-0 bg-[var(--bg)]/80 backdrop-blur-xs"
            aria-hidden="true"
          />

          {/* Modal */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="show-solution-title"
            aria-describedby="show-solution-desc"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: prefersReduced ? 0 : 0.16 }}
            className="relative z-10 w-full max-w-md rounded-xl border border-[var(--border-hover)] bg-[var(--panel)] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2
                  id="show-solution-title"
                  className="font-[family-name:var(--font-heading)] text-base font-semibold text-[var(--text)]"
                >
                  Reveal worked solution?
                </h2>
              </div>

              <button
                ref={closeRef}
                type="button"
                onClick={onCancel}
                aria-label="Close confirmation dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p id="show-solution-desc" className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
              This ends the run and reveals the worked solution. Your label for this run will be set to{" "}
              <strong className="text-[var(--text)]">Getting Started</strong>, and this action uses one turn.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                ref={cancelRef}
                type="button"
                onClick={onCancel}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)]"
              >
                Keep trying
              </button>
              <button
                ref={confirmRef}
                type="button"
                onClick={onConfirm}
                className="min-h-[44px] rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 text-sm font-semibold text-[var(--warning-text)] transition-colors hover:border-[var(--warning)]"
              >
                Reveal Solution
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
