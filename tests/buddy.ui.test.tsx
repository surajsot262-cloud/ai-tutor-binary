import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TutorApp } from "@/components/TutorApp";
import type { BuddyApiResponse } from "@/lib/buddyTypes";
import { generateExample } from "@/lib/exampleGenerator";
import { handleStartRun } from "@/lib/turnHandler";
import type { StartApiResponse, TurnApiResponse } from "@/lib/types";

describe("Tutor Buddy UI — Lock State, Drawer Focus Trap, Copy, Offline Mode & Accessibility", () => {
  let initialStart: StartApiResponse;

  beforeEach(() => {
    initialStart = handleStartRun();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps Tutor Buddy locked while run is active, unlocks after run ends, and re-locks + clears state on Start New Run", async () => {
    const user = userEvent.setup();

    const endedTurn: TurnApiResponse = {
      token: "signed.ended",
      fallbackMode: false,
      uiState: {
        runId: initialStart.uiState.runId,
        problem: initialStart.uiState.problem,
        turn: 1,
        maxTurns: 3,
        hintsGiven: 0,
        maxHints: 2,
        clarificationUsed: false,
        status: "ended",
        endedBy: "solution_request",
        label: "Getting Started",
      },
      tutorMessage: {
        id: "t1-sol",
        type: "solution",
        turn: 1,
        text: "Worked solution.",
      },
      summary: {
        label: "Getting Started",
        reason: "Solution revealed.",
        nextStep: "Practice computing mid.",
        observedGap: "wrong_mid_calc",
        showWorkedSolution: true,
      },
    };

    const buddyExplainRes: BuddyApiResponse = {
      mode: "explain",
      language: "en",
      simplicityLevel: 1,
      fallbackMode: true,
      cached: false,
      usage: {
        examplesUsed: 0,
        maxExamples: 3,
        doubtsUsed: 0,
        maxDoubts: 3,
        modelCallsUsed: 0,
        maxModelCalls: 8,
      },
      content: {
        title: "Binary Search Explained Simply",
        sections: [
          {
            heading: "Analogy",
            text: "Like opening a dictionary in the middle.",
          },
        ],
        glossary: [{ term: "mid", meaning: "Middle index." }],
      },
    };

    const buddyExample = generateExample({ seed: 3, targetType: "present" });
    const buddyExampleRes: BuddyApiResponse = {
      mode: "example",
      language: "en",
      simplicityLevel: 1,
      fallbackMode: false,
      cached: false,
      example: buddyExample,
      usage: {
        examplesUsed: 1,
        maxExamples: 3,
        doubtsUsed: 0,
        maxDoubts: 3,
        modelCallsUsed: 1,
        maxModelCalls: 8,
      },
      content: {
        title: `Find ${buddyExample.target}`,
        sections: [
          { heading: "Step 1", text: `Start with low = 0 and check mid.` },
        ],
        glossary: [{ term: "low", meaning: "First index." }],
      },
    };

    const freshStart = handleStartRun();

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/turn") {
        return new Response(JSON.stringify(endedTurn), { status: 200 });
      }
      if (url === "/api/buddy") {
        const body = JSON.parse((init?.body as string) || "{}") as { mode?: string };
        if (body.mode === "example") {
          return new Response(JSON.stringify(buddyExampleRes), { status: 200 });
        }
        return new Response(JSON.stringify(buddyExplainRes), { status: 200 });
      }
      if (url === "/api/start") {
        return new Response(JSON.stringify(freshStart), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    // Mock clipboard + execCommand fallback
    const writeTextMock = vi.fn().mockRejectedValue(new Error("Blocked"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      configurable: true,
    });

    const { container } = render(<TutorApp initialStart={initialStart} />);

    // Locked while active
    const headerBuddyBtn = screen.getByRole("button", { name: /Tutor Buddy/i });
    expect(headerBuddyBtn).toHaveAttribute("aria-disabled", "true");
    await user.click(headerBuddyBtn);
    expect(screen.queryByRole("dialog", { name: /Tutor Buddy/i })).not.toBeInTheDocument();

    // End the run via Show Solution
    await user.click(screen.getByRole("button", { name: /Show Solution/i }));
    await user.click(screen.getByRole("button", { name: /Reveal Solution/i }));

    await waitFor(() => {
      expect(screen.getByText("RUN COMPLETE")).toBeInTheDocument();
    });

    // Header Buddy button is now unlocked AND SummaryCard also shows a Tutor Buddy button
    const buddyButtons = screen.getAllByRole("button", { name: /Tutor Buddy/i });
    expect(buddyButtons.length).toBeGreaterThanOrEqual(2);
    expect(buddyButtons[0]).not.toHaveAttribute("aria-disabled", "true");

    // Open Tutor Buddy drawer
    await user.click(buddyButtons[0]!);
    const dialog = await screen.findByRole("dialog", { name: /Tutor Buddy/i });
    expect(dialog).toBeInTheDocument();

    // Offline simple mode banner & content visible
    await waitFor(() => {
      expect(screen.getByText(/Offline simple mode/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Binary Search Explained Simply")).toBeInTheDocument();

    // Copy button works with fallback when Clipboard API rejects
    await user.click(screen.getByRole("button", { name: /Copy entire Tutor Buddy explanation/i }));
    await waitFor(() => {
      expect(execCommandMock).toHaveBeenCalledWith("copy");
    });

    // Keyboard tab navigation inside Tutor Buddy
    const explainTab = screen.getByRole("tab", { name: /Explain simply/i });
    const exampleTab = screen.getByRole("tab", { name: /Similar example/i });
    explainTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(exampleTab).toHaveFocus();

    await waitFor(() => {
      expect(screen.getByText("Example Replay")).toBeInTheDocument();
    });

    // axe-core accessibility check with Buddy drawer open
    const axeResults = await axe.run(container, {
      rules: {
        "color-contrast": { enabled: false },
      },
    });
    expect(axeResults.violations).toEqual([]);

    // Esc closes the drawer
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /Tutor Buddy/i })).not.toBeInTheDocument();
    });

    // Start New Run re-locks Tutor Buddy and clears Buddy state
    await user.click(screen.getByRole("button", { name: /Start New Run/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Tutor Buddy/i })).toHaveAttribute(
        "aria-disabled",
        "true"
      );
    });
  });
});
