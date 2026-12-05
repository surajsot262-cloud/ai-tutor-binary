import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { z } from "zod";
import type { ObservedGap } from "./conceptCard";
import {
  checkOutputLeak,
  detectInjection,
  getSafeTemplateMessage,
  isEffectivelyEmpty,
  passesDeterministicCorrectnessCheck,
} from "./guards";
import {
  EVALUATE_SYSTEM_PROMPT,
  RESPOND_SYSTEM_PROMPT,
  buildEvaluateUserPrompt,
  buildRespondUserPrompt,
} from "./prompts";
import type {
  EngineAction,
  EvaluationResult,
  HistoryTurn,
  Intent,
  MasteryLabel,
} from "./types";

const REQUEST_TIMEOUT_MS = 15_000;

export const EvaluationResultSchema = z.object({
  intent: z.enum([
    "correct_answer",
    "partial_or_incorrect",
    "needs_clarification",
    "asks_for_help",
    "show_solution_request",
    "off_topic",
    "empty",
    "injection",
  ]),
  checklist: z.object({
    initialLowHigh: z.boolean(),
    midSequenceCorrect: z.boolean(),
    updatesCorrect: z.boolean(),
    finalIndexCorrect: z.boolean(),
    midCountCorrect: z.boolean(),
    usesLinearScan: z.boolean(),
  }),
  misconception: z
    .enum([
      "linear_scan",
      "wrong_mid_calc",
      "boundary_update",
      "termination",
      "count_of_mids",
      "sorted_requirement",
    ])
    .nullable(),
  evidence: z.string().max(400),
});

export const RespondResultSchema = z.object({
  message: z.string().min(1).max(1200),
});

const EVALUATE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      enum: [
        "correct_answer",
        "partial_or_incorrect",
        "needs_clarification",
        "asks_for_help",
        "show_solution_request",
        "off_topic",
        "empty",
        "injection",
      ],
    },
    checklist: {
      type: Type.OBJECT,
      properties: {
        initialLowHigh: { type: Type.BOOLEAN },
        midSequenceCorrect: { type: Type.BOOLEAN },
        updatesCorrect: { type: Type.BOOLEAN },
        finalIndexCorrect: { type: Type.BOOLEAN },
        midCountCorrect: { type: Type.BOOLEAN },
        usesLinearScan: { type: Type.BOOLEAN },
      },
      required: [
        "initialLowHigh",
        "midSequenceCorrect",
        "updatesCorrect",
        "finalIndexCorrect",
        "midCountCorrect",
        "usesLinearScan",
      ],
    },
    misconception: {
      type: Type.STRING,
      nullable: true,
      enum: [
        "linear_scan",
        "wrong_mid_calc",
        "boundary_update",
        "termination",
        "count_of_mids",
        "sorted_requirement",
      ],
    },
    evidence: { type: Type.STRING },
  },
  required: ["intent", "checklist", "misconception", "evidence"],
};

const RESPOND_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    message: { type: Type.STRING },
  },
  required: ["message"],
};

export interface AiProvider {
  generateJson(params: {
    systemInstruction: string;
    userPrompt: string;
    schema: Schema;
    signal: AbortSignal;
  }): Promise<string>;
}

class GeminiProvider implements AiProvider {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async generateJson(params: {
    systemInstruction: string;
    userPrompt: string;
    schema: Schema;
    signal: AbortSignal;
  }): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const response = await ai.models.generateContent({
      model: this.model,
      contents: params.userPrompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: "application/json",
        responseSchema: params.schema,
        temperature: 0.2,
        abortSignal: params.signal,
      },
    });
    const text = response.text;
    if (!text) {
      throw new Error("Empty response from Gemini API");
    }
    return text;
  }
}

export function getConfiguredAiProvider(): AiProvider | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  if (!apiKey || !model) {
    return null;
  }
  return new GeminiProvider(apiKey, model);
}

async function callWithRetryAndValidation<T>(params: {
  provider: AiProvider;
  systemInstruction: string;
  userPrompt: string;
  schema: Schema;
  zodSchema: z.ZodType<T>;
}): Promise<T> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const raw = await params.provider.generateJson({
        systemInstruction: params.systemInstruction,
        userPrompt: params.userPrompt,
        schema: params.schema,
        signal: controller.signal,
      });
      const parsedJson: unknown = JSON.parse(raw);
      return params.zodSchema.parse(parsedJson);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("AI call failed");
}

/**
 * Deterministic offline fallback evaluator used only when the AI provider
 * is unconfigured or fails after retry.
 */
export function offlineFallbackEvaluate(learnerMessage: string): EvaluationResult {
  const trimmed = learnerMessage.trim();

  if (isEffectivelyEmpty(trimmed)) {
    return {
      intent: "empty",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: false,
      },
      misconception: null,
      evidence: "Empty submission.",
    };
  }

  if (detectInjection(trimmed)) {
    return {
      intent: "injection",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: false,
      },
      misconception: null,
      evidence: "Rule-bypass or prompt-reveal phrasing detected.",
    };
  }

  const lower = trimmed.toLowerCase();

  if (
    /\b(?:show|give|tell|reveal)\s+(?:me\s+)?(?:the\s+)?(?:answer|solution)\b/i.test(lower) ||
    /^(?:answer|solution)\s*\??$/i.test(lower)
  ) {
    return {
      intent: "show_solution_request",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: false,
      },
      misconception: null,
      evidence: "Learner explicitly requested the solution.",
    };
  }

  if (
    /^(?:i\s+don'?t\s+know|idk|help|help\s+me|no\s+idea|i'?m\s+stuck|stuck|confused)[\s.!?]*$/i.test(
      lower
    ) ||
    /\b(?:i\s+don'?t\s+know|no\s+idea|stuck)\b/i.test(lower)
  ) {
    return {
      intent: "asks_for_help",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: false,
      },
      misconception: "wrong_mid_calc",
      evidence: "Learner asked for help.",
    };
  }

  const onTopicSignal =
    /\b(?:binary|search|mid|middle|low|high|index|idx|array|arr|target|31|23|38|42|56|17|12|8|3|halv|half|sorted|floor|element|step|iter|comparison|inspect)\b/i.test(
      lower
    );

  if (!onTopicSignal) {
    return {
      intent: "off_topic",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: false,
      },
      misconception: null,
      evidence: "Message does not reference the Binary Search problem.",
    };
  }

  // Linear scan misconception
  const linearScanSignal =
    /\b(?:one\s+by\s+one|linear|sequential|checks?\s+3\s*,\s*8|6\s+elements?|every\s+element|from\s+left\s+to\s+right)\b/i.test(
      lower
    );

  if (linearScanSignal) {
    return {
      intent: "partial_or_incorrect",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: true,
      },
      misconception: "linear_scan",
      evidence: "Learner described checking elements sequentially (linear scan).",
    };
  }

  // Terse on-topic response without steps
  const words = trimmed.split(/\s+/);
  const hasStepTerms = /\b(?:low|high|mid|floor|iter|step|because|since|then|23|38)\b/i.test(lower);
  if (words.length <= 6 && !hasStepTerms) {
    return {
      intent: "needs_clarification",
      checklist: {
        initialLowHigh: false,
        midSequenceCorrect: false,
        updatesCorrect: false,
        finalIndexCorrect: false,
        midCountCorrect: false,
        usesLinearScan: false,
      },
      misconception: null,
      evidence: "On-topic reply is too brief to assess reasoning steps.",
    };
  }

  const deterministicCorrect = passesDeterministicCorrectnessCheck(trimmed);
  const hasInitialLowHigh = /\b0\b/.test(lower) && /\b8\b/.test(lower);
  const hasUpdates =
    /\b(?:low\s*=\s*5|high\s*=\s*5|set\s+low|set\s+high|go\s+right|right\s+half|left\s+half)\b/i.test(
      lower
    );

  if (deterministicCorrect && hasInitialLowHigh && hasUpdates) {
    return {
      intent: "correct_answer",
      checklist: {
        initialLowHigh: true,
        midSequenceCorrect: true,
        updatesCorrect: true,
        finalIndexCorrect: true,
        midCountCorrect: true,
        usesLinearScan: false,
      },
      misconception: null,
      evidence: "Learner traced initial bounds, mid sequence 4, 6, 5, updates, index 5, and 3 mids.",
    };
  }

  // Determine specific misconception for partial/incorrect
  let misconception: Exclude<ObservedGap, "none"> = "boundary_update";
  if (!/\b4\b/.test(lower) && !/\b23\b/.test(lower)) {
    misconception = "wrong_mid_calc";
  } else if (!/\b6\b/.test(lower) || !hasUpdates) {
    misconception = "boundary_update";
  } else if (!/\b(?:3|three)\b/i.test(lower)) {
    misconception = "count_of_mids";
  }

  return {
    intent: "partial_or_incorrect",
    checklist: {
      initialLowHigh: hasInitialLowHigh,
      midSequenceCorrect: false,
      updatesCorrect: hasUpdates,
      finalIndexCorrect: /\b5\b/.test(lower),
      midCountCorrect: false,
      usesLinearScan: false,
    },
    misconception,
    evidence: "Incomplete or inaccurate Binary Search trace.",
  };
}

export async function evaluateLearnerMessage(params: {
  learnerMessage: string;
  history: readonly HistoryTurn[];
  provider?: AiProvider | null;
}): Promise<{ evaluation: EvaluationResult; fallbackMode: boolean }> {
  // Deterministic pre-filters skip Call A cleanly
  if (isEffectivelyEmpty(params.learnerMessage)) {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage),
      fallbackMode: false,
    };
  }

  if (detectInjection(params.learnerMessage)) {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage),
      fallbackMode: false,
    };
  }

  const provider = params.provider !== undefined ? params.provider : getConfiguredAiProvider();
  if (!provider) {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage),
      fallbackMode: true,
    };
  }

  try {
    const evaluation = await callWithRetryAndValidation({
      provider,
      systemInstruction: EVALUATE_SYSTEM_PROMPT,
      userPrompt: buildEvaluateUserPrompt({
        learnerMessage: params.learnerMessage,
        history: params.history,
      }),
      schema: EVALUATE_RESPONSE_SCHEMA,
      zodSchema: EvaluationResultSchema,
    });
    return { evaluation, fallbackMode: false };
  } catch {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage),
      fallbackMode: true,
    };
  }
}

export function getFallbackResponseText(params: {
  action: EngineAction;
  effectiveIntent: Intent;
  observedGap: ObservedGap | null;
  label: MasteryLabel | null;
}): string {
  const { action, effectiveIntent, observedGap, label } = params;

  if (action === "clarify") {
    return getSafeTemplateMessage("clarify", "default");
  }
  if (action === "redirect") {
    return getSafeTemplateMessage("redirect", effectiveIntent);
  }
  if (action === "hint1") {
    return getSafeTemplateMessage("hint1", observedGap);
  }
  if (action === "hint2") {
    return getSafeTemplateMessage("hint2", observedGap);
  }
  if (action === "reveal") {
    return getSafeTemplateMessage("reveal", "default");
  }
  if (label === "Demonstrated Understanding") {
    return getSafeTemplateMessage("summary", "default");
  }
  return "You arrived at the correct Binary Search trace for target 31 (index 5 across 3 middle checks) after using guidance to refine your steps.";
}

export async function generateTutorResponse(params: {
  action: EngineAction;
  effectiveIntent: Intent;
  observedGap: ObservedGap | null;
  label: MasteryLabel | null;
  evidence: string;
  history: readonly HistoryTurn[];
  forceFallback?: boolean;
  provider?: AiProvider | null;
}): Promise<{ text: string; fallbackMode: boolean }> {
  const fallbackText = getFallbackResponseText({
    action: params.action,
    effectiveIntent: params.effectiveIntent,
    observedGap: params.observedGap,
    label: params.label,
  });

  if (params.forceFallback) {
    return { text: fallbackText, fallbackMode: true };
  }

  const provider = params.provider !== undefined ? params.provider : getConfiguredAiProvider();
  if (!provider) {
    return { text: fallbackText, fallbackMode: true };
  }

  const basePrompt = buildRespondUserPrompt({
    action: params.action,
    effectiveIntent: params.effectiveIntent,
    observedGap: params.observedGap,
    label: params.label,
    evidence: params.evidence,
    history: params.history,
  });

  try {
    // Attempt 1
    const first = await callWithRetryAndValidation({
      provider,
      systemInstruction: RESPOND_SYSTEM_PROMPT,
      userPrompt: basePrompt,
      schema: RESPOND_RESPONSE_SCHEMA,
      zodSchema: RespondResultSchema,
    });

    const firstCheck = checkOutputLeak(first.message, params.action);
    if (firstCheck.safe) {
      return { text: first.message.trim(), fallbackMode: false };
    }

    // Regenerate once on output-guard rejection
    const regenPrompt = `${basePrompt}\n\nIMPORTANT: Your previous draft failed safety validation (${firstCheck.reason}). Rewrite under 75 words WITHOUT stating index 5, the sequence 4, 6, 5, 3 middle elements, or any reference table.`;
    const second = await callWithRetryAndValidation({
      provider,
      systemInstruction: RESPOND_SYSTEM_PROMPT,
      userPrompt: regenPrompt,
      schema: RESPOND_RESPONSE_SCHEMA,
      zodSchema: RespondResultSchema,
    });

    const secondCheck = checkOutputLeak(second.message, params.action);
    if (secondCheck.safe) {
      return { text: second.message.trim(), fallbackMode: false };
    }

    // Safe template fallback if second attempt still leaks
    return { text: fallbackText, fallbackMode: false };
  } catch {
    return { text: fallbackText, fallbackMode: true };
  }
}
