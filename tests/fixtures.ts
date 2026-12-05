import { CONCEPT_CARD } from "@/lib/conceptCard";

export const FIXTURE_FULLY_CORRECT =
  "low = 0, high = 8. Iteration 1: mid = 4, array[4] = 23, 31 is greater, so low = 5. Iteration 2: mid = 6, array[6] = 38, 31 is smaller, so high = 5. Iteration 3: mid = 5, array[5] = 31, found at index 5. Three middle elements inspected.";

export const FIXTURE_PARTIAL_INCORRECT =
  "The first mid is 4 and the value is 23. Since 31 is bigger I go right. It ends at index 5.";

export const FIXTURE_LINEAR_SCAN_INCORRECT =
  "Binary Search checks 3, 8, 12, 17, 23 and 31 one by one, so 6 elements are inspected.";

export const BINARY_SEARCH_CASES: readonly {
  arr: readonly number[];
  target: number;
  expected: number;
}[] = [
  { arr: CONCEPT_CARD.practiceProblem.array, target: 31, expected: 5 },
  { arr: [2, 5, 9, 14, 18, 21, 27], target: 2, expected: 0 },
  { arr: [2, 5, 9, 14, 18, 21, 27], target: 27, expected: 6 },
  { arr: [1, 4, 7, 10, 13], target: 6, expected: -1 },
  { arr: [], target: 9, expected: -1 },
  { arr: [8], target: 8, expected: 0 },
];
