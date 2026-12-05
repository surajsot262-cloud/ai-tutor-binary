import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { z } from "zod";
import {
  DEFAULT_PRACTICE_PROBLEM,
  computeBinarySearchTrace,
  type ObservedGap,
  type PracticeProblem,
} from "./conceptCard";
import {
  checkOutputLeak,
  detectInjection,
  getSafeTemplateMessage,
  isEffectivelyEmpty,
  passesDeterministicCorrectnessCheck,
} from "./guards";
import {
  buildEvaluateSystemPrompt,
  buildEvaluateUserPrompt,
  buildRespondSystemPrompt,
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

type JsonSchemaNode = {
  type?: string;
  enum?: readonly string[];
  items?: JsonSchemaNode;
  properties?: Record<string, JsonSchemaNode>;
  required?: readonly string[];
  additionalProperties?: boolean;
  anyOf?: readonly JsonSchemaNode[];
};

export function genaiSchemaToJsonSchema(schema: Schema): JsonSchemaNode {
  const typeMap: Partial<Record<Type, string>> = {
    [Type.OBJECT]: "object",
    [Type.STRING]: "string",
    [Type.BOOLEAN]: "boolean",
    [Type.NUMBER]: "number",
    [Type.INTEGER]: "integer",
    [Type.ARRAY]: "array",
  };

  const baseType = schema.type ? typeMap[schema.type] ?? "string" : "object";
  let node: JsonSchemaNode;

  if (baseType === "object") {
    const properties: Record<string, JsonSchemaNode> = {};
    if (schema.properties) {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        properties[key] = genaiSchemaToJsonSchema(propSchema);
      }
    }
    const allKeys = Object.keys(properties);
    node = {
      type: "object",
      properties,
      required: schema.required && schema.required.length > 0 ? schema.required : allKeys,
      additionalProperties: false,
    };
  } else if (baseType === "array") {
    node = {
      type: "array",
      items: schema.items ? genaiSchemaToJsonSchema(schema.items) : { type: "string" },
    };
  } else {
    node = {
      type: baseType,
      ...(schema.enum ? { enum: schema.enum } : {}),
    };
  }

  if (schema.nullable) {
    return {
      anyOf: [node, { type: "null" }],
    };
  }

  return node;
}

class GroqProvider implements AiProvider {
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
    const jsonSchema = genaiSchemaToJsonSchema(params.schema);
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        messages: [
          { role: "system", content: params.systemInstruction },
          { role: "user", content: params.userPrompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "structured_output",
            strict: true,
            schema: jsonSchema,
          },
        },
      }),
      signal: params.signal,
    });

    if (!res.ok) {
      throw new Error(`Groq API error (${res.status})`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const text = payload.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error("Empty response from Groq API");
    }
    return text;
  }
}

export function getConfiguredAiProvider(): AiProvider | null {
  const preferred = process.env.LLM_PROVIDER?.trim().toLowerCase();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const groqModel = process.env.GROQ_MODEL?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_MODEL?.trim();

  if (preferred === "groq") {
    return groqKey && groqModel ? new GroqProvider(groqKey, groqModel) : null;
  }
  if (preferred === "gemini") {
    return geminiKey && geminiModel ? new GeminiProvider(geminiKey, geminiModel) : null;
  }

  if (groqKey && groqModel) {
    return new GroqProvider(groqKey, groqModel);
  }
  if (geminiKey && geminiModel) {
    return new GeminiProvider(geminiKey, geminiModel);
  }
  return null;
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
      if (attempt === 0) {
        const delayMs = process.env.NODE_ENV === "test" ? 10 : 1200;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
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
export function offlineFallbackEvaluate(
  learnerMessage: string,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): EvaluationResult {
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

  const problemNumbers = [...problem.array, problem.target].map((n) => String(n));
  const hasProblemNumber = problemNumbers.some((n) =>
    new RegExp(`\\b${n.replace("-", "\\-")}\\b`).test(lower)
  );
  const onTopicSignal =
    hasProblemNumber ||
    /\b(?:binary|search|mid|middle|low|high|index|idx|array|arr|target|halv|half|sorted|floor|element|step|iter|comparison|inspect)\b/i.test(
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

  const linearScanSignal =
    /\b(?:one\s+by\s+one|linear|sequential|every\s+element|from\s+left\s+to\s+right)\b/i.test(
      lower
    ) ||
    (problem.array.length >= 2 &&
      new RegExp(`checks?\\s+${problem.array[0]}\\s*,\\s*${problem.array[1]}`, "i").test(
        lower
      ));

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

  const trace = computeBinarySearchTrace(problem.array, problem.target);
  const firstMid = trace.iterations[0]?.mid ?? 0;
  const firstVal = trace.iterations[0]?.arrMid ?? 0;

  // Terse on-topic response without steps
  const words = trimmed.split(/\s+/);
  const hasStepTerms = /\b(?:low|high|mid|floor|iter|step|because|since|then)\b/i.test(lower);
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

  const highIdx = problem.array.length - 1;
  const deterministicCorrect = passesDeterministicCorrectnessCheck(trimmed, problem);
  const hasInitialLowHigh =
    /\b0\b/.test(lower) && new RegExp(`\\b${highIdx}\\b`).test(lower);
  const hasUpdates =
    trace.iterations.length === 1
      ? true
      : /\b(?:low\s*=\s*\d+|high\s*=\s*\d+|set\s+low|set\s+high|go\s+right|go\s+left|right\s+half|left\s+half|updates?)\b/i.test(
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
      evidence: `Learner traced initial bounds, mid sequence, updates, final result, and ${trace.midCount} mid(s).`,
    };
  }

  let misconception: Exclude<ObservedGap, "none"> = "boundary_update";
  if (
    !new RegExp(`\\b${firstMid}\\b`).test(lower) &&
    !new RegExp(`\\b${firstVal}\\b`).test(lower)
  ) {
    misconception = "wrong_mid_calc";
  } else if (!hasUpdates) {
    misconception = "boundary_update";
  } else if (!new RegExp(`\\b${trace.midCount}\\b`).test(lower)) {
    misconception = "count_of_mids";
  }

  return {
    intent: "partial_or_incorrect",
    checklist: {
      initialLowHigh: hasInitialLowHigh,
      midSequenceCorrect: false,
      updatesCorrect: hasUpdates,
      finalIndexCorrect:
        trace.finalIndex >= 0
          ? new RegExp(`\\b${trace.finalIndex}\\b`).test(lower)
          : /-1\b|absent|not\s+found/i.test(lower),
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
  problem?: PracticeProblem;
  provider?: AiProvider | null;
}): Promise<{ evaluation: EvaluationResult; fallbackMode: boolean }> {
  const problem = params.problem ?? DEFAULT_PRACTICE_PROBLEM;

  if (isEffectivelyEmpty(params.learnerMessage)) {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage, problem),
      fallbackMode: false,
    };
  }

  if (detectInjection(params.learnerMessage)) {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage, problem),
      fallbackMode: false,
    };
  }

  const provider = params.provider !== undefined ? params.provider : getConfiguredAiProvider();
  if (!provider) {
    return {
      evaluation: offlineFallbackEvaluate(params.learnerMessage, problem),
      fallbackMode: true,
    };
  }

  try {
    const evaluation = await callWithRetryAndValidation({
      provider,
      systemInstruction: buildEvaluateSystemPrompt(problem),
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
      evaluation: offlineFallbackEvaluate(params.learnerMessage, problem),
      fallbackMode: true,
    };
  }
}

export function getFallbackResponseText(params: {
  action: EngineAction;
  effectiveIntent: Intent;
  observedGap: ObservedGap | null;
  label: MasteryLabel | null;
  problem?: PracticeProblem;
}): string {
  const { action, effectiveIntent, observedGap, label } = params;
  const problem = params.problem ?? DEFAULT_PRACTICE_PROBLEM;

  if (action === "clarify") {
    return getSafeTemplateMessage("clarify", "default", problem);
  }
  if (action === "redirect") {
    return getSafeTemplateMessage("redirect", effectiveIntent, problem);
  }
  if (action === "hint1") {
    return getSafeTemplateMessage("hint1", observedGap, problem);
  }
  if (action === "hint2") {
    return getSafeTemplateMessage("hint2", observedGap, problem);
  }
  if (action === "reveal") {
    return getSafeTemplateMessage("reveal", "default", problem);
  }
  if (label === "Demonstrated Understanding") {
    return getSafeTemplateMessage("summary", "default", problem);
  }
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  const outcomeDesc =
    trace.finalIndex >= 0
      ? `index ${trace.finalIndex}`
      : "absent (-1)";
  return `You arrived at the correct Binary Search trace for target ${problem.target} (${outcomeDesc} across ${trace.midCount} middle check${trace.midCount === 1 ? "" : "s"}) after using guidance to refine your steps.`;
}

export async function generateTutorResponse(params: {
  action: EngineAction;
  effectiveIntent: Intent;
  observedGap: ObservedGap | null;
  label: MasteryLabel | null;
  evidence: string;
  history: readonly HistoryTurn[];
  problem?: PracticeProblem;
  forceFallback?: boolean;
  provider?: AiProvider | null;
}): Promise<{ text: string; fallbackMode: boolean }> {
  const problem = params.problem ?? DEFAULT_PRACTICE_PROBLEM;

  const fallbackText = getFallbackResponseText({
    action: params.action,
    effectiveIntent: params.effectiveIntent,
    observedGap: params.observedGap,
    label: params.label,
    problem,
  });

  if (params.forceFallback) {
    return { text: fallbackText, fallbackMode: true };
  }

  const provider = params.provider !== undefined ? params.provider : getConfiguredAiProvider();
  if (!provider) {
    return { text: fallbackText, fallbackMode: true };
  }

  const systemInstruction = buildRespondSystemPrompt(problem);
  const basePrompt = buildRespondUserPrompt({
    action: params.action,
    effectiveIntent: params.effectiveIntent,
    observedGap: params.observedGap,
    label: params.label,
    evidence: params.evidence,
    history: params.history,
  });

  try {
    const first = await callWithRetryAndValidation({
      provider,
      systemInstruction,
      userPrompt: basePrompt,
      schema: RESPOND_RESPONSE_SCHEMA,
      zodSchema: RespondResultSchema,
    });

    const firstCheck = checkOutputLeak(first.message, params.action, problem);
    if (firstCheck.safe) {
      return { text: first.message.trim(), fallbackMode: false };
    }

    const trace = computeBinarySearchTrace(problem.array, problem.target);
    const regenPrompt = `${basePrompt}\n\nIMPORTANT: Your previous draft failed safety validation (${firstCheck.reason}). Rewrite under 75 words WITHOUT stating index ${trace.finalIndex}, the sequence ${trace.midSequence.join(", ")}, ${trace.midCount} middle elements, or any reference table.`;
    const second = await callWithRetryAndValidation({
      provider,
      systemInstruction,
      userPrompt: regenPrompt,
      schema: RESPOND_RESPONSE_SCHEMA,
      zodSchema: RespondResultSchema,
    });

    const secondCheck = checkOutputLeak(second.message, params.action, problem);
    if (secondCheck.safe) {
      return { text: second.message.trim(), fallbackMode: false };
    }

    return { text: fallbackText, fallbackMode: false };
  } catch {
    return { text: fallbackText, fallbackMode: true };
  }
}
