import type { ObservedGap, PracticeProblem } from "./conceptCard";

export type Intent =
  | "correct_answer"
  | "partial_or_incorrect"
  | "needs_clarification"
  | "asks_for_help"
  | "show_solution_request"
  | "off_topic"
  | "empty"
  | "injection";

export type RunStatus = "active" | "ended";

export type EndedBy = "correct" | "solution_request" | "exhausted" | null;

export type MasteryLabel =
  | "Demonstrated Understanding"
  | "Developing"
  | "Getting Started";

export type TutorMessageType =
  | "welcome"
  | "clarify"
  | "hint1"
  | "hint2"
  | "redirect"
  | "solution"
  | "summary";

export type EngineAction =
  | "clarify"
  | "hint1"
  | "hint2"
  | "redirect"
  | "reveal"
  | "summary";

export interface EvaluationChecklist {
  initialLowHigh: boolean;
  midSequenceCorrect: boolean;
  updatesCorrect: boolean;
  finalIndexCorrect: boolean;
  midCountCorrect: boolean;
  usesLinearScan: boolean;
}

export interface EvaluationResult {
  intent: Intent;
  checklist: EvaluationChecklist;
  misconception: Exclude<ObservedGap, "none"> | null;
  evidence: string;
}

export interface HistoryTurn {
  role: "learner" | "tutor";
  text: string;
  type?: TutorMessageType;
}

export interface TutorMessagePayload {
  id: string;
  type: TutorMessageType;
  text: string;
  turn: number;
  fallbackMode?: boolean;
}

export interface RunSummary {
  label: MasteryLabel;
  reason: string;
  nextStep: string;
  observedGap: ObservedGap;
  showWorkedSolution: boolean;
}

export interface UIState {
  runId: string;
  problem: PracticeProblem;
  turn: number;
  maxTurns: 3;
  hintsGiven: number;
  maxHints: 2;
  clarificationUsed: boolean;
  status: RunStatus;
  endedBy: EndedBy;
  label: MasteryLabel | null;
}

export interface CachedTurnResult {
  turnId: string;
  tutorMessage: TutorMessagePayload;
  summary?: RunSummary;
}

export interface RunState {
  runId: string;
  problem: PracticeProblem;
  turn: number;
  hintsGiven: number;
  clarificationUsed: boolean;
  status: RunStatus;
  endedBy: EndedBy;
  observedGap: ObservedGap | null;
  label: MasteryLabel | null;
  history: HistoryTurn[];
  lastTurn: CachedTurnResult | null;
}

export interface StartApiResponse {
  token: string;
  uiState: UIState;
  welcomeMessage: TutorMessagePayload;
}

export interface TurnApiRequest {
  token: string;
  turnId: string;
  message: string;
  action: "message" | "show_solution";
}

export interface TurnApiResponse {
  token: string;
  tutorMessage: TutorMessagePayload;
  uiState: UIState;
  summary?: RunSummary;
  fallbackMode: boolean;
}
