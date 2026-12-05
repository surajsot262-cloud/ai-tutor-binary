"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Compass,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Shuffle,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import {
  BUDDY_DOUBT_CHIPS,
  type BuddyApiResponse,
  type BuddyLanguage,
  type BuddyTab,
  type BuddyUsage,
  type SimplicityLevel,
} from "@/lib/buddyTypes";
import { CopyButton } from "./CopyButton";
import { SolutionReplay } from "./SolutionReplay";

const BUDDY_TABS: readonly { id: BuddyTab; label: string }[] = [
  { id: "explain", label: "Explain simply" },
  { id: "example", label: "Similar example" },
  { id: "mistakes", label: "Common mistakes" },
  { id: "doubts", label: "My doubts" },
];

const LANGUAGES: readonly { id: BuddyLanguage; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "hinglish", label: "Hinglish" },
];

export function TutorBuddyDrawer({
  open,
  onClose,
  activeTab,
  onTabChange,
  language,
  onLanguageChange,
  simplicityLevel,
  onMakeSimpler,
  targetType,
  onTargetTypeChange,
  onTryAnotherExample,
  doubtInput,
  onDoubtInputChange,
  onAskDoubt,
  currentResponse,
  usage,
  isLoading,
  errorMessage,
  onCopied,
  onCopyError,
}: {
  open: boolean;
  onClose: () => void;
  activeTab: BuddyTab;
  onTabChange: (tab: BuddyTab) => void;
  language: BuddyLanguage;
  onLanguageChange: (lang: BuddyLanguage) => void;
  simplicityLevel: SimplicityLevel;
  onMakeSimpler: () => void;
  targetType: "present" | "absent";
  onTargetTypeChange: (t: "present" | "absent") => void;
  onTryAnotherExample: () => void;
  doubtInput: string;
  onDoubtInputChange: (val: string) => void;
  onAskDoubt: (questionText: string) => void;
  currentResponse: BuddyApiResponse | null;
  usage: BuddyUsage;
  isLoading: boolean;
  errorMessage: string | null;
  onCopied: (msg: string) => void;
  onCopyError: () => void;
}) {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const tabRefs = useRef<Record<BuddyTab, HTMLButtonElement | null>>({
    explain: null,
    example: null,
    mistakes: null,
    doubts: null,
  });
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocused = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === "Tab" && drawerRef.current) {
        const focusableSelector =
          'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
        const nodes = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(focusableSelector)
        ).filter((el) => el.offsetParent !== null);

        if (nodes.length === 0) {
          return;
        }
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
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
      previouslyFocused?.focus?.();
    };
  }, [open]);

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % BUDDY_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + BUDDY_TABS.length) % BUDDY_TABS.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = BUDDY_TABS.length - 1;
    }

    if (nextIdx === null) {
      return;
    }
    e.preventDefault();
    const target = BUDDY_TABS[nextIdx]!;
    tabRefs.current[target.id]?.focus();
    onTabChange(target.id);
  }

  const examplesRemaining = Math.max(0, usage.maxExamples - usage.examplesUsed);
  const doubtsRemaining = Math.max(0, usage.maxDoubts - usage.doubtsUsed);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--bg)]/75 backdrop-blur-xs"
            aria-hidden="true"
          />

          {/* Side drawer on desktop / bottom sheet on mobile */}
          <motion.div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="buddy-drawer-title"
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, x: 24, y: 16 }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, x: 24, y: 16 }
            }
            transition={{ duration: prefersReduced ? 0 : 0.2 }}
            className="relative z-10 flex h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--border-hover)] bg-[var(--panel)] shadow-2xl sm:h-full sm:w-[min(94vw,40rem)] sm:rounded-none sm:border-l sm:border-t-0"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/80 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="buddy-drawer-title"
                    className="font-[family-name:var(--font-heading)] text-base font-bold text-[var(--text)]"
                  >
                    Tutor Buddy
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Simple explanations &amp; extra worked examples (fairness-locked during active runs)
                  </p>
                </div>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close Tutor Buddy"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Controls bar: Language + Make it simpler */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2.5">
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="Explanation language"
              >
                {LANGUAGES.map((lang) => {
                  const active = language === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => onLanguageChange(lang.id)}
                      aria-pressed={active}
                      className={`min-h-[44px] rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text)]"
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onMakeSimpler}
                disabled={isLoading}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-45 ${
                  simplicityLevel === 2
                    ? "border-[var(--verified-border)] bg-[var(--verified-soft)] text-[var(--verified-text)]"
                    : "border-[var(--indigo-border)] bg-[var(--indigo-soft)] text-[var(--indigo-text)] hover:border-[var(--cyan-border)] hover:text-[var(--cyan)]"
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{simplicityLevel === 2 ? "Extra Simple On" : "Make it simpler"}</span>
              </button>
            </div>

            {/* Editor-style tabs */}
            <div
              role="tablist"
              aria-label="Tutor Buddy sections"
              className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] bg-[var(--bg)]/60 px-3 pt-2"
            >
              {BUDDY_TABS.map((tab, idx) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    id={`buddy-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls={`buddy-panel-${tab.id}`}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    onClick={() => onTabChange(tab.id)}
                    className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-t-lg px-3 py-2 font-mono-tabular text-xs font-medium transition-colors ${
                      selected
                        ? "text-[var(--cyan)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {tab.id === "explain" ? (
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : tab.id === "example" ? (
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : tab.id === "mistakes" ? (
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{tab.label}</span>
                    {selected ? (
                      <motion.span
                        layoutId={prefersReduced ? undefined : "buddy-tab-underline"}
                        transition={{ duration: prefersReduced ? 0 : 0.16 }}
                        className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-[var(--cyan)]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Offline simple mode banner */}
            {currentResponse?.fallbackMode ? (
              <div
                role="status"
                aria-live="polite"
                className="border-b border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-2 text-xs text-[var(--warning-text)]"
              >
                <strong>Offline simple mode:</strong> Using deterministic Concept Card explanations and code-computed traces.
              </div>
            ) : null}

            {/* Body */}
            <div
              id={`buddy-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`buddy-tab-${activeTab}`}
              className="flex-1 space-y-4 overflow-y-auto p-4"
            >
              {/* Tab-specific controls */}
              {activeTab === "example" ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Example target type">
                    <button
                      type="button"
                      onClick={() => onTargetTypeChange("present")}
                      disabled={isLoading}
                      aria-pressed={targetType === "present"}
                      className={`min-h-[44px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                        targetType === "present"
                          ? "border-[var(--cyan-border)] bg-[var(--cyan-soft)] text-[var(--cyan)]"
                          : "border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:border-[var(--border-hover)]"
                      }`}
                    >
                      Target in array
                    </button>
                    <button
                      type="button"
                      onClick={() => onTargetTypeChange("absent")}
                      disabled={isLoading}
                      aria-pressed={targetType === "absent"}
                      className={`min-h-[44px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                        targetType === "absent"
                          ? "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]"
                          : "border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:border-[var(--border-hover)]"
                      }`}
                    >
                      Target not in array
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onTryAnotherExample}
                    disabled={isLoading || examplesRemaining === 0}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--indigo-border)] bg-[var(--indigo-soft)] px-3 text-xs font-semibold text-[var(--indigo-text)] transition-colors hover:border-[var(--cyan-border)] hover:text-[var(--cyan)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Try another example ({examplesRemaining} left)
                    </span>
                  </button>
                </div>
              ) : null}

              {activeTab === "doubts" ? (
                <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text)]">
                      Tap a common doubt or ask your own
                    </span>
                    <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {usage.doubtsUsed}/{usage.maxDoubts} used
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {BUDDY_DOUBT_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => onAskDoubt(chip)}
                        disabled={isLoading || doubtsRemaining === 0}
                        className="min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left text-xs text-[var(--text)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--cyan)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (doubtInput.trim().length > 0) {
                        onAskDoubt(doubtInput.trim());
                      }
                    }}
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="buddy-doubt-input"
                        className="text-xs text-[var(--text-muted)]"
                      >
                        Your Binary Search question
                      </label>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                        {doubtInput.length}/300
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="buddy-doubt-input"
                        type="text"
                        maxLength={300}
                        value={doubtInput}
                        onChange={(e) => onDoubtInputChange(e.target.value.slice(0, 300))}
                        disabled={isLoading || doubtsRemaining === 0}
                        placeholder={
                          doubtsRemaining === 0
                            ? "3/3 questions used for this run"
                            : "Ask anything about Binary Search..."
                        }
                        className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--cyan)] disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={
                          isLoading ||
                          doubtsRemaining === 0 ||
                          doubtInput.trim().length === 0
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--cyan)] to-[var(--indigo-text)] px-4 text-xs font-semibold text-[var(--bg)] transition-transform hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ask Buddy</span>
                      </button>
                    </div>
                  </form>
                </div>
              ) : null}

              {/* Error state */}
              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--critical-border)] bg-[var(--critical-soft)] p-3 text-xs text-[var(--critical-text)]"
                >
                  {errorMessage}
                </div>
              ) : null}

              {/* Loading skeleton */}
              {isLoading ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="space-y-3 rounded-xl border border-[var(--border)] border-l-4 border-l-[var(--cyan)] bg-[var(--bg)] p-4"
                >
                  <div className="flex items-center gap-2 text-xs text-[var(--cyan)]">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span className="font-mono-tabular">Tutor Buddy is thinking...</span>
                  </div>
                  <div className="skeleton-shimmer h-3 w-3/4 rounded" />
                  <div className="skeleton-shimmer h-3 w-full rounded" />
                  <div className="skeleton-shimmer h-3 w-5/6 rounded" />
                </div>
              ) : null}

              {/* Example stepper when on Similar example tab */}
              {!isLoading && activeTab === "example" && currentResponse?.example ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--cyan)]">
                      arr = [{currentResponse.example.array.join(", ")}] · target ={" "}
                      {currentResponse.example.target}
                    </span>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-mono-tabular text-[11px] text-[var(--text-muted)]">
                      {currentResponse.example.result >= 0
                        ? `result: index ${currentResponse.example.result}`
                        : "result: -1 (absent)"}
                    </span>
                  </div>
                  <SolutionReplay
                    problem={{
                      array: currentResponse.example.array,
                      target: currentResponse.example.target,
                    }}
                    title="Example Replay"
                    onCopied={onCopied}
                    onCopyError={onCopyError}
                  />
                </div>
              ) : null}

              {/* Structured diagnostic cards */}
              {!isLoading && currentResponse ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-[family-name:var(--font-heading)] text-sm font-semibold text-[var(--text)]">
                      {currentResponse.content.title}
                    </h3>
                    <CopyButton
                      text={[
                        currentResponse.content.title,
                        ...currentResponse.content.sections.map(
                          (s) => `${s.heading}\n${s.text}`
                        ),
                      ].join("\n\n")}
                      label="Copy all"
                      ariaLabel="Copy entire Tutor Buddy explanation"
                      onCopied={onCopied}
                      onCopyError={onCopyError}
                    />
                  </div>

                  {currentResponse.content.sections.map((section, idx) => (
                    <article
                      key={`${section.heading}-${idx}`}
                      className={`rounded-xl border border-[var(--border)] border-l-4 ${
                        currentResponse.refused
                          ? "border-l-[var(--warning)]"
                          : activeTab === "mistakes"
                          ? "border-l-[var(--warning)]"
                          : "border-l-[var(--cyan)]"
                      } bg-[var(--bg)] p-3.5 transition-colors hover:border-[var(--border-hover)]`}
                    >
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)]">
                            BUDDY-{String(idx + 1).padStart(2, "0")}
                          </span>
                          <h4 className="text-xs font-semibold text-[var(--cyan)]">
                            {section.heading}
                          </h4>
                        </div>
                        <CopyButton
                          text={`${section.heading}: ${section.text}`}
                          label="Copy"
                          ariaLabel={`Copy section ${section.heading}`}
                          onCopied={onCopied}
                          onCopyError={onCopyError}
                          className="!min-h-[36px] !min-w-[36px] !px-2 !py-1"
                        />
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--text)]">
                        {section.text}
                      </p>
                    </article>
                  ))}

                  {/* Monospace glossary terms */}
                  {currentResponse.content.glossary.length > 0 ? (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--indigo-text)]">
                          Key Terms
                        </span>
                        <CopyButton
                          text={currentResponse.content.glossary
                            .map((g) => `${g.term}: ${g.meaning}`)
                            .join("\n")}
                          label="Copy"
                          ariaLabel="Copy glossary terms"
                          onCopied={onCopied}
                          onCopyError={onCopyError}
                          className="!min-h-[36px] !min-w-[36px] !px-2 !py-1"
                        />
                      </div>
                      <dl className="space-y-2">
                        {currentResponse.content.glossary.map((item) => (
                          <div
                            key={item.term}
                            className="flex flex-wrap items-baseline gap-2 text-xs"
                          >
                            <dt className="rounded border border-[var(--cyan-border)] bg-[var(--cyan-soft)] px-2 py-0.5 font-mono-tabular font-semibold text-[var(--cyan)]">
                              {item.term}
                            </dt>
                            <dd className="text-[var(--text-muted)]">{item.meaning}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
