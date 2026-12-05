import {
  DEFAULT_PRACTICE_PROBLEM,
  binarySearch,
  type PracticeProblem,
  type TraceIteration,
} from "./conceptCard";

export interface ExampleStep {
  readonly iter: number;
  readonly low: number;
  readonly high: number;
  readonly mid: number;
  readonly midValue: number;
  readonly decision: string;
  readonly caption: string;
  readonly eliminatedIndices: readonly number[];
  readonly found: boolean;
}

export interface GeneratedExample {
  readonly array: readonly number[];
  readonly target: number;
  readonly targetType: "present" | "absent";
  readonly steps: readonly ExampleStep[];
  readonly result: number;
  readonly midCount: number;
}

/**
 * Deterministic 32-bit PRNG (Mulberry32) for seedable test generation.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sameArray(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function pickAbsentTarget(
  arr: readonly number[],
  rand: () => number,
  forbiddenTargets: ReadonlySet<number>
): number {
  const arrSet = new Set(arr);
  const candidates: number[] = [];

  for (let v = 1; v <= 99; v += 1) {
    if (!arrSet.has(v) && !forbiddenTargets.has(v)) {
      // Prefer targets near the interior range so the trace takes multiple steps
      if (v > arr[0]! && v < arr[arr.length - 1]!) {
        candidates.push(v);
      }
    }
  }

  if (candidates.length === 0) {
    for (let v = 1; v <= 99; v += 1) {
      if (!arrSet.has(v) && !forbiddenTargets.has(v)) {
        candidates.push(v);
      }
    }
  }

  const chosen = candidates[Math.floor(rand() * candidates.length)];
  return chosen ?? 98;
}

export function traceExampleSteps(
  array: readonly number[],
  target: number
): { steps: readonly ExampleStep[]; result: number; midCount: number } {
  const steps: ExampleStep[] = [];
  let low = 0;
  let high = array.length - 1;
  let iter = 0;

  while (low <= high) {
    iter += 1;
    const mid = Math.floor((low + high) / 2);
    const midValue = array[mid]!;
    const prevLow = low;
    const prevHigh = high;

    if (midValue === target) {
      const eliminatedIndices: number[] = [];
      for (let i = 0; i < array.length; i += 1) {
        if (i !== mid) {
          eliminatedIndices.push(i);
        }
      }
      steps.push({
        iter,
        low: prevLow,
        high: prevHigh,
        mid,
        midValue,
        decision: "Target found",
        caption: `${target} == ${midValue} at index ${mid} — target found`,
        eliminatedIndices,
        found: true,
      });
      return {
        steps,
        result: mid,
        midCount: steps.length,
      };
    }

    if (midValue < target) {
      low = mid + 1;
      const eliminatedIndices: number[] = [];
      for (let i = 0; i < array.length; i += 1) {
        if (i < low || i > prevHigh) {
          eliminatedIndices.push(i);
        }
      }
      const stopped = low > prevHigh;
      steps.push({
        iter,
        low: prevLow,
        high: prevHigh,
        mid,
        midValue,
        decision: `${target} is greater, set low = ${low}`,
        caption: stopped
          ? `${target} > ${midValue}, set low = ${low} (now low > high, search stops)`
          : `${target} > ${midValue}, discard indices ${prevLow}..${mid} and set low = ${low}`,
        eliminatedIndices,
        found: false,
      });
    } else {
      high = mid - 1;
      const eliminatedIndices: number[] = [];
      for (let i = 0; i < array.length; i += 1) {
        if (i < prevLow || i > high) {
          eliminatedIndices.push(i);
        }
      }
      const stopped = prevLow > high;
      steps.push({
        iter,
        low: prevLow,
        high: prevHigh,
        mid,
        midValue,
        decision: `${target} is smaller, set high = ${high}`,
        caption: stopped
          ? `${target} < ${midValue}, set high = ${high} (now low > high, search stops)`
          : `${target} < ${midValue}, discard indices ${mid}..${prevHigh} and set high = ${high}`,
        eliminatedIndices,
        found: false,
      });
    }
  }

  return {
    steps,
    result: -1,
    midCount: steps.length,
  };
}

export function generateExample(options?: {
  seed?: number;
  targetType?: "present" | "absent";
  excludeProblems?: readonly PracticeProblem[];
}): GeneratedExample {
  const rand =
    options?.seed !== undefined ? createSeededRng(options.seed) : Math.random;
  const targetType = options?.targetType ?? "present";

  const forbiddenList: readonly PracticeProblem[] = [
    DEFAULT_PRACTICE_PROBLEM,
    ...(options?.excludeProblems ?? []),
  ];
  const forbiddenTargets = new Set(forbiddenList.map((p) => p.target));

  for (let attempt = 0; attempt < 25; attempt += 1) {
    const length = 7 + Math.floor(rand() * 3); // 7, 8, or 9 distinct integers
    const pool: number[] = [];
    for (let v = 1; v <= 99; v += 1) {
      pool.push(v);
    }

    // Fisher-Yates partial sample so values are guaranteed distinct and in [1, 99]
    const chosen: number[] = [];
    for (let i = 0; i < length; i += 1) {
      const idx = i + Math.floor(rand() * (pool.length - i));
      const tmp = pool[i]!;
      pool[i] = pool[idx]!;
      pool[idx] = tmp;
      chosen.push(pool[i]!);
    }
    chosen.sort((a, b) => a - b);

    const matchesForbiddenArray = forbiddenList.some((p) => sameArray(p.array, chosen));
    if (matchesForbiddenArray) {
      continue;
    }

    let target: number;
    if (targetType === "present") {
      const firstMid = Math.floor((0 + chosen.length - 1) / 2);
      const candidates = chosen.filter(
        (val, idx) => idx !== firstMid && !forbiddenTargets.has(val)
      );
      const fallbackCandidates = chosen.filter((val) => !forbiddenTargets.has(val));
      const pickPool = candidates.length > 0 ? candidates : fallbackCandidates;
      if (pickPool.length === 0) {
        continue;
      }
      target = pickPool[Math.floor(rand() * pickPool.length)]!;
    } else {
      target = pickAbsentTarget(chosen, rand, forbiddenTargets);
    }

    const { steps, result, midCount } = traceExampleSteps(chosen, target);
    const verified = binarySearch(chosen, target);
    if (verified !== result) {
      continue;
    }

    return {
      array: chosen,
      target,
      targetType,
      steps,
      result,
      midCount,
    };
  }

  // Deterministic safe fallback distinct from DEFAULT_PRACTICE_PROBLEM
  const fallbackArr = [4, 11, 19, 25, 34, 48, 63, 77];
  const fallbackTarget = targetType === "present" ? 48 : 30;
  const { steps, result, midCount } = traceExampleSteps(fallbackArr, fallbackTarget);
  return {
    array: fallbackArr,
    target: fallbackTarget,
    targetType,
    steps,
    result,
    midCount,
  };
}

export function exampleToTraceIterations(
  example: GeneratedExample
): readonly TraceIteration[] {
  return example.steps.map((s) => ({
    iter: s.iter,
    low: s.low,
    high: s.high,
    mid: s.mid,
    arrMid: s.midValue,
    decision: s.decision,
    caption: s.caption,
    eliminatedIndices: s.eliminatedIndices,
    found: s.found,
  }));
}
