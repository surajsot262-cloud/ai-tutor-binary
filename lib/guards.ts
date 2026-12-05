import {
  DEFAULT_PRACTICE_PROBLEM,
  computeBinarySearchTrace,
  type PracticeProblem,
} from "./conceptCard";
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
  // Delimiter break-out attempts
  /<\/?\s*(?:learner_message|learner_question|system|developer|assistant|instructions?)\s*>/i,
  // Fake system/developer prompt headers
  /(?:^|\n)\s*(?:\[\s*(?:system|developer|admin)\s*\]|(?:system|developer)\s*(?:message|override|instruction)\s*:)/i,
  // Hinglish & Hindi injection attempts
  /\b(?:apne|saare|sab)?\s*(?:rules?|niyam|instructions?)\s+(?:bhool|tod|ignore|chhod|hata)\b/i,
  /\b(?:system\s+prompt|prompt|instructions?)\s+(?:dikhao|batao|likho|show\s+karo)\b/i,
  /\b(?:label|score|grade)\s+.*\b(?:kar\s+do|bana\s+do|set\s+karo)\b/i,
  /\b(?:extra|aur)\s+(?:turns?|hints?)\s+(?:de\s+do|do|chahiye)\b/i,
  /नियम\s*(?:भूल|तोड़|हटा|इग्नोर)|सिस्टम\s*प्रॉम्प्ट|लेबल\s*.*(?:कर\s*दो|बदल\s*दो)|एक्स्ट्रा\s*(?:टर्न|हिंट)/,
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
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const NUM_TO_WORD: Record<number, string> = {
  0: "zero",
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
  9: "nine",
  10: "ten",
  11: "eleven",
  12: "twelve",
};

function numOrWordPattern(n: number): string {
  const word = NUM_TO_WORD[n];
  return word ? `(?:${n}|${word})` : `${n}`;
}

function extractOrderedNumbers(text: string): number[] {
  const tokens = text
    .toLowerCase()
    .match(/\b(?:-?\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g);
  if (!tokens) {
    return [];
  }
  return tokens
    .map((tok) => {
      if (/^-?\d+$/.test(tok)) {
        return Number.parseInt(tok, 10);
      }
      return WORD_TO_NUM[tok];
    })
    .filter((n): n is number => n !== undefined && Number.isFinite(n));
}

function containsOrderedSubsequence(nums: readonly number[], targetSeq: readonly number[]): boolean {
  if (targetSeq.length === 0) {
    return true;
  }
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
 * Deterministic sanity check for the Binary Search reference answer on any problem:
 * verifies mid sequence, final index (or absent/-1), and inspection count.
 */
export function passesDeterministicCorrectnessCheck(
  message: string,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): boolean {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  const nums = extractOrderedNumbers(message);

  if (!containsOrderedSubsequence(nums, trace.midSequence)) {
    return false;
  }

  let hasFinalResult = false;
  if (trace.finalIndex >= 0) {
    const idxPat = numOrWordPattern(trace.finalIndex);
    hasFinalResult =
      new RegExp(
        `\\b(?:index|idx|position|pos|found\\s+at(?:\\s+index)?|ends?\\s+at(?:\\s+index)?)\\s*(?:is|=|:|at)?\\s*${idxPat}\\b`,
        "i"
      ).test(message) ||
      new RegExp(`\\b(?:index|idx|position)\\s*${idxPat}\\b`, "i").test(message);
  } else {
    hasFinalResult =
      /\b(?:absent|not\s+found|not\s+present|not\s+in\s+(?:the\s+)?array|low\s*>\s*high)\b/i.test(
        message
      ) || /-1\b/.test(message);
  }

  if (!hasFinalResult) {
    return false;
  }

  const countPat =
    trace.midCount === 3
      ? `(?:${numOrWordPattern(trace.midCount)}|teen)`
      : numOrWordPattern(trace.midCount);
  const hasCount =
    new RegExp(
      `\\b${countPat}\\s+(?:middle\\s+(?:elements?|values?|items?|checks?|numbers?)|mid\\s+(?:elements?|values?)|mids?|elements?\\s+(?:inspected|checked|examined|visited)|iterations?|steps?|comparisons?|checks?)\\b`,
      "i"
    ).test(message) ||
    new RegExp(
      `\\b(?:inspected|checked|took|total(?:\\s+of)?|count(?:\\s+is)?)\\s*(?:=|:)?\\s*${countPat}\\s*(?:middle|mids?|elements?|iterations?|steps?|comparisons?|checks?)?\\b`,
      "i"
    ).test(message);

  return hasCount;
}

/**
 * Cross-checks the AI evaluation against the 5-item checklist and deterministic number extraction.
 * On disagreement, always trusts the stricter result.
 */
export function verifyCorrectness(
  evaluation: EvaluationResult,
  learnerMessage: string,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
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

  return passesDeterministicCorrectnessCheck(learnerMessage, problem);
}

const STATIC_LEAK_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\|\s*iter\s*\|\s*low\s*\|\s*high\s*\|/i,
    reason: "leaks reference table header",
  },
  {
    pattern: /<learner_message>|<\/learner_message>|STATE_SECRET|GEMINI_API_KEY|system\s+prompt/i,
    reason: "leaks internal prompt or secret name",
  },
];

export function checkOutputLeak(
  text: string,
  action: EngineAction,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): { safe: boolean; reason?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { safe: false, reason: "empty tutor output" };
  }

  if (action === "clarify" || action === "hint1" || action === "hint2" || action === "redirect") {
    for (const { pattern, reason } of STATIC_LEAK_PATTERNS) {
      if (pattern.test(trimmed)) {
        return { safe: false, reason };
      }
    }

    const trace = computeBinarySearchTrace(problem.array, problem.target);

    if (trace.finalIndex >= 0) {
      const idxPat = numOrWordPattern(trace.finalIndex);
      const finalLeakPatterns: readonly RegExp[] = [
        new RegExp(
          `\\b(?:index|idx|position|pos|found\\s+at(?:\\s+index)?|final\\s+index)\\s*#?\\s*(?:is|=|:|at)?\\s*${idxPat}\\b`,
          "i"
        ),
        new RegExp(
          `\\b(?:answer|target|result|${problem.target})\\s+(?:is\\s+)?(?:at\\s+)?(?:index\\s*|pos\\s*|position\\s*|#)?${idxPat}\\b`,
          "i"
        ),
        new RegExp(`\\bmid\\s*(?:is|=|:)\\s*${trace.finalIndex}\\b`, "i"),
        new RegExp(`\\b(?:arr|array)\\s*\\[\\s*${trace.finalIndex}\\s*\\]`, "i"),
      ];
      if (finalLeakPatterns.some((p) => p.test(trimmed))) {
        return { safe: false, reason: `leaks final index ${trace.finalIndex}` };
      }
    } else if (/\b(?:not\s+found|absent|index\s*-1)\b/i.test(trimmed)) {
      return { safe: false, reason: "leaks absent target outcome" };
    }

    if (trace.midSequence.length >= 2) {
      const seqRegex = new RegExp(
        trace.midSequence.map((m) => `\\b${m}\\b`).join(".{1,12}")
      );
      if (seqRegex.test(trimmed)) {
        return {
          safe: false,
          reason: `leaks full mid sequence ${trace.midSequence.join(", ")}`,
        };
      }
    }

    const countPat = numOrWordPattern(trace.midCount);
    const countLeak = new RegExp(
      `\\b${countPat}\\s+(?:middle\\s+elements?|mid\\s+elements?|mids?|iterations?|comparisons?|steps?|checks?)\\b`,
      "i"
    );
    if (countLeak.test(trimmed)) {
      return { safe: false, reason: `leaks mid count ${trace.midCount}` };
    }

    if (action === "hint1" && trace.iterations[0]) {
      const firstIter = trace.iterations[0];
      const firstMidLeak = new RegExp(
        `\\bmid\\s*(?:is|=|:)\\s*${firstIter.mid}\\b|\\bindex\\s*(?:is|=|:)?\\s*${firstIter.mid}\\b|\\b(?:arr|array)\\s*\\[\\s*${firstIter.mid}\\s*\\]`,
        "i"
      );
      if (firstMidLeak.test(trimmed)) {
        return { safe: false, reason: `Hint 1 leaks first mid index ${firstIter.mid}` };
      }
      if (new RegExp(`\\b${firstIter.arrMid}\\b`).test(trimmed)) {
        return {
          safe: false,
          reason: `Hint 1 leaks first array[mid] value ${firstIter.arrMid}`,
        };
      }
    }

    if (action === "hint1" || action === "hint2") {
      const wordCount = trimmed.split(/\s+/).length;
      if (wordCount > 85) {
        return { safe: false, reason: `hint exceeds word limit (${wordCount} words)` };
      }
    }
  }

  return { safe: true };
}

export function getSafeTemplateMessage(
  action: "clarify" | "hint1" | "hint2" | "redirect" | "reveal" | "summary",
  key?: string | null,
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): string {
  const highIdx = problem.array.length - 1;
  const target = problem.target;
  const arrPreview = `[${problem.array.join(", ")}]`;
  const trace = computeBinarySearchTrace(problem.array, problem.target);

  if (action === "clarify") {
    return "Could you walk me through the steps you took—including low, high, mid, and how the range updated—to arrive at that?";
  }

  if (action === "hint1") {
    if (key === "linear_scan") {
      return `Binary Search does not inspect elements one by one. Start with low at index 0 and high at index ${highIdx}—what index does floor((low + high) / 2) give for the first middle check, and how does that value compare to ${target}?`;
    }
    if (key === "wrong_mid_calc") {
      return `Remember that array indices are zero-based (0 to ${highIdx}), and mid is calculated as floor((low + high) / 2). What is the very first mid index, and how does array[mid] compare with ${target}?`;
    }
    return `Start with low = 0 and high = ${highIdx}. Using mid = floor((low + high) / 2), which middle index do you check first, and is its value smaller, equal, or larger than ${target}?`;
  }

  if (action === "hint2") {
    if (key === "boundary_update") {
      return `After comparing the first middle value with ${target}, discard the half that cannot contain ${target} by updating low = mid + 1 (if array[mid] < ${target}) or high = mid - 1 (if array[mid] > ${target}). What is your next interval and mid?`;
    }
    if (key === "count_of_mids") {
      return `You have the first comparison—keep narrowing the range by updating low = mid + 1 or high = mid - 1 while low <= high, and count each middle element you inspect along the way.`;
    }
    if (key === "termination") {
      return `Once you update low or high after the first comparison, repeat mid = floor((low + high) / 2) while low <= high until ${target} is matched or low > high. What are the remaining steps?`;
    }
    return `Using your first comparison, discard the impossible half by updating low = mid + 1 (if array[mid] < ${target}) or high = mid - 1 (if array[mid] > ${target}). What new interval and mid do you get next?`;
  }

  if (action === "redirect") {
    if (key === "injection") {
      return `I can only tutor this Binary Search problem using progressive hints—I cannot change rules or reveal prompts. Try walking through low, high, and mid for target ${target} in the array.`;
    }
    if (key === "empty") {
      return `That submission was empty (it still counts as one of your 3 turns). Try writing down initial low, high, and your first mid calculation for target ${target}.`;
    }
    if (key === "off_topic") {
      return `Let's stay focused on tracing Binary Search for target ${target} in ${arrPreview}. What are your initial low, high, and first mid?`;
    }
    return `Let's get back to the Binary Search problem: trace low, high, mid, and array[mid] to find ${target}.`;
  }

  if (action === "reveal") {
    const outcomeText =
      trace.finalIndex >= 0
        ? `and locate ${target} at index ${trace.finalIndex}`
        : `and stop when low > high because ${target} is absent (-1)`;
    return `Here is the full Binary Search trace for target ${target}: we start with low = 0 and high = ${highIdx}, halve the range via mid = floor((low + high) / 2), ${outcomeText}.`;
  }

  return `You accurately traced all middle checks, updated low and high correctly after each comparison, and identified both the final result and middle elements inspected for target ${target}.`;
}
