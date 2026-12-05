import crypto from "node:crypto";
import { z } from "zod";
import {
  evaluateLearnerMessage,
  generateTutorResponse,
  type AiProvider,
} from "./ai";
import {
  DEFAULT_PRACTICE_PROBLEM,
  generateNewPracticeProblem,
  validatePracticeProblem,
  type PracticeProblem,
} from "./conceptCard";
import {
  RunEndedError,
  buildRunSummary,
  createInitialState,
  createWelcomeMessage,
  decideTurnTransition,
  finalizeStateWithTurn,
} from "./engine";
import { InvalidTokenError, signState, toUIState, verifyStateToken } from "./state";
import type {
  EvaluationResult,
  RunState,
  RunSummary,
  StartApiResponse,
  TurnApiResponse,
  TutorMessagePayload,
} from "./types";

const StartProblemSchema = z.object({
  array: z.array(z.number()).min(3).max(12),
  target: z.number(),
});

export const StartRequestSchema = z
  .object({
    mode: z.enum(["default", "new", "custom"]).optional(),
    problem: StartProblemSchema.optional(),
    currentProblem: StartProblemSchema.optional(),
  })
  .optional();

export const TurnRequestSchema = z.object({
  token: z.string().min(1, "Missing state token"),
  turnId: z.string().min(1, "Missing turnId").max(128),
  message: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().max(1000, "Message must be 1,000 characters or fewer")),
  action: z.enum(["message", "show_solution"]),
});

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

// Best-effort transient deduplication for simultaneous double-clicks on warm instances
const inflightOrRecentTurns = new Map<string, Promise<TurnApiResponse>>();

function setCachedTurnPromise(key: string, promise: Promise<TurnApiResponse>): void {
  if (inflightOrRecentTurns.size > 500) {
    const firstKey = inflightOrRecentTurns.keys().next().value;
    if (firstKey) {
      inflightOrRecentTurns.delete(firstKey);
    }
  }
  inflightOrRecentTurns.set(key, promise);
}

export function clearTurnDedupForTesting(): void {
  inflightOrRecentTurns.clear();
}

export function handleStartRun(rawBody?: unknown): StartApiResponse {
  let problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM;

  if (rawBody !== undefined && rawBody !== null) {
    const parsed = StartRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid start payload";
      throw new ValidationError(firstIssue);
    }

    const data = parsed.data;
    if (data?.problem) {
      const check = validatePracticeProblem(data.problem.array, data.problem.target);
      if (!check.valid) {
        throw new ValidationError(check.error);
      }
      problem = check.problem;
    } else if (data?.mode === "new") {
      problem = generateNewPracticeProblem(data.currentProblem);
    }
  }

  const runId = crypto.randomUUID();
  const state = createInitialState(runId, problem);
  const token = signState(state);
  const welcomeMessage = createWelcomeMessage(runId, problem);

  return {
    token,
    uiState: toUIState(state),
    welcomeMessage,
  };
}

function buildRevealSummaryReason(params: {
  state: RunState;
  evaluation: EvaluationResult | null;
}): string {
  const { state, evaluation } = params;
  if (state.endedBy === "solution_request") {
    return "You chose to view the worked solution before finishing the full Binary Search trace.";
  }

  const evidenceNote = evaluation?.evidence?.trim();
  if (evidenceNote && evidenceNote.length > 0 && !/empty/i.test(evidenceNote)) {
    return `After 3 turns, the complete Binary Search trace was not yet demonstrated (${evidenceNote.replace(/\.$/, "")}), so the worked solution was revealed.`;
  }

  return "After 3 turns, the complete Binary Search trace was not yet demonstrated, so the worked solution was revealed.";
}

export async function handleTurnRequest(
  rawBody: unknown,
  options?: { provider?: AiProvider | null }
): Promise<TurnApiResponse> {
  const parsed = TurnRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid request payload";
    throw new ValidationError(firstIssue);
  }

  const { token, turnId, message, action } = parsed.data;
  const state = verifyStateToken(token);

  // Idempotent retry if client sends updated token with same turnId
  if (state.lastTurn && state.lastTurn.turnId === turnId) {
    return {
      token,
      tutorMessage: state.lastTurn.tutorMessage,
      uiState: toUIState(state),
      summary: state.lastTurn.summary,
      fallbackMode: Boolean(state.lastTurn.tutorMessage.fallbackMode),
    };
  }

  if (state.status === "ended" || state.turn >= 3) {
    throw new RunEndedError();
  }

  const dedupKey = `${state.runId}:${turnId}`;
  const existingPromise = inflightOrRecentTurns.get(dedupKey);
  if (existingPromise) {
    return existingPromise;
  }

  const workPromise = executeTurn({
    state,
    turnId,
    message,
    action,
    provider: options?.provider,
  });

  setCachedTurnPromise(dedupKey, workPromise);

  try {
    return await workPromise;
  } catch (err) {
    inflightOrRecentTurns.delete(dedupKey);
    throw err;
  }
}

async function executeTurn(params: {
  state: RunState;
  turnId: string;
  message: string;
  action: "message" | "show_solution";
  provider?: AiProvider | null;
}): Promise<TurnApiResponse> {
  const { state, turnId, message, action, provider } = params;

  let evaluation: EvaluationResult | null = null;
  let evalFallback = false;

  if (action !== "show_solution") {
    const evalResult = await evaluateLearnerMessage({
      learnerMessage: message,
      history: state.history,
      problem: state.problem,
      provider,
    });
    evaluation = evalResult.evaluation;
    evalFallback = evalResult.fallbackMode;
  }

  const transition = decideTurnTransition({
    state,
    actionInput: action,
    learnerMessage: message,
    evaluation,
  });

  const respondResult = await generateTutorResponse({
    action: transition.engineAction,
    effectiveIntent: transition.effectiveIntent,
    observedGap: transition.observedGapForResponse,
    label: transition.nextState.label,
    evidence: evaluation?.evidence ?? "",
    history: state.history,
    problem: state.problem,
    forceFallback: evalFallback,
    provider,
  });

  const fallbackMode = evalFallback || respondResult.fallbackMode;

  const tutorMessage: TutorMessagePayload = {
    id: `${state.runId}-t${transition.nextState.turn}-${transition.messageType}`,
    type: transition.messageType,
    text: respondResult.text,
    turn: transition.nextState.turn,
    fallbackMode,
  };

  let summary: RunSummary | undefined;
  if (transition.nextState.status === "ended") {
    const summaryReason =
      transition.engineAction === "summary"
        ? respondResult.text
        : buildRevealSummaryReason({
            state: transition.nextState,
            evaluation,
          });
    summary = buildRunSummary({
      state: transition.nextState,
      reason: summaryReason,
    });
  }

  const finalState = finalizeStateWithTurn({
    transition,
    turnId,
    learnerMessage: message,
    actionInput: action,
    tutorMessage,
    summary,
  });

  const nextToken = signState(finalState);

  return {
    token: nextToken,
    tutorMessage,
    uiState: toUIState(finalState),
    summary,
    fallbackMode,
  };
}

export { InvalidTokenError, RunEndedError };
