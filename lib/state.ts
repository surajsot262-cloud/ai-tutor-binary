import crypto from "node:crypto";
import { z } from "zod";
import type { RunState, UIState } from "./types";

const ObservedGapSchema = z.enum([
  "linear_scan",
  "wrong_mid_calc",
  "boundary_update",
  "termination",
  "count_of_mids",
  "sorted_requirement",
  "none",
]);

const TutorMessageTypeSchema = z.enum([
  "welcome",
  "clarify",
  "hint1",
  "hint2",
  "redirect",
  "solution",
  "summary",
]);

const MasteryLabelSchema = z.enum([
  "Demonstrated Understanding",
  "Developing",
  "Getting Started",
]);

const RunSummarySchema = z.object({
  label: MasteryLabelSchema,
  reason: z.string(),
  nextStep: z.string(),
  observedGap: ObservedGapSchema,
  showWorkedSolution: z.boolean(),
});

const TutorMessagePayloadSchema = z.object({
  id: z.string(),
  type: TutorMessageTypeSchema,
  text: z.string(),
  turn: z.number().int().min(0).max(3),
  fallbackMode: z.boolean().optional(),
});

const PracticeProblemSchema = z.object({
  array: z.array(z.number().int()).min(3).max(12),
  target: z.number().int(),
});

const RunStateSchema = z.object({
  runId: z.string().min(1),
  problem: PracticeProblemSchema,
  turn: z.number().int().min(0).max(3),
  hintsGiven: z.number().int().min(0).max(2),
  clarificationUsed: z.boolean(),
  status: z.enum(["active", "ended"]),
  endedBy: z.enum(["correct", "solution_request", "exhausted"]).nullable(),
  observedGap: ObservedGapSchema.nullable(),
  label: MasteryLabelSchema.nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(["learner", "tutor"]),
        text: z.string(),
        type: TutorMessageTypeSchema.optional(),
      })
    )
    .max(12),
  lastTurn: z
    .object({
      turnId: z.string(),
      tutorMessage: TutorMessagePayloadSchema,
      summary: RunSummarySchema.optional(),
    })
    .nullable(),
});

export class InvalidTokenError extends Error {
  constructor(message = "Invalid or tampered state token") {
    super(message);
    this.name = "InvalidTokenError";
  }
}

function getStateSecret(): Buffer {
  const secret = process.env.STATE_SECRET?.trim();
  if (secret && secret.length > 0) {
    return crypto.createHash("sha256").update(secret, "utf8").digest();
  }

  // Resilient server-only fallback if STATE_SECRET has not yet been set in production
  const serverEntropy = [
    process.env.GROQ_API_KEY?.trim(),
    process.env.GEMINI_API_KEY?.trim(),
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim(),
    process.env.VERCEL_GIT_REPO_ID?.trim(),
    "teach-dont-tell-hmac-fallback-v1",
  ]
    .filter(Boolean)
    .join(":");

  return crypto.createHash("sha256").update(serverEntropy, "utf8").digest();
}

function computeSignature(payloadB64: string, secret: Buffer): Buffer {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest();
}

export function signState(state: RunState): string {
  const validated = RunStateSchema.parse(state);
  const payloadB64 = Buffer.from(JSON.stringify(validated), "utf8").toString("base64url");
  const sigB64 = computeSignature(payloadB64, getStateSecret()).toString("base64url");
  return `${payloadB64}.${sigB64}`;
}

export function verifyStateToken(token: string): RunState {
  if (typeof token !== "string" || !token.includes(".")) {
    throw new InvalidTokenError("Malformed token");
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new InvalidTokenError("Malformed token structure");
  }

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    throw new InvalidTokenError("Empty token segment");
  }

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, "base64url");
  } catch {
    throw new InvalidTokenError("Invalid signature encoding");
  }

  const expectedSig = computeSignature(payloadB64, getStateSecret());
  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    throw new InvalidTokenError("Token signature mismatch");
  }

  let parsedJson: unknown;
  try {
    const rawJson = Buffer.from(payloadB64, "base64url").toString("utf8");
    parsedJson = JSON.parse(rawJson);
  } catch {
    throw new InvalidTokenError("Invalid token payload");
  }

  const result = RunStateSchema.safeParse(parsedJson);
  if (!result.success) {
    throw new InvalidTokenError("Token payload failed schema validation");
  }

  return result.data;
}

export function toUIState(state: RunState): UIState {
  return {
    runId: state.runId,
    problem: state.problem,
    turn: state.turn,
    maxTurns: 3,
    hintsGiven: state.hintsGiven,
    maxHints: 2,
    clarificationUsed: state.clarificationUsed,
    status: state.status,
    endedBy: state.endedBy,
    label: state.label,
  };
}
