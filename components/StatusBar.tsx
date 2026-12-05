"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { UIState } from "@/lib/types";

export function StatusBar({ uiState }: { uiState: UIState }) {
  const prefersReduced = useReducedMotion();
  const isEnded = uiState.status === "ended";

  return (
    <footer
      aria-label="Run status bar"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--panel)]/95 backdrop-blur-md"
    >
      <div
        aria-live="polite"
        className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 font-mono-tabular text-[11px] text-[var(--text-muted)] sm:px-6 sm:text-xs"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* TURN */}
          <motion.span
            key={`turn-${uiState.turn}`}
            initial={prefersReduced ? false : { opacity: 0.6, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.18 }}
            className="inline-flex items-center gap-1.5"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--cyan)]" aria-hidden="true" />
            <span className="hidden sm:inline">TURN</span>
            <span className="sm:hidden">T</span>
            <strong className="text-[var(--text)]">
              {uiState.turn}/{uiState.maxTurns}
            </strong>
          </motion.span>

          <span className="text-[var(--text-dim)]" aria-hidden="true">
            |
          </span>

          {/* HINTS */}
          <motion.span
            key={`hints-${uiState.hintsGiven}`}
            initial={prefersReduced ? false : { opacity: 0.6, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.18 }}
            className="inline-flex items-center gap-1.5"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]" aria-hidden="true" />
            <span className="hidden sm:inline">HINTS</span>
            <span className="sm:hidden">H</span>
            <strong className="text-[var(--text)]">
              {uiState.hintsGiven}/{uiState.maxHints}
            </strong>
          </motion.span>

          <span className="text-[var(--text-dim)]" aria-hidden="true">
            |
          </span>

          {/* CLARIFICATION */}
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                uiState.clarificationUsed ? "bg-[var(--indigo-text)]" : "bg-[var(--text-dim)]"
              }`}
              aria-hidden="true"
            />
            <span className="hidden md:inline">CLARIFICATION:</span>
            <span className="md:hidden">CLAR:</span>
            <strong className="text-[var(--text)]">
              {uiState.clarificationUsed ? "used" : "unused"}
            </strong>
          </span>
        </div>

        {/* RUN STATUS */}
        <motion.span
          key={`status-${uiState.status}`}
          initial={prefersReduced ? false : { opacity: 0.6 }}
          animate={{ opacity: 1 }}
          transition={{ duration: prefersReduced ? 0 : 0.18 }}
          className="inline-flex shrink-0 items-center gap-1.5"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isEnded ? "bg-[var(--verified)]" : "bg-[var(--cyan)]"
            }`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">RUN:</span>
          <strong
            className={
              isEnded ? "text-[var(--verified-text)]" : "text-[var(--cyan)]"
            }
          >
            {uiState.status}
          </strong>
        </motion.span>
      </div>
    </footer>
  );
}
