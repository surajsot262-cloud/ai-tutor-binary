# Teach, Don't Tell

An AI Learning Companion that tutors **Binary Search** using Socratic questioning, progressive misconception-aware hints, and a deterministic state machine—without ever spoiling the answer.

## 150-Word Project Description

**Teach, Don't Tell** is a Socratic AI learning companion built around a single concept card: tracing Binary Search on a sorted array (`[3, 8, 12, 17, 23, 31, 38, 42, 56]` for target `31`). Instead of handing out answers, the tutor guides learners across up to three turns using at most one neutral clarifying question and two progressive hints tailored to their specific gap. Every rule—turn limits, hint eligibility, mastery labels (*Demonstrated Understanding*, *Developing*, *Getting Started*), and end-of-run next steps—is enforced by a pure deterministic state machine backed by HMAC-signed stateless tokens. Google Gemini serves strictly as a JSON-schema-validated classifier and Socratic text generator, protected by prompt-injection pre-filters, a deterministic numerical cross-check, and an output leak guard with automatic offline fallback. The Developer Dark Mode interface pairs a code-editor practice pane, local scratchpad, and post-run Solution Replay with an accessible diagnostic tutor console.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (`strict`, zero `any`)
- **Styling & Motion:** Tailwind CSS v4 (CSS custom properties), Framer Motion (`prefers-reduced-motion` aware), Lucide icons
- **Fonts:** `Space Grotesk`, `Inter`, `JetBrains Mono` via `next/font/google`
- **LLM & Validation:** Google Gemini API (`@google/genai`) with structured JSON response schemas + `zod`
- **State Security:** Stateless HMAC-SHA256 signed tokens (`STATE_SECRET`)
- **Testing:** Vitest, Testing Library, `axe-core`, Playwright (e2e smoke)

---

## Setup & Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set your keys:
   ```bash
   cp .env.example .env.local
   ```
   Required variables:
   - `GEMINI_API_KEY` — Google AI Studio Gemini API key (server-side only)
   - `GEMINI_MODEL` — Gemini model identifier (e.g., `gemini-3.5-flash-lite`)
   - `STATE_SECRET` — Random secret (>= 32 characters) for signing session tokens

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Run tests & checks:**
   ```bash
   npm run typecheck
   npm test
   npm run test:e2e
   ```

---

## Architecture

```text
+-------------------+       POST /api/start        +----------------------+
|   Browser UI      | <--------------------------> |  Next.js API Routes  |
|  (EditorPane +    |       POST /api/turn         |  (Zod, Rate Limit,   |
|   TutorConsole)   |   { token, turnId, msg }     |   HMAC Verification) |
+-------------------+                              +----------+-----------+
                                                              |
                                                              v
+-------------------+                              +----------+-----------+
|  Guards & Card    | <--------------------------> |  Deterministic       |
|  - Injection regex|                              |  Engine (engine.ts)  |
|  - Cross-check    |                              |  - Turn 1-3 rules    |
|  - Output guard   |                              |  - Hint & label math |
+-------------------+                              +----------+-----------+
                                                              |
                                                   Call A (EVALUATE) &
                                                   Call B (RESPOND)
                                                              |
                                                              v
                                                   +----------+-----------+
                                                   |  Google Gemini API   |
                                                   |  (JSON Schema mode)  |
                                                   |  + Offline Fallback  |
                                                   +----------------------+
```

---

## AI Integration & Prompt Structure

The AI never controls state transitions, turn counters, mastery labels, or next-step recommendations. Every turn uses at most two structured-output (`application/json`) model calls validated with `zod`:

1. **Call A — `EVALUATE` (`lib/prompts.ts`):**
   - Inputs: fixed Concept Card (`lib/conceptCard.ts`), reference answer, recent history (last 4 entries), and the learner input wrapped inside `<learner_message>...</learner_message>` tags.
   - System prompt treats tag contents strictly as untrusted data.
   - Output JSON: `{ intent, checklist: { initialLowHigh, midSequenceCorrect, updatesCorrect, finalIndexCorrect, midCountCorrect, usesLinearScan }, misconception, evidence }`.
   - Skipped automatically when the learner clicks **Show Solution**, submits an empty message, or triggers the injection pre-filter.

2. **Call B — `RESPOND` (`lib/prompts.ts`):**
   - Inputs: the deterministic engine's chosen action (`clarify | hint1 | hint2 | redirect | reveal_explanation | summary_reason`), observed gap, and prior tutor messages (to prevent repeats).
   - Output JSON: `{ message }`.

3. **Defence in Depth (`lib/guards.ts`):**
   - **Injection Pre-filter:** Regex detection for rule-override or prompt-reveal phrases forces `intent = "injection"` before calling the model.
   - **Correctness Cross-Check:** `correct_answer` is accepted only when all 5 checklist items are `true`, `usesLinearScan` is `false`, AND a deterministic number-extraction check confirms mid sequence `4, 6, 5`, final index `5`, and inspection count `3`. On disagreement, the stricter result wins.
   - **Output Guard:** Inspects every `clarify`, `hint1`, `hint2`, and `redirect` response for leaks of `index 5`, `4, 6, 5`, `3 middle elements`, the reference table, or prompt internals. On violation, regenerates once and then falls back to a safe template.
   - **Offline Fallback Mode:** On timeout (`15s`), `429`, `5xx`, or invalid JSON after 1 retry, the server switches to deterministic evaluation and safe template hints with a visible UI banner.

---

## Deterministic Tutoring Flow Table

| Priority | Condition (Turn incremented first, max 3) | Engine Action | Counter / Flag Effect | Mastery Label (if ended) |
| --- | --- | --- | --- | --- |
| 1 | `Show Solution` button or `show_solution_request` | `REVEAL` | `status = ended` | `Getting Started` |
| 2 | Verified `correct_answer` | `SUMMARY` | `status = ended` | `Demonstrated Understanding` (0 hints) / `Developing` (>=1 hint) |
| 3 | `off_topic` / `empty` / `injection` (Turn < 3) | `REDIRECT` | Hints unchanged | — |
| 3b | `off_topic` / `empty` / `injection` (Turn = 3) | `REVEAL` | `status = ended` | `Getting Started` |
| 4 | `needs_clarification` on Turn 1 & `!clarificationUsed` | `CLARIFY` | `clarificationUsed = true`, hints unchanged | — |
| 5a | Incorrect / help / ineligible clarify (Turn < 3, `hintsGiven == 0`) | `HINT 1` | `hintsGiven = 1` | — |
| 5b | Incorrect (Turn = 2, `hintsGiven == 1`, `!clarificationUsed`) | `HINT 2` | `hintsGiven = 2` | — |
| 5c | Incorrect on Turn 3 (or ineligible for Hint 2) | `REVEAL` | `status = ended` | `Getting Started` |

---

## Security & Privacy Notes

- **Server-Side Keys Only:** `GEMINI_API_KEY`, `GEMINI_MODEL`, and `STATE_SECRET` are read strictly in server modules and never exposed to client components, API responses, or git.
- **Tamper-Proof Stateless State:** State lives in an HMAC-SHA256 signed token verified with `crypto.timingSafeEqual`. Forged tokens return `400`; requests against ended runs return `409`; `turnId` ensures idempotent retries; per-IP rate limiting protects `/api/start` and `/api/turn`.
- **Zero PII / Zero Storage:** No database, no analytics, no authentication, and no personal data stored. Refreshing the page intentionally starts a fresh run.

---

## Known Limitations

- **Free-Tier API Quotas:** Under heavy concurrent traffic on the Gemini free tier, rate limits (`429`) or latency spikes may trigger the clearly labelled Offline Fallback Mode.
- **Single Concept Scope:** By design, only the Binary Search Concept Card (`lib/conceptCard.ts`) is supported.
- **Stateless Refresh Behavior:** Because no database or browser storage is used, refreshing the browser resets the current run.
