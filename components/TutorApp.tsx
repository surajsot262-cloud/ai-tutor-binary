"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CONCEPT_CARD, type PracticeProblem } from "@/lib/conceptCard";
import type {
  RunSummary,
  StartApiResponse,
  TurnApiResponse,
  UIState,
} from "@/lib/types";
import { EditorPane, type EditorTab, type ScratchMarker } from "./EditorPane";
import { StatusBar } from "./StatusBar";
import { ToastViewport, type ToastItem } from "./ToastViewport";
import { TopBar } from "./TopBar";
import {
  TutorConsole,
  tutorMessageToEntry,
  type ConsoleEntry,
} from "./TutorConsole";

interface PendingPayload {
  entryId: string;
  turnId: string;
  message: string;
  action: "message" | "show_solution";
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function TutorApp({ initialStart }: { initialStart: StartApiResponse }) {
  const [token, setToken] = useState<string>(initialStart.token);
  const [uiState, setUiState] = useState<UIState>(initialStart.uiState);
  const [entries, setEntries] = useState<ConsoleEntry[]>([
    tutorMessageToEntry(initialStart.welcomeMessage),
  ]);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [fallbackMode, setFallbackMode] = useState<boolean>(false);
  const [showRefreshNotice, setShowRefreshNotice] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<EditorTab>("problem");
  const [scratchMarkers, setScratchMarkers] = useState<
    Record<number, ScratchMarker | undefined>
  >({});
  const [composerText, setComposerText] = useState<string>("");
  const [isPending, setIsPending] = useState<boolean>(false);
  const [failedSubmissions, setFailedSubmissions] = useState<
    Record<string, PendingPayload>
  >({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAllToasts = useCallback(() => {
    for (const timer of toastTimersRef.current.values()) {
      clearTimeout(timer);
    }
    toastTimersRef.current.clear();
    setToasts([]);
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = generateId();
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      const timer = setTimeout(() => {
        dismissToast(id);
      }, 3500);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  async function submitTurn(payload: {
    message: string;
    action: "message" | "show_solution";
    existingRetryEntryId?: string;
    existingTurnId?: string;
  }) {
    if (isPending || uiState.status === "ended") {
      return;
    }

    const turnId = payload.existingTurnId ?? generateId();
    const entryId = payload.existingRetryEntryId ?? `learner-${turnId}`;
    const displayText =
      payload.action === "show_solution"
        ? "Show Solution"
        : payload.message.trim() || "[Empty message]";

    setIsPending(true);

    if (payload.existingRetryEntryId) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === entryId ? { ...e, optimistic: true, failedError: undefined } : e
        )
      );
      setFailedSubmissions((prev) => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
    } else {
      setEntries((prev) => [
        ...prev,
        {
          id: entryId,
          sender: "learner",
          text: displayText,
          optimistic: true,
        },
      ]);
      if (payload.action === "message") {
        setComposerText("");
      }
    }

    try {
      const res = await fetch("/api/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          turnId,
          message: payload.message,
          action: payload.action,
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Request failed (${res.status})`);
      }

      const data = (await res.json()) as TurnApiResponse;
      setToken(data.token);
      setUiState(data.uiState);
      if (data.fallbackMode) {
        setFallbackMode(true);
      }
      if (data.summary) {
        setSummary(data.summary);
      }

      setEntries((prev) => [
        ...prev.map((e) => (e.id === entryId ? { ...e, optimistic: false } : e)),
        tutorMessageToEntry(data.tutorMessage),
      ]);

      if (data.uiState.status === "active") {
        requestAnimationFrame(() => {
          composerRef.current?.focus();
        });
      }
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : "Network error. No turn was consumed.";
      setEntries((prev) =>
        prev.map((e) =>
          e.id === entryId
            ? { ...e, optimistic: false, failedError: errorMsg }
            : e
        )
      );
      setFailedSubmissions((prev) => ({
        ...prev,
        [entryId]: {
          entryId,
          turnId,
          message: payload.message,
          action: payload.action,
        },
      }));
      pushToast("Could not reach tutor. No turn was consumed.", "error");
    } finally {
      setIsPending(false);
    }
  }

  function handleRetryFailed(entryId: string) {
    const failed = failedSubmissions[entryId];
    if (!failed) {
      return;
    }
    void submitTurn({
      message: failed.message,
      action: failed.action,
      existingRetryEntryId: failed.entryId,
      existingTurnId: failed.turnId,
    });
  }

  async function startRunWithOptions(options?: {
    mode?: "new" | "custom" | "retry";
    problem?: PracticeProblem;
  }) {
    if (isPending) {
      return;
    }
    setIsPending(true);
    try {
      const requestBody =
        options?.mode === "new"
          ? { mode: "new", currentProblem: uiState.problem }
          : { problem: options?.problem ?? uiState.problem };

      const res = await fetch("/api/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || "Could not start a new run.");
      }
      const data = (await res.json()) as StartApiResponse;
      setToken(data.token);
      setUiState(data.uiState);
      setEntries([tutorMessageToEntry(data.welcomeMessage)]);
      setSummary(null);
      setFallbackMode(false);
      setComposerText("");
      setScratchMarkers({});
      setActiveTab("problem");
      setFailedSubmissions({});
      dismissAllToasts();

      const toastText =
        options?.mode === "new"
          ? "New practice problem generated"
          : options?.mode === "custom"
          ? "Practice problem updated — fresh run started"
          : "Fresh run started";
      pushToast(toastText, "success");

      requestAnimationFrame(() => {
        composerRef.current?.focus();
      });
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to start a new run. Please try again.",
        "error"
      );
    } finally {
      setIsPending(false);
    }
  }

  function handleSetMarker(index: number, marker: ScratchMarker | null) {
    setScratchMarkers((prev) => {
      const next = { ...prev };
      if (marker === null) {
        delete next[index];
      } else {
        next[index] = marker;
      }
      return next;
    });
  }

  function handleInsertChecklist() {
    const checklistText = CONCEPT_CARD.practiceProblem.taskItems
      .map((item) => `${item}: `)
      .join("\n");
    setComposerText((prev) => {
      const trimmed = prev.trim();
      const combined = trimmed ? `${trimmed}\n\n${checklistText}` : checklistText;
      return combined.slice(0, 1000);
    });
    pushToast("Answer checklist added to composer", "info");
  }

  const isTraceLocked = uiState.status !== "ended";

  return (
    <div className="flex min-h-screen flex-col pb-14">
      <TopBar
        fallbackMode={fallbackMode}
        showRefreshNotice={showRefreshNotice}
        onDismissRefreshNotice={() => setShowRefreshNotice(false)}
      />

      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-start gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        <aside aria-label="Practice Problem Workspace" className="lg:col-span-5">
          <EditorPane
            problem={uiState.problem}
            isPending={isPending}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            isTraceLocked={isTraceLocked}
            scratchMarkers={scratchMarkers}
            onSetMarker={handleSetMarker}
            onResetMarkers={() => setScratchMarkers({})}
            onInsertChecklist={handleInsertChecklist}
            onApplyCustomProblem={(nextProblem) =>
              void startRunWithOptions({ mode: "custom", problem: nextProblem })
            }
            onGenerateNewProblem={() =>
              void startRunWithOptions({ mode: "new" })
            }
            onCopied={(msg) => pushToast(msg, "success")}
            onCopyError={() =>
              pushToast("Copy failed. Please copy the text manually.", "error")
            }
          />
        </aside>

        <main aria-label="Tutor Console" className="lg:col-span-7">
          <TutorConsole
            entries={entries}
            uiState={uiState}
            summary={summary}
            composerText={composerText}
            onComposerChange={setComposerText}
            composerRef={composerRef}
            isPending={isPending}
            onSubmitMessage={() =>
              void submitTurn({ message: composerText, action: "message" })
            }
            onShowSolution={() =>
              void submitTurn({ message: "", action: "show_solution" })
            }
            onRetryFailed={handleRetryFailed}
            onStartNewRun={() => void startRunWithOptions({ mode: "retry" })}
            onOpenTraceReplay={() => setActiveTab("trace")}
            onCopied={(msg) => pushToast(msg, "success")}
            onCopyError={() =>
              pushToast("Copy failed. Please copy the text manually.", "error")
            }
          />
        </main>
      </div>

      <ToastViewport
        toasts={toasts}
        onDismiss={dismissToast}
        onDismissAll={dismissAllToasts}
      />

      <StatusBar uiState={uiState} />
    </div>
  );
}
