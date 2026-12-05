export type ObservedGap =
  | "linear_scan"
  | "wrong_mid_calc"
  | "boundary_update"
  | "termination"
  | "count_of_mids"
  | "sorted_requirement"
  | "none";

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
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56] as readonly number[],
    target: 31,
    taskItems: [
      "1. Initial low and high indices",
      "2. mid index and array[mid] in every iteration",
      "3. How low/high change after each comparison",
      "4. The final index where the target is found",
      "5. The number of middle elements inspected",
    ] as readonly string[],
  },
  referenceIterations: [
    {
      iter: 1,
      low: 0,
      high: 8,
      mid: 4,
      arrMid: 23,
      decision: "31 is greater, set low = 5",
      caption: "31 > 23, so discard indices 0..4 and set low = 5",
      eliminatedIndices: [0, 1, 2, 3, 4],
      found: false,
    },
    {
      iter: 2,
      low: 5,
      high: 8,
      mid: 6,
      arrMid: 38,
      decision: "31 is smaller, set high = 5",
      caption: "31 < 38, so discard indices 6..8 and set high = 5",
      eliminatedIndices: [0, 1, 2, 3, 4, 6, 7, 8],
      found: false,
    },
    {
      iter: 3,
      low: 5,
      high: 5,
      mid: 5,
      arrMid: 31,
      decision: "Target found",
      caption: "31 == 31 at index 5 — target found after 3 middle elements inspected",
      eliminatedIndices: [0, 1, 2, 3, 4, 6, 7, 8],
      found: true,
    },
  ] as readonly TraceIteration[],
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

export function formatReferenceTableMarkdown(): string {
  const header = "| Iter | low | high | mid | arr[mid] | Decision |\n| --- | --- | --- | --- | --- | --- |";
  const rows = CONCEPT_CARD.referenceIterations.map(
    (r) => `| ${r.iter} | ${r.low} | ${r.high} | ${r.mid} | ${r.arrMid} | ${r.decision} |`
  );
  return `${header}\n${rows.join("\n")}\n\nResult: ${CONCEPT_CARD.referenceResult.summaryLine}`;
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
