"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  ListPlus,
  Lock,
  Pencil,
  PencilRuler,
  PlayCircle,
  RotateCcw,
  Shuffle,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  CONCEPT_CARD,
  DEFAULT_PRACTICE_PROBLEM,
  validatePracticeProblem,
  type PracticeProblem,
} from "@/lib/conceptCard";
import { Code } from "./CodeToken";
import { SolutionReplay } from "./SolutionReplay";

export type EditorTab = "problem" | "scratchpad" | "trace";
export type ScratchMarker = "low" | "mid" | "high";

const TABS: readonly { id: EditorTab; label: string }[] = [
  { id: "problem", label: "problem" },
  { id: "scratchpad", label: "scratchpad" },
  { id: "trace", label: "trace" },
];

export function EditorPane({
  problem,
  isPending,
  activeTab,
  onTabChange,
  isTraceLocked,
  scratchMarkers,
  onSetMarker,
  onResetMarkers,
  onInsertChecklist,
  onApplyCustomProblem,
  onGenerateNewProblem,
  onCopied,
  onCopyError,
}: {
  problem: PracticeProblem;
  isPending: boolean;
  activeTab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  isTraceLocked: boolean;
  scratchMarkers: Record<number, ScratchMarker | undefined>;
  onSetMarker: (index: number, marker: ScratchMarker | null) => void;
  onResetMarkers: () => void;
  onInsertChecklist: () => void;
  onApplyCustomProblem: (nextProblem: PracticeProblem) => void;
  onGenerateNewProblem: () => void;
  onCopied: (msg: string) => void;
  onCopyError: () => void;
}) {
  const [mobileExpanded, setMobileExpanded] = useState(true);
  const [hoveredCell, setHoveredCell] = useState<number | null>(null);
  const [selectedTool, setSelectedTool] = useState<ScratchMarker>("low");

  const [isEditingProblem, setIsEditingProblem] = useState(false);
  const [arrayInput, setArrayInput] = useState(problem.array.join(", "));
  const [targetInput, setTargetInput] = useState(String(problem.target));
  const [editError, setEditError] = useState<string | null>(null);

  const tabRefs = useRef<Record<EditorTab, HTMLButtonElement | null>>({
    problem: null,
    scratchpad: null,
    trace: null,
  });
  const prefersReduced = useReducedMotion();

  const arr = problem.array;
  const target = problem.target;

  useEffect(() => {
    if (!isEditingProblem) {
      setArrayInput(problem.array.join(", "));
      setTargetInput(String(problem.target));
      setEditError(null);
    }
  }, [problem, isEditingProblem]);

  function openProblemEditor() {
    setArrayInput(problem.array.join(", "));
    setTargetInput(String(problem.target));
    setEditError(null);
    setIsEditingProblem(true);
  }

  function handleSaveProblem(e: React.FormEvent) {
    e.preventDefault();
    const rawTokens = arrayInput
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (rawTokens.length === 0) {
      setEditError("Enter 3 to 12 sorted integers separated by commas.");
      return;
    }

    const parsedArray: number[] = [];
    for (const tok of rawTokens) {
      if (!/^-?\d+$/.test(tok)) {
        setEditError(`"${tok}" is not a valid whole number.`);
        return;
      }
      parsedArray.push(Number.parseInt(tok, 10));
    }

    const trimmedTarget = targetInput.trim();
    if (!/^-?\d+$/.test(trimmedTarget)) {
      setEditError("Target must be a valid whole number.");
      return;
    }
    const parsedTarget = Number.parseInt(trimmedTarget, 10);

    const check = validatePracticeProblem(parsedArray, parsedTarget);
    if (!check.valid) {
      setEditError(check.error);
      return;
    }

    setEditError(null);
    setIsEditingProblem(false);
    onApplyCustomProblem(check.problem);
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + TABS.length) % TABS.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = TABS.length - 1;
    }

    if (nextIdx === null) {
      return;
    }

    e.preventDefault();
    const targetTab = TABS[nextIdx]!;
    tabRefs.current[targetTab.id]?.focus();
    if (!(targetTab.id === "trace" && isTraceLocked)) {
      onTabChange(targetTab.id);
    }
  }

  function handleScratchCellActivate(idx: number) {
    const existing = scratchMarkers[idx];
    if (existing === selectedTool) {
      onSetMarker(idx, null);
    } else {
      onSetMarker(idx, selectedTool);
    }
  }

  const gridClass =
    arr.length <= 9 ? "grid gap-1 sm:gap-1.5" : "grid grid-cols-6 gap-1 sm:grid-cols-12 sm:gap-1.5";
  const gridStyle =
    arr.length <= 9
      ? { gridTemplateColumns: `repeat(${arr.length}, minmax(0, 1fr))` }
      : undefined;

  return (
    <section
      aria-label="Practice Problem Workspace"
      className="sticky top-2 z-20 rounded-xl border border-[var(--border)] bg-[var(--panel)] lg:top-4"
    >
      {/* Mobile collapsible header summary */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Code2 className="h-4 w-4 shrink-0 text-[var(--cyan)]" aria-hidden="true" />
          <span className="truncate font-mono-tabular text-xs font-medium text-[var(--text)]">
            Find {target} in the array
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          aria-controls="editor-pane-body"
          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text)]"
        >
          <span>{mobileExpanded ? "Collapse" : "Expand"}</span>
          {mobileExpanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Editor body */}
      <div id="editor-pane-body" className={mobileExpanded ? "block" : "hidden lg:block"}>
        {/* Editor tab bar */}
        <div
          role="tablist"
          aria-label="Editor views"
          className="flex items-center gap-1 border-b border-[var(--border)] bg-[var(--bg)]/60 px-3 pt-2"
        >
          {TABS.map((tab, idx) => {
            const isSelected = activeTab === tab.id;
            const locked = tab.id === "trace" && isTraceLocked;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                aria-disabled={locked || undefined}
                title={locked ? "Unlocks when the run ends" : undefined}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => {
                  if (!locked) {
                    onTabChange(tab.id);
                  }
                }}
                className={`relative inline-flex min-h-[44px] items-center gap-1.5 rounded-t-lg px-3.5 py-2 font-mono-tabular text-xs font-medium transition-colors ${
                  locked
                    ? "cursor-not-allowed text-[var(--text-muted)] opacity-60"
                    : isSelected
                    ? "text-[var(--cyan)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {tab.id === "problem" ? (
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : tab.id === "scratchpad" ? (
                  <PencilRuler className="h-3.5 w-3.5" aria-hidden="true" />
                ) : locked ? (
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{tab.label}</span>
                {locked ? (
                  <span className="sr-only"> (Unlocks when the run ends)</span>
                ) : null}
                {isSelected && !locked ? (
                  <motion.span
                    layoutId={prefersReduced ? undefined : "editor-tab-underline"}
                    transition={{ duration: prefersReduced ? 0 : 0.18 }}
                    className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-[var(--cyan)]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
          {isTraceLocked ? (
            <span className="ml-auto hidden pr-2 text-[11px] text-[var(--text-muted)] sm:inline">
              Trace unlocks when the run ends
            </span>
          ) : null}
        </div>

        {/* Tab Panels */}
        <div className="p-4">
          <AnimatePresence mode="wait">
            {activeTab === "problem" ? (
              <motion.div
                key="problem"
                id="panel-problem"
                role="tabpanel"
                aria-labelledby="tab-problem"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: prefersReduced ? 0 : 0.15 }}
                className="space-y-4"
              >
                {/* Problem controls: Edit + New Problem */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-muted)]">
                    Customize array &amp; target or generate a fresh problem (starts a new run).
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        isEditingProblem ? setIsEditingProblem(false) : openProblemEditor()
                      }
                      disabled={isPending}
                      aria-expanded={isEditingProblem}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--cyan)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[var(--cyan)]" aria-hidden="true" />
                      <span>{isEditingProblem ? "Close Editor" : "Edit Problem"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingProblem(false);
                        onGenerateNewProblem();
                      }}
                      disabled={isPending}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--indigo-border)] bg-[var(--indigo-soft)] px-3 text-xs font-semibold text-[var(--indigo-text)] transition-colors hover:border-[var(--cyan-border)] hover:text-[var(--cyan)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>New Problem</span>
                    </button>
                  </div>
                </div>

                {/* Inline problem editor */}
                {isEditingProblem ? (
                  <form
                    onSubmit={handleSaveProblem}
                    aria-label="Edit practice problem"
                    className="space-y-3 rounded-xl border border-[var(--border-hover)] bg-[var(--bg)] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-[family-name:var(--font-heading)] text-xs font-semibold uppercase tracking-wider text-[var(--cyan)]">
                        Edit Practice Problem
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsEditingProblem(false)}
                        aria-label="Cancel editing practice problem"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="edit-array-input"
                        className="block text-xs font-medium text-[var(--text-muted)]"
                      >
                        Sorted Array (3–12 distinct ascending integers, comma-separated)
                      </label>
                      <input
                        id="edit-array-input"
                        type="text"
                        value={arrayInput}
                        onChange={(e) => setArrayInput(e.target.value)}
                        placeholder="e.g. 3, 8, 12, 17, 23, 31, 38, 42, 56"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 font-mono-tabular text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--cyan)]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="edit-target-input"
                        className="block text-xs font-medium text-[var(--text-muted)]"
                      >
                        Target Value (integer)
                      </label>
                      <input
                        id="edit-target-input"
                        type="text"
                        inputMode="numeric"
                        value={targetInput}
                        onChange={(e) => setTargetInput(e.target.value)}
                        placeholder="e.g. 31"
                        className="w-36 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 font-mono-tabular text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--cyan)]"
                      />
                    </div>

                    {editError ? (
                      <p role="alert" className="text-xs text-[var(--critical-text)]">
                        {editError}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={isPending}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[var(--cyan)] to-[var(--indigo-text)] px-3.5 text-xs font-semibold text-[var(--bg)] transition-transform hover:brightness-105 disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Apply Problem</span>
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setIsEditingProblem(false);
                          setEditError(null);
                          onApplyCustomProblem(DEFAULT_PRACTICE_PROBLEM);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset Default</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsEditingProblem(false)}
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-xs text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Faux editor chrome */}
                <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">
                  <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--panel)] px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[var(--critical)]/70" aria-hidden="true" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[var(--warning)]/70" aria-hidden="true" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[var(--verified)]/70" aria-hidden="true" />
                      <span className="ml-2 font-mono-tabular text-xs text-[var(--text-muted)]">
                        practice_problem.js
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                      0-indexed · sorted
                    </span>
                  </div>

                  {/* Code block with line numbers */}
                  <div className="overflow-x-auto p-3 font-mono-tabular text-xs leading-6 sm:text-[13px]">
                    <div className="grid grid-cols-[2rem_1fr] gap-x-3">
                      <span className="select-none text-right text-[var(--text-dim)]">01</span>
                      <div>
                        <Code variant="keyword">const</Code>{" "}
                        <Code variant="variable">arr</Code>{" "}
                        <Code variant="punctuation">=</Code>{" "}
                        <Code variant="punctuation">[</Code>
                        {arr.map((n, i) => (
                          <span key={i}>
                            <Code variant="number">{n}</Code>
                            {i < arr.length - 1 ? (
                              <Code variant="punctuation">, </Code>
                            ) : null}
                          </span>
                        ))}
                        <Code variant="punctuation">];</Code>
                      </div>

                      <span className="select-none text-right text-[var(--text-dim)]">02</span>
                      <div>
                        <Code variant="keyword">const</Code>{" "}
                        <Code variant="variable">target</Code>{" "}
                        <Code variant="punctuation">=</Code>{" "}
                        <Code variant="number">{target}</Code>
                        <Code variant="punctuation">;</Code>
                      </div>

                      <span className="select-none text-right text-[var(--text-dim)]">03</span>
                      <div />

                      <span className="select-none text-right text-[var(--text-dim)]">04</span>
                      <div>
                        <Code variant="comment">
                          {`// Explain how Binary Search locates target = ${target}:`}
                        </Code>
                      </div>

                      {CONCEPT_CARD.practiceProblem.taskItems.map((item, idx) => (
                        <div key={item} className="contents">
                          <span className="select-none text-right text-[var(--text-dim)]">
                            {String(idx + 5).padStart(2, "0")}
                          </span>
                          <div>
                            <Code variant="comment">{`// ${item}`}</Code>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Indexed cell row */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Indexed Array Cells (focus or hover to inspect)
                    </span>
                    <span
                      aria-live="polite"
                      className="min-h-[1rem] font-mono-tabular text-xs text-[var(--cyan)]"
                    >
                      {hoveredCell !== null && arr[hoveredCell] !== undefined
                        ? `index ${hoveredCell}, value ${arr[hoveredCell]}`
                        : `indices 0–${arr.length - 1}`}
                    </span>
                  </div>

                  <div
                    className={gridClass}
                    style={gridStyle}
                    role="list"
                    aria-label="Practice problem array cells"
                  >
                    {arr.map((value, idx) => (
                      <div key={idx} role="listitem" className="flex flex-col items-center gap-1">
                        <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                          {idx}
                        </span>
                        <button
                          type="button"
                          onMouseEnter={() => setHoveredCell(idx)}
                          onMouseLeave={() => setHoveredCell(null)}
                          onFocus={() => setHoveredCell(idx)}
                          onBlur={() => setHoveredCell(null)}
                          aria-label={`index ${idx}, value ${value}`}
                          title={`index ${idx}, value ${value}`}
                          className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-tabular text-xs font-semibold text-[var(--text)] transition-all hover:-translate-y-0.5 hover:border-[var(--border-hover)] hover:text-[var(--cyan)] focus-visible:border-[var(--cyan)] sm:text-sm"
                        >
                          {value}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : activeTab === "scratchpad" ? (
              <motion.div
                key="scratchpad"
                id="panel-scratchpad"
                role="tabpanel"
                aria-labelledby="tab-scratchpad"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: prefersReduced ? 0 : 0.15 }}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-[family-name:var(--font-heading)] text-sm font-semibold text-[var(--text)]">
                      Local Scratchpad
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Cosmetic only — mark cells while you trace. Nothing here is checked or submitted.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onResetMarkers}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset markers</span>
                  </button>
                </div>

                {/* Marker tool selector */}
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Choose pointer marker">
                  <span className="text-xs text-[var(--text-muted)]">Active marker:</span>
                  {(["low", "mid", "high"] as const).map((tool) => {
                    const active = selectedTool === tool;
                    const colorClass =
                      tool === "low"
                        ? "border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]"
                        : tool === "mid"
                        ? "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]"
                        : "border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)]";

                    return (
                      <button
                        key={tool}
                        type="button"
                        onClick={() => setSelectedTool(tool)}
                        aria-pressed={active}
                        className={`min-h-[44px] rounded-lg border px-3 font-mono-tabular text-xs font-semibold transition-colors ${
                          active
                            ? colorClass
                            : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text)]"
                        }`}
                      >
                        {tool.toUpperCase()}
                      </button>
                    );
                  })}
                </div>

                {/* Interactive cells */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                  <div className={gridClass} style={gridStyle}>
                    {arr.map((value, idx) => {
                      const marker = scratchMarkers[idx];
                      const markerBadgeClass =
                        marker === "low"
                          ? "border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]"
                          : marker === "mid"
                          ? "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]"
                          : marker === "high"
                          ? "border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)]"
                          : "";

                      return (
                        <div key={idx} className="flex flex-col items-center gap-1">
                          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                            {idx}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleScratchCellActivate(idx)}
                            aria-label={`Mark index ${idx} (value ${value}) as ${selectedTool}${marker ? `, currently marked ${marker}` : ""}`}
                            className={`flex min-h-[44px] w-full items-center justify-center rounded-lg border font-mono-tabular text-xs font-semibold transition-colors sm:text-sm ${
                              marker
                                ? markerBadgeClass
                                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border-hover)]"
                            }`}
                          >
                            {value}
                          </button>
                          <div className="min-h-[20px]">
                            {marker ? (
                              <motion.span
                                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: prefersReduced ? 0 : 0.14 }}
                                className={`inline-block rounded border px-1 font-mono-tabular text-[10px] font-semibold uppercase ${markerBadgeClass}`}
                              >
                                {marker}
                              </motion.span>
                            ) : (
                              <span className="font-mono-tabular text-[10px] text-[var(--text-dim)]">
                                —
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Insert answer checklist */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                  <span className="text-xs text-[var(--text-muted)]">
                    Need structure in your reply? Insert the 5 task headings into the composer.
                  </span>
                  <button
                    type="button"
                    onClick={onInsertChecklist}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--cyan-border)] bg-[var(--cyan-soft)] px-3 text-xs font-semibold text-[var(--cyan)] transition-colors hover:border-[var(--cyan)]"
                  >
                    <ListPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Insert answer checklist</span>
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="trace"
                id="panel-trace"
                role="tabpanel"
                aria-labelledby="tab-trace"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: prefersReduced ? 0 : 0.15 }}
              >
                {isTraceLocked ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-8 text-center">
                    <Lock className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
                    <p className="text-sm font-medium text-[var(--text)]">
                      Solution Replay Locked
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Unlocks when the run ends.
                    </p>
                  </div>
                ) : (
                  <SolutionReplay
                    problem={problem}
                    onCopied={onCopied}
                    onCopyError={onCopyError}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
