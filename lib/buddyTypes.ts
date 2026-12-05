import type { GeneratedExample } from "./exampleGenerator";

export type BuddyTab = "explain" | "example" | "mistakes" | "doubts";

export type BuddyLanguage = "en" | "hi" | "hinglish";

export type BuddyMode = "explain" | "example" | "mistakes" | "doubt";

export type SimplicityLevel = 1 | 2;

export interface BuddySection {
  readonly heading: string;
  readonly text: string;
}

export interface BuddyGlossaryItem {
  readonly term: string;
  readonly meaning: string;
}

export interface BuddyStructuredContent {
  readonly title: string;
  readonly sections: readonly BuddySection[];
  readonly glossary: readonly BuddyGlossaryItem[];
}

export interface BuddyUsage {
  readonly examplesUsed: number;
  readonly maxExamples: 3;
  readonly doubtsUsed: number;
  readonly maxDoubts: 3;
  readonly modelCallsUsed: number;
  readonly maxModelCalls: 8;
}

export interface BuddyApiRequest {
  token: string;
  mode: BuddyMode;
  language: BuddyLanguage;
  simplicityLevel?: SimplicityLevel;
  targetType?: "present" | "absent";
  question?: string;
  seed?: number;
}

export interface BuddyApiResponse {
  mode: BuddyMode;
  language: BuddyLanguage;
  simplicityLevel: SimplicityLevel;
  content: BuddyStructuredContent;
  example?: GeneratedExample;
  fallbackMode: boolean;
  cached: boolean;
  refused?: boolean;
  usage: BuddyUsage;
}

export const BUDDY_DOUBT_CHIPS: readonly string[] = [
  "What is low and high?",
  "Why must the array be sorted?",
  "Why do we do mid + 1 or mid - 1?",
  "When does the search stop?",
  "What does O(log n) mean?",
];
