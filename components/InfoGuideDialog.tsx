"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  Code2,
  Compass,
  Info,
  MessageSquare,
  PencilRuler,
  PlayCircle,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";

const GUIDE_STEPS = [
  {
    icon: Code2,
    title: "1. Read the Practice Problem (Left Pane)",
    description:
      "Inspect the sorted array and target in practice_problem.js. Hover or focus any cell (0–8) to check its index and value. Use Edit Problem or New Problem anytime to practice with custom or fresh numbers.",
  },
  {
    icon: PencilRuler,
    title: "2. Sketch in the Scratchpad (Optional)",
    description:
      "Switch to the scratchpad tab to mark cells with low, mid, or high pointers while you work it out. Nothing in the scratchpad is graded or uses turns. Use Insert answer checklist to copy the 5 required headings into your reply.",
  },
  {
    icon: MessageSquare,
    title: "3. Explain Your Trace in the Tutor Console",
    description:
      "Write your Binary Search trace covering: (1) initial low/high, (2) every mid and array[mid], (3) how low/high update, (4) final index, and (5) number of middle elements inspected. You get 3 turns max and up to 2 progressive hints (or click Show Solution to reveal the answer immediately).",
  },
  {
    icon: PlayCircle,
    title: "4. Unlock Trace Replay & Tutor Buddy",
    description:
      "Once your run ends, open the trace tab to step through the animated Solution Replay, or click Tutor Buddy for simple analogies, extra worked examples, common mistakes, and Q&A in English, हिन्दी, or Hinglish.",
  },
] as const;

export function InfoGuideDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeTopRef = useRef<HTMLButtonElement | null>(null);
  const closeBottomRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) {
      return;
    }

    const prevFocused = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      closeTopRef.current?.focus();
    });

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusables = [closeTopRef.current, closeBottomRef.current].filter(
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
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      prevFocused?.focus?.();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.15 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--bg)]/80 backdrop-blur-xs"
            aria-hidden="true"
          />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-guide-title"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: prefersReduced ? 0 : 0.16 }}
            className="relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--border-hover)] bg-[var(--panel)] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]">
                  <Info className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="info-guide-title"
                    className="font-[family-name:var(--font-heading)] text-base font-bold text-[var(--text)]"
                  >
                    How to Use This Website
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Quick walkthrough of Teach, Don&apos;t Tell — Binary Search Companion
                  </p>
                </div>
              </div>

              <button
                ref={closeTopRef}
                type="button"
                onClick={onClose}
                aria-label="Close website guide"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {GUIDE_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xs font-semibold text-[var(--cyan)]">
                        {step.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}

              <div className="rounded-xl border border-[var(--border)] border-l-4 border-l-[var(--verified)] bg-[var(--bg)] p-3.5">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--verified-text)]">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mastery Labels &amp; Shortcuts</span>
                </div>
                <ul className="space-y-1 text-xs text-[var(--text-muted)]">
                  <li>
                    <strong className="text-[var(--text)]">Demonstrated Understanding:</strong>{" "}
                    Solved with 0 hints (clarifications or redirects don&apos;t penalize you).
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">Developing:</strong> Solved after receiving 1 or 2 hints.
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">Getting Started:</strong> Solution revealed or 3 turns used.
                  </li>
                  <li className="flex items-center gap-1.5 pt-1">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--indigo-text)]" aria-hidden="true" />
                    <span>
                      Press <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text)]">Ctrl/Cmd+Enter</kbd> to submit quickly.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <BookOpen className="h-3.5 w-3.5 text-[var(--cyan)]" aria-hidden="true" />
                <span>Stateless session — nothing personal is stored.</span>
              </span>
              <button
                ref={closeBottomRef}
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[var(--cyan)] to-[var(--indigo-text)] px-4 text-xs font-semibold text-[var(--bg)] transition-transform hover:brightness-105"
              >
                Got it
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
