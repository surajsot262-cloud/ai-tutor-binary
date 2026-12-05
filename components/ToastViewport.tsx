"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect } from "react";

export interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "info" | "error";
}

export function ToastViewport({
  toasts,
  onDismiss,
  onDismissAll,
}: {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
}) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (toasts.length === 0) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onDismissAll();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toasts.length, onDismissAll]);

  return (
    <section
      className="pointer-events-none fixed bottom-16 right-4 z-50 flex max-w-sm flex-col gap-2 sm:bottom-14"
      aria-label="Notifications"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const toneClasses =
            toast.tone === "error"
              ? "border-[var(--critical-border)] bg-[var(--panel)] text-[var(--critical-text)]"
              : toast.tone === "success"
              ? "border-[var(--verified-border)] bg-[var(--panel)] text-[var(--verified-text)]"
              : "border-[var(--cyan-border)] bg-[var(--panel)] text-[var(--cyan)]";

          const Icon =
            toast.tone === "error"
              ? AlertCircle
              : toast.tone === "success"
              ? CheckCircle2
              : Info;

          return (
            <motion.div
              key={toast.id}
              role="status"
              aria-live="polite"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: prefersReduced ? 0 : 0.16 }}
              className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg ${toneClasses}`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-[var(--text)]">{toast.message}</span>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </section>
  );
}
