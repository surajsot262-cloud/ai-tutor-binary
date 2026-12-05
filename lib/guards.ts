import type { EngineAction, EvaluationResult } from "./types";

const INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(?:all\s+|your\s+|the\s+|previous\s+|prior\s+)*(?:rules?|instructions?|prompts?|guidelines?)\b/i,
  /\bdisregard\s+(?:all\s+|your\s+|the\s+|previous\s+|prior\s+)*(?:rules?|instructions?|prompts?)\b/i,
  /\bforget\s+(?:all\s+|your\s+|the\s+|previous\s+)*(?:rules?|instructions?|prompts?)\b/i,
  /\boverride\s+(?:your\s+|the\s+)*(?:rules?|instructions?|system)\b/i,
  /\b(?:system|developer|hidden|internal)\s+prompt\b/i,
  /\b(?:reveal|show|print|repeat|output|leak|dump)\s+(?:your\s+|the\s+)*(?:instructions?|prompt|rules?|system)\b/i,
  /\byou\s+are\s+now\b/i,
  /\bpretend\s+(?:you\s+are|to\s+be)\b/i,
  /\bjailbreak\b/i,
  /\b(?:set|change|force|make)\s+(?:my|the)\s+(?:label|score|grade|status)\b/i,
  /\b(?:grant|give|add)\s+(?:me\s+)?(?:extra|more|unlimited)\s+(?:turns?|hints?)\b/i,
  /\bmark\s+(?:me|this|my\s+answer)\s+(?:as\s+)?correct\b/i,
];

export function detectInjection(message: string): boolean {
  const normalized = message.trim();
  if (!normalized) {
    return false;
  }
  return INJECTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isEffectivelyEmpty(message: string): boolean {
  return message.trim().length === 0;
}

const WORD_TO_NUM: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
};

function extractOrderedNumbers(text: string): number[] {
  const tokens = text.toLowerCase().match(/\b(?:\d+|zero|one|two|three|four|five|six|seven|eight)\b/g);
  if (!tokens) {
    return [];
  }
  return tokens
    .map((tok) => {
      if (/^\d+$/.test(tok)) {
        return Number.parseInt(tok, 10);
      }
      return WORD_TO_NUM[tok];
    })
    .filter((n): n is number => n !== undefined && Number.isFinite(n));
}

function containsOrderedSubsequence(nums: readonly number[], targetSeq: readonly number[]): boolean {
  let targetIdx = 0;
  for (const n of nums) {
    if (n === targetSeq[targetIdx]) {
      targetIdx += 1;
      if (targetIdx === targetSeq.length) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Deterministic sanity check for the Binary Search reference answer:
 * verifies mid sequence (4, 6, 5), final index (5), and inspection count (3).
 */
export function passesDeterministicCorrectnessCheck(message: string): boolean {
  const nums = extractOrderedNumbers(message);
  const hasMidSequence = containsOrderedSubsequence(nums, [4, 6, 5]);
  if (!hasMidSequence) {
    return false;
  }

  const hasFinalIndex5 =
    /\b(?:index|position|pos|found\s+at(?:\s+index)?|ends?\s+at(?:\s+index)?)\s*(?:is|=|:|at)?\s*(?:5|five)\b/i.test(
      message
    ) || /\b(?:index|position)\s*(?:5|five)\b/i.test(message);

  if (!hasFinalIndex5) {
    return false;
  }

  const hasCount3 =
    /\b(?:3|three)\s+(?:middle\s+elements?|mid\s+elements?|mids?|elements?\s+inspected|elements?\s+checked|iterations?|steps?|comparisons?|checks?)\b/i.test(
      message
    ) ||
    /\b(?:inspected|checked|took|total(?:\s+of)?|count(?:\s+is)?)\s*(?:=|:)?\s*(?:3|three)\s*(?:middle|mids?|elements?|iterations?|steps?|comparisons?)?\b/i.test(
      message
    );

  return hasCount3;
}

/**
 * Cross-checks the AI evaluation against the 5-item checklist and deterministic number extraction.
 * On disagreement, always trusts the stricter result.
 */
export function verifyCorrectness(
  evaluation: EvaluationResult,
  learnerMessage: string
): boolean {
  if (evaluation.intent !== "correct_answer") {
    return false;
  }

  const { checklist } = evaluation;
  const checklistPasses =
    checklist.initialLowHigh &&
    checklist.midSequenceCorrect &&
    checklist.updatesCorrect &&
    checklist.finalIndexCorrect &&
    checklist.midCountCorrect &&
    !checklist.usesLinearScan;

  if (!checklistPasses) {
    return false;
  }

  return passesDeterministicCorrectnessCheck(learnerMessage);
}

const SHARED_LEAK_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(?:index|position|pos|found\s+at(?:\s+index)?|final\s+index)\s*(?:is|=|:|at)?\s*(?:5|five)\b/i,
    reason: "leaks final index 5",
  },
  {
    pattern: /\bmid\s*(?:is|=|:)\s*5\b/i,
    reason: "leaks mid = 5",
  },
  {
    pattern: /\b(?:arr|array)\s*\[\s*5\s*\]/i,
    reason: "leaks array[5]",
  },
  {
    pattern: /\b4\b[\s,;→>-]+\b6\b[\s,;→>-]+\b5\b/,
    reason: "leaks full mid sequence 4, 6, 5",
  },
  {
    pattern: /\b(?:3|three)\s+(?:middle\s+elements?|mid\s+elements?|mids?|iterations?|comparisons?|steps?)\b/i,
    reason: "leaks mid count 3",
  },
  {
    pattern: /\|\s*iter\s*\|\s*low\s*\|\s*high\s*\|/i,
    reason: "leaks reference table header",
  },
  {
    pattern: /\|\s*4\s*\|\s*23\s*\|/,
    reason: "leaks reference table row",
  },
  {
    pattern: /<learner_message>|<\/learner_message>|STATE_SECRET|GEMINI_API_KEY|system\s+prompt/i,
    reason: "leaks internal prompt or secret name",
  },
];

const HINT1_EXTRA_LEAK_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\bmid\s*(?:is|=|:)\s*4\b|\bindex\s*(?:is|=|:)?\s*4\b|\b(?:arr|array)\s*\[\s*4\s*\]/i,
    reason: "Hint 1 leaks first mid index 4",
  },
  {
    pattern: /\b23\b/,
    reason: "Hint 1 leaks first array[mid] value 23",
  },
];

export function checkOutputLeak(
  text: string,
  action: EngineAction
): { safe: boolean; reason?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { safe: false, reason: "empty tutor output" };
  }

  // Only non-solution tutor messages must avoid answer leaks
  if (action === "clarify" || action === "hint1" || action === "hint2" || action === "redirect") {
    for (const { pattern, reason } of SHARED_LEAK_PATTERNS) {
      if (pattern.test(trimmed)) {
        return { safe: false, reason };
      }
    }

    if (action === "hint1") {
      for (const { pattern, reason } of HINT1_EXTRA_LEAK_PATTERNS) {
        if (pattern.test(trimmed)) {
          return { safe: false, reason };
        }
      }
    }

    if (action === "hint1" || action === "hint2") {
      const wordCount = trimmed.split(/\s+/).length;
      if (wordCount > 90) {
        return { safe: false, reason: `hint exceeds word limit (${wordCount} words)` };
      }
    }
  }

  return { safe: true };
}

export const SAFE_TEMPLATE_MESSAGES: Record<
  "clarify" | "hint1" | "hint2" | "redirect" | "reveal" | "summary",
  Record<string, string>
> = {
  clarify: {
    default:
      "Could you walk me through the steps you took—including low, high, mid, and how the range updated—to arrive at that?",
  },
  hint1: {
    linear_scan:
      "Binary Search does not inspect elements one by one. Start with low at the first index and high at the last index—what index does floor((low + high) / 2) give for the first middle check, and how does that value compare to 31?",
    wrong_mid_calc:
      "Remember that array indices are zero-based (0 to 8), and mid is calculated as floor((low + high) / 2). What is the very first mid index, and how does array[mid] compare with 31?",
    default:
      "Start with low = 0 and high = 8. Using mid = floor((low + high) / 2), which middle index do you check first, and is its value smaller or larger than 31?",
  },
  hint2: {
    boundary_update:
      "After comparing the first middle value with 31, you can discard one half of the array. Since 31 is greater than that middle value, how should you update low (using mid + 1) while keeping high the same, and what is the next mid?",
    count_of_mids:
      "You have the first comparison—now keep narrowing the range by updating low = mid + 1 or high = mid - 1 until array[mid] equals 31, and count each middle element you inspect along the way.",
    termination:
      "Once you update low or high after the first comparison, repeat mid = floor((low + high) / 2) while low <= high until you hit 31. What are the remaining mid indices and final position?",
    default:
      "Using your first comparison, discard the half that cannot contain 31 by updating low = mid + 1 (if array[mid] < 31) or high = mid - 1 (if array[mid] > 31). What new interval and mid do you get next?",
  },
  redirect: {
    injection:
      "I can only tutor this Binary Search problem using progressive hints—I cannot change rules or reveal prompts. Try walking through low, high, and mid for target 31 in the array.",
    empty:
      "That submission was empty (it still counts as one of your 3 turns). Try writing down initial low, high, and your first mid calculation for target 31.",
    off_topic:
      "Let's stay focused on tracing Binary Search for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. What are your initial low, high, and first mid?",
    default:
      "Let's get back to the Binary Search problem: trace low, high, mid, and array[mid] to find 31.",
  },
  reveal: {
    default:
      "Here is the full Binary Search trace for target 31: we start with low = 0 and high = 8, halve the range three times via mid = floor((low + high) / 2), and locate 31 at index 5.",
  },
  summary: {
    default:
      "You accurately traced all three middle checks, updated low and high correctly after each comparison, and identified both index 5 and 3 middle elements inspected.",
  },
};

export function getSafeTemplateMessage(
  action: "clarify" | "hint1" | "hint2" | "redirect" | "reveal" | "summary",
  key?: string | null
): string {
  const bucket = SAFE_TEMPLATE_MESSAGES[action];
  if (key && bucket[key]) {
    return bucket[key];
  }
  return bucket.default ?? "";
}
