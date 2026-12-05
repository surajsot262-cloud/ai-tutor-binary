"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  CornerDownRight,
  Eye,
  HelpCircle,
  Info,
  Loader2,
  RefreshCw,
  Send,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RunSummary, TutorMessagePayload, TutorMessageType, UIState } from "@/lib/types";
import { CopyButton } from "./CopyButton";
import { ShowSolutionDialog } from "./ShowSolutionDialog";
import { SummaryCard } from "./SummaryCard";

export interface ConsoleEntry {
  id: string;
  sender: "learner" | "tutor";
  text: string;
  tutorType?: TutorMessageType;
  turn?: number;
  optimistic?: boolean;
  failedError?: string;
}

interface DiagnosticBadgeConfig {
  label: string;
  badgeClass: string;
  borderLeftClass: string;
  icon: typeof Info;
}

const DIAGNOSTIC_CONFIG: Record<TutorMessageType, DiagnosticBadgeConfig> = {
  welcome: {
    label: "PROMPT",
    badgeClass:
      "border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)]",
    borderLeftClass: "border-l-[var(--indigo-text)]",
    icon: Terminal,
  },
  clarify: {
    label: "QUESTION",
    badgeClass:
      "border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)]",
    borderLeftClass: "border-l-[var(--indigo-text)]",
    icon: HelpCircle,
  },
  hint1: {
    label: "HINT 1",
    badgeClass: "border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]",
    borderLeftClass: "border-l-[var(--cyan)]",
    icon: Info,
  },
  hint2: {
    label: "HINT 2",
    badgeClass:
      "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]",
    borderLeftClass: "border-l-[var(--warning)]",
    icon: AlertTriangle,
  },
  redirect: {
    label: "REDIRECT",
    badgeClass:
      "border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--text)]",
    borderLeftClass: "border-l-[var(--text-muted)]",
    icon: CornerDownRight,
  },
  solution: {
    label: "SOLUTION",
    badgeClass:
      "border-[var(--verified-border)] bg-[var(--verified-soft)] text-[var(--verified-text)]",
    borderLeftClass: "border-l-[var(--verified)]",
    icon: CheckCircle2,
  },
  summary: {
    label: "SOLUTION",
    badgeClass:
      "border-[var(--verified-border)] bg-[var(--verified-soft)] text-[var(--verified-text)]",
    borderLeftClass: "border-l-[var(--verified)]",
    icon: CheckCircle2,
  },
};

export function TutorConsole({
  entries,
  uiState,
  summary,
  composerText,
  onComposerChange,
  composerRef,
  isPending,
  onSubmitMessage,
  onShowSolution,
  onRetryFailed,
  onStartNewRun,
  onOpenTraceReplay,
  onOpenTutorBuddy,
  onCopied,
  onCopyError,
}: {
  entries: readonly ConsoleEntry[];
  uiState: UIState;
  summary: RunSummary | null;
  composerText: string;
  onComposerChange: (val: string) => void;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  isPending: boolean;
  onSubmitMessage: () => void;
  onShowSolution: () => void;
  onRetryFailed: (entryId: string) => void;
  onStartNewRun: () => void;
  onOpenTraceReplay: () => void;
  onOpenTutorBuddy: () => void;
  onCopied: (msg: string) => void;
  onCopyError: () => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [stillThinking, setStillThinking] = useState(false);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  const isEnded = uiState.status === "ended";
  const charCount = composerText.length;
  const isTrimmedEmpty = composerText.trim().length === 0;

  // Auto-grow textarea height
  useEffect(() => {
    const el = composerRef.current;
    if (!el) {
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [composerText, composerRef]);

  // "Still thinking..." after 6 seconds
  useEffect(() => {
    if (!isPending) {
      setStillThinking(false);
      return;
    }
    const timer = setTimeout(() => {
      setStillThinking(true);
    }, 6000);
    return () => clearTimeout(timer);
  }, [isPending]);

  // Scroll newest messages into view smoothly
  useEffect(() => {
    if (entries.length > 1) {
      bottomAnchorRef.current?.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [entries.length, isPending, summary, prefersReduced]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (!isPending && !isEnded) {
        onSubmitMessage();
      }
    }
  }

  return (
    <section
      aria-label="Tutor console"
      className="relative flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)]"
    >
      {/* Top thin cyan progress bar while thinking */}
      {isPending ? (
        <div
          className="h-0.5 w-full overflow-hidden bg-[var(--surface)]"
          role="progressbar"
          aria-label="Tutor is analyzing your response"
        >
          <motion.div
            initial={{ x: "-100%" }}
            animate={prefersReduced ? { x: "0%" } : { x: "200%" }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { repeat: Infinity, duration: 1.2, ease: "linear" }
            }
            className="h-full w-1/2 bg-gradient-to-r from-transparent via-[var(--cyan)] to-transparent"
          />
        </div>
      ) : null}

      {/* Console header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg)]/60 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[var(--cyan)]" aria-hidden="true" />
          <h2 className="font-mono-tabular text-xs font-semibold tracking-wider text-[var(--text)]">
            TUTOR CONSOLE
          </h2>
        </div>
        <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
          {uiState.turn}/{uiState.maxTurns} turns used
        </span>
      </div>

      {/* Message stream */}
      <div
        className="flex flex-1 flex-col gap-3 p-4"
        aria-live="polite"
        aria-relevant="additions"
      >
        <AnimatePresence initial={false}>
          {entries.map((entry) => {
            if (entry.sender === "learner") {
              return (
                <motion.div
                  key={entry.id}
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: prefersReduced ? 0 : 0.16 }}
                  className="ml-auto flex max-w-[88%] flex-col items-end gap-1.5"
                >
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text)]">
                    <p className="whitespace-pre-wrap break-words">{entry.text}</p>
                    {entry.optimistic ? (
                      <span className="mt-1 block font-mono-tabular text-[11px] text-[var(--text-muted)]">
                        sending...
                      </span>
                    ) : null}
                  </div>
                  {entry.failedError ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--critical-text)]">
                      <span>{entry.failedError}</span>
                      <button
                        type="button"
                        onClick={() => onRetryFailed(entry.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--critical-border)] bg-[var(--critical-soft)] px-2.5 py-1 font-medium text-[var(--critical-text)] hover:border-[var(--critical)]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    </div>
                  ) : null}
                </motion.div>
              );
            }

            const tType: TutorMessageType = entry.tutorType ?? "welcome";
            const cfg = DIAGNOSTIC_CONFIG[tType];
            const Icon = cfg.icon;
            const diagnosticId = `TUTOR-${String(entry.turn ?? 0).padStart(3, "0")}`;

            return (
              <motion.article
                key={entry.id}
                aria-label={`${diagnosticId} ${cfg.label}`}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.2 }}
                className={`rounded-xl border border-[var(--border)] border-l-4 ${cfg.borderLeftClass} bg-[var(--bg)] p-3.5 transition-colors hover:border-[var(--border-hover)]`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)]">
                      {diagnosticId}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold ${cfg.badgeClass}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      <span>{cfg.label}</span>
                    </span>
                  </div>

                  <CopyButton
                    text={entry.text}
                    label="Copy"
                    ariaLabel={`Copy ${diagnosticId} message`}
                    onCopied={onCopied}
                    onCopyError={onCopyError}
                    className="!min-h-[36px] !min-w-[36px] !px-2 !py-1"
                  />
                </div>

                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">
                  {entry.text}
                </p>
              </motion.article>
            );
          })}
        </AnimatePresence>

        {/* Typing / thinking skeleton */}
        {isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-2 rounded-xl border border-[var(--border)] border-l-4 border-l-[var(--cyan)] bg-[var(--bg)] p-3.5"
          >
            <div className="flex items-center gap-2 text-xs text-[var(--cyan)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span className="font-mono-tabular">
                {stillThinking ? "Still thinking..." : "Tutor analyzing trace..."}
              </span>
            </div>
            <div className="skeleton-shimmer h-3 w-5/6 rounded" />
            <div className="skeleton-shimmer h-3 w-2/3 rounded" />
          </div>
        ) : null}

        {/* Run-end Summary card */}
        {summary && isEnded ? (
          <SummaryCard
            problem={uiState.problem}
            summary={summary}
            onStartNewRun={onStartNewRun}
            onOpenTraceReplay={onOpenTraceReplay}
            onOpenTutorBuddy={onOpenTutorBuddy}
            onCopied={onCopied}
            onCopyError={onCopyError}
          />
        ) : null}

        <div ref={bottomAnchorRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-[var(--border)] bg-[var(--bg)]/80 p-3.5 sm:p-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="learner-composer"
              className="text-xs font-medium text-[var(--text-muted)]"
            >
              Your Binary Search Explanation
            </label>
            <span
              className={`font-mono-tabular text-xs ${
                charCount > 950 ? "text-[var(--warning-text)]" : "text-[var(--text-muted)]"
              }`}
            >
              {charCount}/1000
            </span>
          </div>

          <textarea
            id="learner-composer"
            ref={composerRef}
            value={composerText}
            onChange={(e) => onComposerChange(e.target.value.slice(0, 1000))}
            onKeyDown={handleKeyDown}
            disabled={isPending || isEnded}
            maxLength={1000}
            rows={3}
            placeholder={
              isEnded
                ? "This run has ended. Click Start New Run above to practice again."
                : "Walk through low, high, each mid and array[mid], boundary updates, final index, and middle elements inspected..."
            }
            className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] transition-colors focus:border-[var(--cyan)] disabled:cursor-not-allowed disabled:opacity-55"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-xs text-[var(--text-muted)]">
              <p>
                Sending uses 1 of your 3 turns · Press{" "}
                <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text)]">
                  Ctrl/Cmd+Enter
                </kbd>{" "}
                to send
              </p>
              {isTrimmedEmpty && !isEnded ? (
                <p className="text-[var(--warning-text)]">
                  Note: submitting an empty message still consumes 1 turn.
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDialogOpen(true)}
                disabled={isPending || isEnded}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Eye className="h-3.5 w-3.5 text-[var(--warning-text)]" aria-hidden="true" />
                <span>Show Solution</span>
              </button>

              <button
                type="button"
                onClick={onSubmitMessage}
                disabled={isPending || isEnded}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--cyan)] to-[var(--indigo-text)] px-4 py-2 text-sm font-semibold text-[var(--bg)] transition-transform hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Send Turn</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <ShowSolutionDialog
        open={dialogOpen}
        onCancel={() => setDialogOpen(false)}
        onConfirm={() => {
          setDialogOpen(false);
          onShowSolution();
        }}
      />
    </section>
  );
}

export function tutorMessageToEntry(msg: TutorMessagePayload): ConsoleEntry {
  return {
    id: msg.id,
    sender: "tutor",
    text: msg.text,
    tutorType: msg.type,
    turn: msg.turn,
  };
}
