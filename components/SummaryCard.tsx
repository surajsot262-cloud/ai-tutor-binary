"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, PlayCircle, RotateCcw, Sparkles, TerminalSquare } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  computeBinarySearchTrace,
  formatReferenceTableMarkdown,
  type PracticeProblem,
} from "@/lib/conceptCard";
import type { RunSummary } from "@/lib/types";
import { CopyButton } from "./CopyButton";
import { MasteryBadge } from "./MasteryBadge";

export function SummaryCard({
  problem,
  summary,
  onStartNewRun,
  onOpenTraceReplay,
  onOpenTutorBuddy,
  onCopied,
  onCopyError,
}: {
  problem: PracticeProblem;
  summary: RunSummary;
  onStartNewRun: () => void;
  onOpenTraceReplay: () => void;
  onOpenTutorBuddy: () => void;
  onCopied: (msg: string) => void;
  onCopyError: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const prefersReduced = useReducedMotion();

  const trace = computeBinarySearchTrace(problem.array, problem.target);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const summaryCopyText = [
    `Result: ${summary.label}`,
    `Evidence: ${summary.reason}`,
    `Next Step: ${summary.nextStep}`,
  ].join("\n\n");

  const isDemonstrated = summary.label === "Demonstrated Understanding";

  return (
    <motion.section
      aria-label="Run summary"
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.22 }}
      className={`rounded-xl border border-[var(--border-hover)] bg-[var(--panel)] ${
        isDemonstrated && !prefersReduced ? "verified-shimmer" : ""
      }`}
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/80 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <TerminalSquare className="h-4 w-4 text-[var(--verified-text)]" aria-hidden="true" />
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-mono-tabular text-xs font-bold tracking-wider text-[var(--text)] outline-none"
          >
            RUN COMPLETE
          </h2>
        </div>

        <CopyButton
          text={summaryCopyText}
          label="Copy summary"
          ariaLabel="Copy run summary to clipboard"
          onCopied={onCopied}
          onCopyError={onCopyError}
        />
      </div>

      <div className="space-y-4 p-4">
        <MasteryBadge label={summary.label} showSupportiveLine />

        <p className="text-sm leading-relaxed text-[var(--text)]">{summary.reason}</p>

        {/* NEXT STEP callout */}
        <div className="rounded-xl border border-[var(--border)] border-l-4 border-l-[var(--cyan)] bg-[var(--bg)] p-3.5">
          <div className="mb-1 flex items-center gap-1.5 font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--cyan)]">
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>NEXT STEP</span>
          </div>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">{summary.nextStep}</p>
        </div>

        {/* Worked-solution table when revealed */}
        {summary.showWorkedSolution ? (
          <div className="space-y-2.5 rounded-xl border border-[var(--verified-border)] bg-[var(--bg)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-tabular text-xs font-semibold text-[var(--verified-text)]">
                WORKED SOLUTION TRACE (target = {problem.target})
              </span>
              <CopyButton
                text={formatReferenceTableMarkdown(problem)}
                label="Copy Markdown"
                ariaLabel="Copy worked solution table as Markdown"
                onCopied={onCopied}
                onCopyError={onCopyError}
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-mono-tabular text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                    <th className="px-2 py-1.5 font-medium">Iter</th>
                    <th className="px-2 py-1.5 font-medium">low</th>
                    <th className="px-2 py-1.5 font-medium">high</th>
                    <th className="px-2 py-1.5 font-medium">mid</th>
                    <th className="px-2 py-1.5 font-medium">arr[mid]</th>
                    <th className="px-2 py-1.5 font-medium">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {trace.iterations.map((row) => (
                    <tr
                      key={row.iter}
                      className="border-b border-[var(--border)] last:border-b-0 text-[var(--text)]"
                    >
                      <td className="px-2 py-1.5 font-semibold">{row.iter}</td>
                      <td className="px-2 py-1.5">{row.low}</td>
                      <td className="px-2 py-1.5">{row.high}</td>
                      <td className="px-2 py-1.5 text-[var(--warning-text)]">{row.mid}</td>
                      <td className="px-2 py-1.5">{row.arrMid}</td>
                      <td className="px-2 py-1.5 font-sans text-[var(--text-muted)]">
                        {row.decision}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="font-mono-tabular text-xs text-[var(--verified-text)]">
              Result: {trace.summaryLine}
            </p>
          </div>
        ) : null}

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onStartNewRun}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--cyan)] to-[var(--indigo-text)] px-5 py-2.5 text-sm font-semibold text-[var(--bg)] transition-transform hover:brightness-105 active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Start New Run</span>
          </button>

          <button
            type="button"
            onClick={onOpenTutorBuddy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--indigo-border)] bg-[var(--indigo-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--indigo-text)] transition-colors hover:border-[var(--cyan-border)] hover:text-[var(--cyan)]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Tutor Buddy</span>
          </button>

          <button
            type="button"
            onClick={onOpenTraceReplay}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--cyan)]"
          >
            <PlayCircle className="h-4 w-4 text-[var(--cyan)]" aria-hidden="true" />
            <span>Inspect Trace Replay</span>
          </button>
        </div>
      </div>
    </motion.section>
  );
}
