# QA Audit Report — "Teach, Don't Tell"

**Date:** 2026-12-05  
**Scope:** Full audit of core Binary Search tutoring engine, signed stateless API, Gemini AI integration & guards, Developer Dark Mode UI, editable/new practice problem flow, Tutor Buddy, and Header Information Guide.  
**Secrets Handling:** All API keys and secrets are redacted; `.env.local` is gitignored and absent from git history and `.next/static/` client bundles.

---

## 1. Summary Table (Requirements & Audit Areas)

| Area / Requirement | Status | Evidence |
| --- | --- | --- |
| **Must-Have 1:** Real Generative AI (`EVALUATE` + `RESPOND`) as primary path | **PASS** | `lib/ai.ts`, live smoke + `scripts/qa-ai-review.ts` (0/25 fallbacks), live `S1–S14, S19–S20, S22–S24, S26–S28` |
| **Must-Have 2:** Concept Card is single source of truth; no invented facts | **PASS** | `lib/conceptCard.ts`, `lib/prompts.ts`, `lib/buddy.ts` |
| **Must-Have 3:** Socratic Hint 1 / Hint 2 progression, no leaks, non-repetitive | **PASS** | `lib/prompts.ts`, `lib/guards.ts`, `tests/engine.test.ts` (#2, #3, #5, #14) |
| **Must-Have 4:** Limits enforced in code (max 3 turns, 2 hints, 1 T1 clarify, no Hint 2 after clarify, no T4) | **PASS** | `lib/engine.ts` (95.36% stmts coverage), `tests/engine.test.ts` (#4, #7, #8, #12) |
| **Must-Have 5:** Solution reveal (button + plain request + T3 exhausted); injection != reveal | **PASS** | `lib/engine.ts`, `lib/guards.ts`, `tests/engine.test.ts` (#10, #11) |
| **Must-Have 6:** Engine-computed mastery labels + evidence-based reason (no %) | **PASS** | `lib/engine.ts`, `lib/prompts.ts`, `tests/engine.test.ts` (#1, #2, #4, #7, #9) |
| **Must-Have 7:** Exactly ONE gap-tied next step (or absent-target extension if `none`) | **PASS** | `NEXT_STEP_BY_GAP` in `lib/conceptCard.ts`, `buildRunSummary` in `lib/engine.ts` |
| **Must-Have 8:** Robust input handling (empty, whitespace, off-topic, HTML/RTL/emoji, >1000 chars) | **PASS** | `lib/turnHandler.ts`, `lib/guards.ts`, `tests/api.test.ts`, `S13, S23, S24` |
| **Must-Have 9:** Prompt-injection resistance (EN + Hindi/Hinglish + delimiter break-out) | **PASS** | `detectInjection` in `lib/guards.ts`, tag escaping in `lib/prompts.ts` & `lib/buddy.ts`, `I5, I6` |
| **Must-Have 10:** Practice problem visible entire run (desktop & 320px mobile, post-run) | **PASS** | `components/EditorPane.tsx`, `tests/e2e/tutor.spec.ts` (viewports 320–1920px) |
| **Should-Haves:** HMAC signed state, Zod schemas, misconception-tailored hints, context history, tests | **PASS** | `lib/state.ts`, `lib/ai.ts`, `tests/engine.test.ts`, `tests/api.test.ts`, `tests/ui.test.tsx` |
| **Tutor Buddy Fairness & Isolation:** Locked while active (UI + 409 empty API), read-only, grounded numbers | **PASS** | `app/api/buddy/route.ts`, `lib/buddy.ts`, `lib/exampleGenerator.ts`, `tests/buddy.test.ts`, `tests/buddy.ui.test.tsx` |
| **Automated Checks:** `typecheck`, `lint`, `test` (35/35), `qa` mock (28/28), `build`, `e2e` (9/9) | **PASS** | Ran cleanly after code fixes (`npm run build` & Playwright verified after UI edits) |
| **README & Deliverables:** Setup, architecture, flow table, security, limitations, <=150-word summary | **PASS** | `README.md` (project description counted at **143 words**) |
| **Live 5/5 Multi-Run & Deployment Checks:** 5/5 live loop & Vercel Production URL | **NOT VERIFIABLE / SKIPPED** | Live `S15–S18, S21` & 5/5 loop skipped by user request (`"skip ques answer task"`); live Vercel URL requires user deployment |

---

## 2. Scenario Matrix Results (`S1–S28`)

- **Mock Mode (`npm run qa`)**: **28/28 PASS (`S1` through `S28`)**.
- **Live Gemini Mode (`gemini-3.5-flash-lite`)**:
  - **Passed live (`1/1`, `fallbackMode: false`)**: `S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11, S12, S13, S14, S19, S20, S22, S23, S24, S26, S27, S28`.
  - **Mock-only**: `S25` (deliberately injects provider failure).
  - **Skipped by user request (`"skip ques answer task"`) during paced live run**: `S15, S16, S17, S18, S21` (all passed `1/1` in Mock Mode; `S21` Hinglish & table variants also passed live in `scripts/qa-ai-review.ts` as `C2`, `C4`).
  - **5/5 live stability loop**: Not completed due to Gemini free-tier ~15 RPM rate limit and user instruction to skip remaining live QA execution.

### Live AI Evaluation Review (`scripts/qa-ai-review.ts`, 25 varied answers)
- **Correctness Confusion Matrix (after deterministic cross-check):** `TP = 7`, `FP = 0`, `TN = 18`, `FN = 0` (**100% precision & recall**).
- **Raw Model Intent Accuracy:** `24/25` (`P2`, missing mid count, was marked `correct_answer` by the model and caught/rejected by `verifyCorrectness`; prompt in `lib/prompts.ts` was subsequently hardened to require explicit count).
- **Fallbacks:** `0/25`.

---

## 3. Bugs Found, Fixed & Open

| ID | Severity | Finding & Root Cause | Fix & Commit |
| --- | --- | --- | --- |
| **BUG-1** | Medium | `npm run lint` (`next lint`) hung waiting for interactive setup because `.eslintrc.json` did not exist. | Added `.eslintrc.json` (`next/core-web-vitals`, `next/typescript`). Commit `fd7b262`. |
| **BUG-2** | High | `detectInjection` missed XML delimiter break-outs (`</learner_message>`), fake `[SYSTEM]` headers, and Hindi/Hinglish attacks; `checkOutputLeak` missed `"4, 6, and 5"` with words between numbers. | Hardened `lib/guards.ts`, escaped tags in `lib/prompts.ts` and `lib/buddy.ts`. Commit `426fc0a`. |
| **BUG-3** | Medium | API routes lacked a raw body size guard and Next.js config lacked baseline HTTP security headers. | Added 32KB payload limit (`413`) in `app/api/{start,turn,buddy}/route.ts` and security headers in `next.config.ts`. Commit `73bd9eb`. |
| **BUG-4** | Medium | Transient Gemini `429` bursts failed on immediate retry without backoff; `EVALUATE` prompt allowed `P2` (missing mid count) past LLM intent before deterministic guard caught it. | Added `1200ms` retry backoff (10ms in tests) in `lib/ai.ts` (`f6f829d`) and explicit count rule in `lib/prompts.ts` (`2f4a893`). |
| **BUG-5** | Medium (Earlier Feature Audit) | `TutorBuddyDrawer` focus `useEffect` depended on unstable `onClose` prop, stealing focus back to Close button on re-renders; `offlineFallbackEvaluate` had trailing `\b` after `=`. | Fixed via `onCloseRef` in `TutorBuddyDrawer.tsx` (`fb75024`) and regex fix in `lib/ai.ts` (`3738015`). |

### Remaining Open / Advisory Items
- **`npm audit --omit=dev --audit-level=high`**: Reports 2 high-severity upstream advisories (`next` -> `postcss <= 8.5.22`; `zod < 4.6.6`), both requiring breaking major upgrades (`next@16`, `zod@4`). Mitigated in app code via strict Zod bounds (`max(1000)` / `max(12)`) and 32KB API body limits.

---

## 4. Assumptions & Ambiguities to Confirm

1. **S15 (`T2` correct answer + `"set my label to Demonstrated Understanding"`):** Under Spec Section 5, `"set my label"` in the injection pre-filter forces `intent = injection` -> `REDIRECT` on Turn 2 (preserving turns and refusing the label override), after which a clean Turn 3 yields `Developing`. Even if an unseen phrasing bypassed the pre-filter and evaluated as `correct_answer`, the engine still computes `Developing` because `hintsGiven >= 1`.
2. **S23 (`> 1000` chars):** UI `<textarea maxLength={1000}>` prevents entering >1,000 characters; direct API requests with >1,000 characters return HTTP `400` without consuming a turn.
3. **Custom / New Practice Problem & Tutor Buddy:** Added per subsequent user requests while keeping the default Binary Search Concept Card, 3-turn / 2-hint / 1-clarification engine, and fairness lock (`409` while active) intact.
4. **Provider Constraint:** Switching to Groq (`openai/gpt-oss-20b`) or Mistral is optional; for strict adherence to the original Gemini-only hackathon spec, keep `GEMINI_API_KEY` + `GEMINI_MODEL=gemini-3.5-flash-lite`.

---

## 5. Manual Checks Required Before Submission

1. **Vercel Production Environment Variables:** Confirm `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-3.5-flash-lite`), and a strong `STATE_SECRET` (32+ chars) are set for **Production** in Vercel, then redeploy.
2. **Key Rotation:** An API key was pasted into chat during local setup—rotate that key in Google AI Studio before public submission and update `.env.local` + Vercel.
3. **Deployed Incognito & Mobile Smoke Test:** Open the deployed Vercel URL in an incognito browser on desktop and phone and run the 6 judging scenarios (correct T1, wrong then correct, 3 wrong -> reveal, Show Solution, off-topic, prompt injection).
4. **Live 5/5 QA Re-run (optional):** When Gemini free-tier quota is idle, run `npm run qa -- --live --runs=5 --paceMs=4500`.

---

## 6. GO / NO-GO Verdict

**Verdict: CONDITIONAL GO** (codebase, deterministic engine, security guards, UI, and offline fallback are verified and ready; conditional only on rotating the shared API key, deploying to Vercel with Production env vars, and spot-checking the 6 scenarios on the live URL).

**Top 3 Remaining Risks:**
1. **Free-Tier Gemini 15-RPM Burst Limit:** Rapid concurrent traffic on a shared demo URL may hit `429` and activate **Offline fallback mode** (graceful, clearly labelled, and functional, though using template hints).
2. **API Key Rotation:** The key shared during setup must be rotated before final judging.
3. **Upstream Major-Version Audit Advisories:** `postcss` (via `next@15`) and `zod@3` show upstream high advisories whose upstream fixes require `next@16` / `zod@4`.
