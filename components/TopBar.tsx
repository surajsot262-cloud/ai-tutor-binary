"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, HelpCircle, Info, Lock, Sparkles, Terminal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InfoGuideDialog } from "./InfoGuideDialog";

export function TopBar({
  fallbackMode,
  showRefreshNotice,
  onDismissRefreshNotice,
  isBuddyLocked,
  onOpenBuddy,
}: {
  fallbackMode: boolean;
  showRefreshNotice: boolean;
  onDismissRefreshNotice: () => void;
  isBuddyLocked: boolean;
  onOpenBuddy: () => void;
}) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!popoverOpen) {
      return;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPopoverOpen(false);
        triggerRef.current?.focus();
      }
    }

    function onPointerDown(e: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setPopoverOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [popoverOpen]);

  return (
    <header className="relative border-b border-[var(--border)] bg-[var(--panel)]/85 backdrop-blur-md">
      <div className="header-ambient-glow pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]">
            <Terminal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-[family-name:var(--font-heading)] text-base font-bold tracking-tight text-[var(--text)] sm:text-lg">
                Teach, Don&apos;t Tell
              </h1>
              <span className="rounded-full border border-[var(--indigo-border)] bg-[var(--indigo-soft)] px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--indigo-text)]">
                Binary Search
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Socratic learning companion — explain your trace, earn progressive hints
            </p>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!isBuddyLocked) {
                onOpenBuddy();
              }
            }}
            aria-disabled={isBuddyLocked || undefined}
            title={
              isBuddyLocked
                ? "Unlocks when your run ends, so hints stay fair"
                : "Open Tutor Buddy for simple explanations and examples"
            }
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isBuddyLocked
                ? "cursor-not-allowed border-[var(--border)] bg-[var(--surface)]/60 text-[var(--text-muted)] opacity-75"
                : "border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)] hover:border-[var(--cyan-border)] hover:text-[var(--cyan)]"
            }`}
          >
            {isBuddyLocked ? (
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Tutor Buddy</span>
            {isBuddyLocked ? (
              <span className="sr-only">
                (Unlocks when your run ends, so hints stay fair)
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => {
              setPopoverOpen(false);
              setGuideOpen(true);
            }}
            aria-label="How to use this website"
            title="How to use this website"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--cyan)]"
          >
            <Info className="h-4 w-4 text-[var(--cyan)]" aria-hidden="true" />
            <span>How to use</span>
          </button>

          <button
            ref={triggerRef}
            type="button"
            onClick={() => setPopoverOpen((prev) => !prev)}
            aria-expanded={popoverOpen}
            aria-controls="how-this-works-popover"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)]"
          >
            <HelpCircle className="h-4 w-4 text-[var(--cyan)]" aria-hidden="true" />
            <span>How this works</span>
          </button>

          <AnimatePresence>
            {popoverOpen ? (
              <motion.div
                id="how-this-works-popover"
                ref={popoverRef}
                role="region"
                aria-label="How this works"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: prefersReduced ? 0 : 0.15 }}
                className="absolute right-0 top-13 z-40 w-[min(90vw,22rem)] rounded-xl border border-[var(--border-hover)] bg-[var(--panel)] p-4 shadow-xl"
              >
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-[family-name:var(--font-heading)] text-sm font-semibold text-[var(--text)]">
                    Run Rules
                  </h2>
                  <button
                    type="button"
                    onClick={() => setPopoverOpen(false)}
                    aria-label="Close rules popover"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  <li>
                    <strong className="text-[var(--text)]">3 turns max:</strong> Every submitted message (including empty or off-topic replies) uses 1 turn.
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">Up to 2 progressive hints:</strong> Hints target your specific gap without spoiling the answer.
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">1 optional clarification:</strong> If your first reply is on-topic but too brief, you may get 1 neutral clarifying question (never counts as a hint).
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">Mastery labels:</strong> Solve with 0 hints for Demonstrated Understanding, with hints for Developing, or reveal the worked solution for Getting Started.
                  </li>
                </ul>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {fallbackMode ? (
        <div
          role="status"
          aria-live="polite"
          className="border-t border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-2 text-xs text-[var(--warning-text)] sm:px-6"
        >
          <div className="mx-auto flex max-w-7xl items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Offline fallback mode:</strong> The Gemini provider is unavailable or unconfigured; deterministic evaluation and template hints are active with identical rules.
            </span>
          </div>
        </div>
      ) : null}

      {showRefreshNotice ? (
        <div className="border-t border-[var(--border)] bg-[var(--bg)]/80 px-4 py-1.5 text-xs text-[var(--text-muted)] sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span>Stateless session: refreshing the page starts a fresh run (nothing is stored).</span>
            <button
              type="button"
              onClick={onDismissRefreshNotice}
              aria-label="Dismiss session notice"
              className="rounded px-2 py-0.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <InfoGuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </header>
  );
}
