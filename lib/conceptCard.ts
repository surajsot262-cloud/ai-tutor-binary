export type ObservedGap =
  | "linear_scan"
  | "wrong_mid_calc"
  | "boundary_update"
  | "termination"
  | "count_of_mids"
  | "sorted_requirement"
  | "none";

export interface PracticeProblem {
  readonly array: readonly number[];
  readonly target: number;
}

export interface TraceIteration {
  readonly iter: number;
  readonly low: number;
  readonly high: number;
  readonly mid: number;
  readonly arrMid: number;
  readonly decision: string;
  readonly caption: string;
  readonly eliminatedIndices: readonly number[];
  readonly found: boolean;
}

export interface ComputedTrace {
  readonly iterations: readonly TraceIteration[];
  readonly finalIndex: number;
  readonly midCount: number;
  readonly midSequence: readonly number[];
  readonly summaryLine: string;
}

export const DEFAULT_PRACTICE_PROBLEM: PracticeProblem = {
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 31,
};

export function validatePracticeProblem(
  array: readonly number[],
  target: number
): { valid: true; problem: PracticeProblem } | { valid: false; error: string } {
  if (!Array.isArray(array) || array.length < 3 || array.length > 12) {
    return {
      valid: false,
      error: "Array must contain between 3 and 12 integers.",
    };
  }

  for (let i = 0; i < array.length; i += 1) {
    const val = array[i];
    if (val === undefined || !Number.isInteger(val) || !Number.isFinite(val)) {
      return { valid: false, error: "All array elements must be whole numbers." };
    }
    if (val < -999 || val > 9999) {
      return {
        valid: false,
        error: "Array values must be between -999 and 9999.",
      };
    }
    if (i > 0) {
      const prev = array[i - 1]!;
      if (val <= prev) {
        return {
          valid: false,
          error: "Array must be strictly sorted in ascending order with distinct values.",
        };
      }
    }
  }

  if (!Number.isInteger(target) || !Number.isFinite(target) || target < -999 || target > 9999) {
    return {
      valid: false,
      error: "Target must be a whole number between -999 and 9999.",
    };
  }

  return {
    valid: true,
    problem: { array: [...array], target },
  };
}

export function computeBinarySearchTrace(
  array: readonly number[],
  target: number
): ComputedTrace {
  const iterations: TraceIteration[] = [];
  const midSequence: number[] = [];
  let low = 0;
  let high = array.length - 1;
  let finalIndex = -1;
  let iter = 0;

  while (low <= high) {
    iter += 1;
    const mid = Math.floor((low + high) / 2);
    const arrMid = array[mid]!;
    midSequence.push(mid);

    const prevLow = low;
    const prevHigh = high;

    if (arrMid === target) {
      finalIndex = mid;
      const eliminatedIndices: number[] = [];
      for (let idx = 0; idx < array.length; idx += 1) {
        if (idx !== mid) {
          eliminatedIndices.push(idx);
        }
      }
      iterations.push({
        iter,
        low: prevLow,
        high: prevHigh,
        mid,
        arrMid,
        decision: "Target found",
        caption: `${target} == ${arrMid} at index ${mid} — target found after ${iter} middle element${iter === 1 ? "" : "s"} inspected`,
        eliminatedIndices,
        found: true,
      });
      break;
    }

    if (arrMid < target) {
      low = mid + 1;
      const eliminatedIndices: number[] = [];
      for (let idx = 0; idx < array.length; idx += 1) {
        if (idx < low || idx > prevHigh) {
          eliminatedIndices.push(idx);
        }
      }
      const nextStops = low > prevHigh;
      iterations.push({
        iter,
        low: prevLow,
        high: prevHigh,
        mid,
        arrMid,
        decision: `${target} is greater, set low = ${low}`,
        caption: nextStops
          ? `${target} > ${arrMid}, set low = ${low} (now low > high, search stops)`
          : `${target} > ${arrMid}, so discard indices ${prevLow}..${mid} and set low = ${low}`,
        eliminatedIndices,
        found: false,
      });
    } else {
      high = mid - 1;
      const eliminatedIndices: number[] = [];
      for (let idx = 0; idx < array.length; idx += 1) {
        if (idx < prevLow || idx > high) {
          eliminatedIndices.push(idx);
        }
      }
      const nextStops = prevLow > high;
      iterations.push({
        iter,
        low: prevLow,
        high: prevHigh,
        mid,
        arrMid,
        decision: `${target} is smaller, set high = ${high}`,
        caption: nextStops
          ? `${target} < ${arrMid}, set high = ${high} (now low > high, search stops)`
          : `${target} < ${arrMid}, so discard indices ${mid}..${prevHigh} and set high = ${high}`,
        eliminatedIndices,
        found: false,
      });
    }
  }

  const midCount = iterations.length;
  const summaryLine =
    finalIndex >= 0
      ? `Found at index ${finalIndex}, ${midCount} middle element${midCount === 1 ? "" : "s"} inspected, success.`
      : `Target ${target} absent (low > high), ${midCount} middle element${midCount === 1 ? "" : "s"} inspected, result -1.`;

  return {
    iterations,
    finalIndex,
    midCount,
    midSequence,
    summaryLine,
  };
}

export function generateNewPracticeProblem(
  current?: PracticeProblem
): PracticeProblem {
  const lengthOptions = [7, 8, 9, 10] as const;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const len = lengthOptions[Math.floor(Math.random() * lengthOptions.length)] ?? 9;
    const arr: number[] = [];
    let val = Math.floor(Math.random() * 6) + 2;
    for (let i = 0; i < len; i += 1) {
      arr.push(val);
      val += Math.floor(Math.random() * 7) + 3;
    }

    // Pick a target in the array that requires 2-3 iterations when possible
    const candidateIndices = arr
      .map((_, idx) => idx)
      .filter((idx) => idx !== Math.floor((0 + arr.length - 1) / 2));
    const chosenIdx =
      candidateIndices[Math.floor(Math.random() * candidateIndices.length)] ?? 0;
    const target = arr[chosenIdx]!;

    const isSame =
      current &&
      current.target === target &&
      current.array.length === arr.length &&
      current.array.every((v, idx) => v === arr[idx]);

    if (!isSame) {
      return { array: arr, target };
    }
  }

  return {
    array: [2, 6, 11, 15, 20, 26, 33, 41, 49],
    target: 26,
  };
}

export const CONCEPT_CARD = {
  topic: "Binary Search",
  learningObjective:
    "Explain how Binary Search works on a sorted array, trace the changes to low/high, and identify the target's position.",
  notes: [
    "Binary Search finds an element in a SORTED collection by repeatedly halving the search range.",
    "1) low = first index, high = last index.",
    "2) mid = floor((low + high) / 2).",
    "3) If array[mid] == target: found. If array[mid] < target: low = mid + 1. If array[mid] > target: high = mid - 1.",
    "4) Repeat while low <= high.",
    "5) If low > high: target is absent.",
  ],
  points: [
    "Input must be sorted ascending",
    "Zero-based indexing",
    "Each iteration eliminates about half the range",
    "Time complexity O(log n)",
    "Auxiliary space O(1) iterative",
    "All elements assumed distinct",
  ],
  practiceProblem: {
    array: DEFAULT_PRACTICE_PROBLEM.array,
    target: DEFAULT_PRACTICE_PROBLEM.target,
    taskItems: [
      "1. Initial low and high indices",
      "2. mid index and array[mid] in every iteration",
      "3. How low/high change after each comparison",
      "4. The final index where the target is found",
      "5. The number of middle elements inspected",
    ] as readonly string[],
  },
  referenceIterations: computeBinarySearchTrace(
    DEFAULT_PRACTICE_PROBLEM.array,
    DEFAULT_PRACTICE_PROBLEM.target
  ).iterations,
  referenceResult: {
    finalIndex: 5,
    midCount: 3,
    midSequence: [4, 6, 5] as readonly number[],
    summaryLine: "Found at index 5, 3 middle elements inspected, success.",
  },
  evaluationCheckpoints: [
    "Why sorted input is required",
    "How mid is calculated",
    "Why half can be discarded",
    "How low/high update",
    "Why it stops when found or low > high",
  ],
  hintGuidelines: {
    hint1:
      "Guide the learner to calculate the first middle index using floor((low + high) / 2) and compare array[mid] with the target (do NOT state the mid index or the answer).",
    hint2:
      "Help the learner narrow the remaining range by updating low or high based on the first comparison, WITHOUT revealing the final answer.",
  },
  extension: "Trace a search on a sorted array where the target is absent (until low > high).",
} as const;

export const NEXT_STEP_BY_GAP: Record<ObservedGap, string> = {
  linear_scan:
    "Compare checking elements one by one against Binary Search's rule: jump to mid = floor((low + high) / 2) and discard half of the remaining sorted range each step.",
  wrong_mid_calc:
    "Practice computing mid = floor((low + high) / 2) with zero-based indices on small [low, high] intervals before comparing array[mid] to the target.",
  boundary_update:
    "Review how low and high move past mid after each comparison: set low = mid + 1 when array[mid] < target, and high = mid - 1 when array[mid] > target.",
  termination:
    "Trace the stopping condition `while low <= high`: verify when the loop stops on an exact match versus when low > high signals the target is absent.",
  count_of_mids:
    "Walk through each iteration row by row and count only the array[mid] values inspected—each halving step adds 1 to the inspection count.",
  sorted_requirement:
    "Check why Binary Search requires a sorted ascending array: only sorted order guarantees that discarding the left or right half cannot drop the target.",
  none: CONCEPT_CARD.extension,
};

export function formatReferenceTableMarkdown(
  problem: PracticeProblem = DEFAULT_PRACTICE_PROBLEM
): string {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  const header =
    "| Iter | low | high | mid | arr[mid] | Decision |\n| --- | --- | --- | --- | --- | --- |";
  const rows = trace.iterations.map(
    (r) => `| ${r.iter} | ${r.low} | ${r.high} | ${r.mid} | ${r.arrMid} | ${r.decision} |`
  );
  return `${header}\n${rows.join("\n")}\n\nResult: ${trace.summaryLine}`;
}

export function binarySearch(arr: readonly number[], target: number): number {
  let low = 0;
  let high = arr.length - 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const val = arr[mid];
    if (val === undefined) {
      return -1;
    }
    if (val === target) {
      return mid;
    }
    if (val < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return -1;
}
