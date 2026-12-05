"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import {
  computeBinarySearchTrace,
  formatReferenceTableMarkdown,
  type PracticeProblem,
} from "@/lib/conceptCard";
import { CopyButton } from "./CopyButton";

export function SolutionReplay({
  problem,
  title = "Solution Replay",
  onCopied,
  onCopyError,
}: {
  problem: PracticeProblem;
  title?: string;
  onCopied: (msg: string) => void;
  onCopyError: () => void;
}) {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  const iterations = trace.iterations;
  const arr = problem.array;
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const prefersReduced = useReducedMotion();

  const safeStepIdx = Math.min(stepIdx, Math.max(0, iterations.length - 1));
  const current = iterations[safeStepIdx] ?? iterations[0]!;

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [problem]);

  useEffect(() => {
    if (!playing) {
      return;
    }
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= iterations.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1700);
    return () => clearInterval(timer);
  }, [playing, iterations.length]);

  const eliminatedSet = new Set(current.eliminatedIndices);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-[family-name:var(--font-heading)] text-sm font-semibold text-[var(--text)]">
            {title}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Step through iterations 1–{iterations.length} to inspect low, mid, high, and eliminated elements.
          </p>
        </div>
        <CopyButton
          text={formatReferenceTableMarkdown(problem)}
          label="Copy table"
          ariaLabel="Copy reference trace table as Markdown"
          onCopied={onCopied}
          onCopyError={onCopyError}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setStepIdx((p) => Math.max(0, p - 1));
          }}
          disabled={safeStepIdx === 0}
          aria-label="Previous iteration"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="ml-1">Prev</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!playing && safeStepIdx === iterations.length - 1) {
              setStepIdx(0);
            }
            setPlaying((p) => !p);
          }}
          aria-label={playing ? "Pause replay" : "Play replay"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--cyan-border)] bg-[var(--cyan-soft)] px-3 text-xs font-semibold text-[var(--cyan)] transition-colors hover:border-[var(--cyan)]"
        >
          {playing ? (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              <span className="ml-1">Pause</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span className="ml-1">Play</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setStepIdx((p) => Math.min(iterations.length - 1, p + 1));
          }}
          disabled={safeStepIdx === iterations.length - 1}
          aria-label="Next iteration"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="mr-1">Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setStepIdx(0);
          }}
          aria-label="Reset replay to iteration 1"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-1.5" role="group" aria-label="Step scrubber">
          {iterations.map((item, idx) => (
            <button
              key={item.iter}
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(idx);
              }}
              aria-label={`Jump to iteration ${item.iter}`}
              aria-current={idx === safeStepIdx ? "step" : undefined}
              className={`min-h-[44px] min-w-[44px] rounded-lg border px-2.5 font-mono-tabular text-xs font-medium transition-colors ${
                idx === safeStepIdx
                  ? "border-[var(--cyan)] bg-[var(--cyan-soft)] text-[var(--cyan)]"
                  : "border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text)]"
              }`}
            >
              #{item.iter}
            </button>
          ))}
        </div>
      </div>

      {/* Visual array with sliding pointers */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
        <div
          className={arr.length <= 9 ? "grid gap-1.5" : "grid grid-cols-6 gap-1.5 sm:grid-cols-12"}
          style={
            arr.length <= 9
              ? { gridTemplateColumns: `repeat(${arr.length}, minmax(0, 1fr))` }
              : undefined
          }
          role="list"
          aria-label="Replay array state"
        >
          {arr.map((value, idx) => {
            const isLow = idx === current.low;
            const isMid = idx === current.mid;
            const isHigh = idx === current.high;
            const isEliminated = eliminatedSet.has(idx) && !isMid && !current.found;
            const isFoundCell = current.found && isMid;

            return (
              <div
                key={idx}
                role="listitem"
                aria-label={`Index ${idx}, value ${value}${isLow ? ", low" : ""}${isMid ? ", mid" : ""}${isHigh ? ", high" : ""}${isFoundCell ? ", target found" : isEliminated ? ", eliminated" : ""}`}
                className={`flex flex-col items-center gap-1 transition-opacity duration-200 ${
                  isEliminated ? "opacity-35" : "opacity-100"
                }`}
              >
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  [{idx}]
                </span>
                <div
                  className={`flex h-10 w-full items-center justify-center rounded-lg border font-mono-tabular text-sm font-semibold transition-colors ${
                    isFoundCell
                      ? "border-[var(--verified)] bg-[var(--verified-soft)] text-[var(--verified-text)]"
                      : isMid
                      ? "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning-text)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                  }`}
                >
                  {value}
                </div>
                <div className="flex min-h-[22px] flex-wrap items-center justify-center gap-0.5">
                  {isLow ? (
                    <motion.span
                      layoutId={prefersReduced ? undefined : "replay-low-pointer"}
                      transition={{ duration: prefersReduced ? 0 : 0.2 }}
                      className="rounded border border-[var(--cyan-border)] bg-[var(--cyan-soft)] px-1 font-mono-tabular text-[10px] font-semibold text-[var(--cyan)]"
                    >
                      L
                    </motion.span>
                  ) : null}
                  {isMid ? (
                    <motion.span
                      layoutId={prefersReduced ? undefined : "replay-mid-pointer"}
                      transition={{ duration: prefersReduced ? 0 : 0.2 }}
                      className="rounded border border-[var(--warning-border)] bg-[var(--warning-soft)] px-1 font-mono-tabular text-[10px] font-semibold text-[var(--warning-text)]"
                    >
                      M
                    </motion.span>
                  ) : null}
                  {isHigh ? (
                    <motion.span
                      layoutId={prefersReduced ? undefined : "replay-high-pointer"}
                      transition={{ duration: prefersReduced ? 0 : 0.2 }}
                      className="rounded border border-[var(--indigo-border)] bg-[var(--indigo-soft)] px-1 font-mono-tabular text-[10px] font-semibold text-[var(--indigo-text)]"
                    >
                      H
                    </motion.span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Plain-language step caption */}
        <div
          aria-live="polite"
          className="mt-3 rounded-lg border border-[var(--cyan-border)] bg-[var(--cyan-soft)] px-3 py-2 text-xs text-[var(--text)]"
        >
          <span className="font-mono-tabular font-semibold text-[var(--cyan)]">
            Iter {current.iter}/{iterations.length}:
          </span>{" "}
          {current.caption}
        </div>
      </div>

      {/* Live trace table */}
      <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg)]">
        <table className="w-full border-collapse text-left font-mono-tabular text-xs">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)]">
              <th className="px-2.5 py-2 font-medium">Iter</th>
              <th className="px-2.5 py-2 font-medium">low</th>
              <th className="px-2.5 py-2 font-medium">high</th>
              <th className="px-2.5 py-2 font-medium">mid</th>
              <th className="px-2.5 py-2 font-medium">arr[mid]</th>
              <th className="px-2.5 py-2 font-medium">Decision</th>
            </tr>
          </thead>
          <tbody>
            {iterations.map((row, idx) => {
              const isActive = idx === safeStepIdx;
              return (
                <tr
                  key={row.iter}
                  className={`border-b border-[var(--border)] last:border-b-0 ${
                    isActive
                      ? "bg-[var(--cyan-soft)] text-[var(--text)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <td className="px-2.5 py-2 font-semibold">{row.iter}</td>
                  <td className="px-2.5 py-2">{row.low}</td>
                  <td className="px-2.5 py-2">{row.high}</td>
                  <td className="px-2.5 py-2 text-[var(--warning-text)]">{row.mid}</td>
                  <td className="px-2.5 py-2">{row.arrMid}</td>
                  <td className="px-2.5 py-2 font-sans">{row.decision}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
