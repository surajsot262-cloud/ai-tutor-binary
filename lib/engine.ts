import {
  DEFAULT_PRACTICE_PROBLEM,
  NEXT_STEP_BY_GAP,
  type ObservedGap,
  type PracticeProblem,
} from "./conceptCard";
import {
  detectInjection,
  isEffectivelyEmpty,
  verifyCorrectness,
} from "./guards";
import type {
  EndedBy,
  EngineAction,
  EvaluationResult,
  Intent,
  MasteryLabel,
  RunState,
  RunSummary,
  TutorMessagePayload,
  TutorMessageType,
} from "./types";

export class RunEndedError extends Error {
  constructor(message = "This run has already ended. Start a new run to continue.") {
    super(message);
    this.name = "RunEndedError";
  }
}

export interface EngineTransition {
  engineAction: EngineAction;
  effectiveIntent: Intent;
  nextState: RunState;
  messageType: TutorMessageType;
  observedGapForResponse: ObservedGap | null;
}

export function createInitialState(
  runId: string,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): RunState {
  return {
    runId,
    problem: { array: [...problem.array], target: problem.target },
    turn: 0,
    hintsGiven: 0,
    clarificationUsed: false,
    status: "active",
    endedBy: null,
    observedGap: null,
    label: null,
    history: [],
    lastTurn: null,
  };
}

export function createWelcomeMessage(
  runId: string,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): TutorMessagePayload {
  return {
    id: `${runId}-welcome`,
    type: "welcome",
    turn: 0,
    text: `Walk me through how Binary Search checks for ${problem.target} in the sorted array on the left. Include your initial low/high, each mid and array[mid], how low/high update, the final index (or -1 if absent), and how many middle elements are inspected.`,
  };
}

export function decideTurnTransition(params: {
  state: RunState;
  actionInput: "message" | "show_solution";
  learnerMessage: string;
  evaluation: EvaluationResult | null;
}): EngineTransition {
  const { state, actionInput, learnerMessage, evaluation } = params;

  if (state.status === "ended" || state.turn >= 3) {
    throw new RunEndedError();
  }

  const nextTurn = state.turn + 1;

  // Determine effective intent deterministically
  let effectiveIntent: Intent;
  if (actionInput === "show_solution") {
    effectiveIntent = "show_solution_request";
  } else if (isEffectivelyEmpty(learnerMessage)) {
    effectiveIntent = "empty";
  } else if (detectInjection(learnerMessage)) {
    effectiveIntent = "injection";
  } else if (evaluation) {
    if (evaluation.intent === "correct_answer") {
      effectiveIntent = verifyCorrectness(evaluation, learnerMessage, state.problem)
        ? "correct_answer"
        : "partial_or_incorrect";
    } else {
      effectiveIntent = evaluation.intent;
    }
  } else {
    effectiveIntent = "partial_or_incorrect";
  }

  let engineAction: EngineAction;
  let nextHintsGiven = state.hintsGiven;
  let nextClarificationUsed = state.clarificationUsed;
  let nextStatus: "active" | "ended" = "active";
  let nextEndedBy: EndedBy = null;
  let nextLabel: MasteryLabel | null = null;
  let nextObservedGap: ObservedGap | null = state.observedGap;

  // 1. Show Solution button or explicit plain request
  if (effectiveIntent === "show_solution_request") {
    engineAction = "reveal";
    nextStatus = "ended";
    nextEndedBy = "solution_request";
    nextLabel = "Getting Started";
    nextObservedGap = state.observedGap ?? "wrong_mid_calc";
  }
  // 2. Verified correct answer
  else if (effectiveIntent === "correct_answer") {
    engineAction = "summary";
    nextStatus = "ended";
    nextEndedBy = "correct";
    nextLabel = state.hintsGiven === 0 ? "Demonstrated Understanding" : "Developing";
    nextObservedGap = "none";
  }
  // 3. Off-topic / empty / injection
  else if (
    effectiveIntent === "off_topic" ||
    effectiveIntent === "empty" ||
    effectiveIntent === "injection"
  ) {
    if (nextTurn >= 3) {
      engineAction = "reveal";
      nextStatus = "ended";
      nextEndedBy = "exhausted";
      nextLabel = "Getting Started";
      nextObservedGap = state.observedGap ?? "wrong_mid_calc";
    } else {
      engineAction = "redirect";
    }
  }
  // 4. Clarification (only on turn 1 and once per run)
  else if (
    effectiveIntent === "needs_clarification" &&
    nextTurn === 1 &&
    !state.clarificationUsed
  ) {
    engineAction = "clarify";
    nextClarificationUsed = true;
  }
  // 5. Partial/incorrect, asks_for_help, or ineligible needs_clarification
  else {
    const inferredGap = evaluation?.misconception ?? null;
    if (inferredGap) {
      nextObservedGap = inferredGap;
    } else if (!nextObservedGap) {
      nextObservedGap = state.hintsGiven === 0 ? "wrong_mid_calc" : "boundary_update";
    }

    if (nextTurn >= 3) {
      engineAction = "reveal";
      nextStatus = "ended";
      nextEndedBy = "exhausted";
      nextLabel = "Getting Started";
    } else if (state.hintsGiven === 0) {
      engineAction = "hint1";
      nextHintsGiven = 1;
    } else if (state.hintsGiven === 1 && !state.clarificationUsed) {
      engineAction = "hint2";
      nextHintsGiven = 2;
    } else {
      engineAction = "reveal";
      nextStatus = "ended";
      nextEndedBy = "exhausted";
      nextLabel = "Getting Started";
    }
  }

  const messageTypeMap: Record<EngineAction, TutorMessageType> = {
    clarify: "clarify",
    hint1: "hint1",
    hint2: "hint2",
    redirect: "redirect",
    reveal: "solution",
    summary: "summary",
  };

  const nextState: RunState = {
    runId: state.runId,
    problem: state.problem,
    turn: nextTurn,
    hintsGiven: nextHintsGiven,
    clarificationUsed: nextClarificationUsed,
    status: nextStatus,
    endedBy: nextEndedBy,
    observedGap: nextObservedGap,
    label: nextLabel,
    history: state.history,
    lastTurn: state.lastTurn,
  };

  return {
    engineAction,
    effectiveIntent,
    nextState,
    messageType: messageTypeMap[engineAction],
    observedGapForResponse: nextObservedGap,
  };
}

export function buildRunSummary(params: {
  state: RunState;
  reason: string;
}): RunSummary {
  const { state, reason } = params;
  const label: MasteryLabel = state.label ?? "Getting Started";
  const gap: ObservedGap =
    state.endedBy === "correct" ? "none" : state.observedGap ?? "wrong_mid_calc";

  return {
    label,
    reason,
    nextStep: NEXT_STEP_BY_GAP[gap],
    observedGap: gap,
    showWorkedSolution: state.endedBy !== "correct",
  };
}

export function finalizeStateWithTurn(params: {
  transition: EngineTransition;
  turnId: string;
  learnerMessage: string;
  actionInput: "message" | "show_solution";
  tutorMessage: TutorMessagePayload;
  summary?: RunSummary;
}): RunState {
  const { transition, turnId, learnerMessage, actionInput, tutorMessage, summary } = params;

  const learnerEntryText =
    actionInput === "show_solution"
      ? "[Clicked Show Solution]"
      : learnerMessage.trim() || "[Empty message]";

  const updatedHistory = [
    ...transition.nextState.history,
    { role: "learner" as const, text: learnerEntryText },
    { role: "tutor" as const, text: tutorMessage.text, type: tutorMessage.type },
  ].slice(-8);

  return {
    ...transition.nextState,
    history: updatedHistory,
    lastTurn: {
      turnId,
      tutorMessage,
      summary,
    },
  };
}
