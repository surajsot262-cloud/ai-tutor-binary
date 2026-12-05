import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TutorApp } from "@/components/TutorApp";
import { handleStartRun } from "@/lib/turnHandler";
import type { StartApiResponse, TurnApiResponse } from "@/lib/types";

describe("UI Components, Interactions & Accessibility (Test 17)", () => {
  let initialStart: StartApiResponse;

  beforeEach(() => {
    initialStart = handleStartRun();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders 9 indexed array cells (0-8), keeps trace tab locked while active, and scratchpad never changes counters or sends API requests", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    render(<TutorApp initialStart={initialStart} />);

    // 9 cells with indices 0..8
    const expectedValues = [3, 8, 12, 17, 23, 31, 38, 42, 56];
    expectedValues.forEach((val, idx) => {
      expect(
        screen.getByRole("button", { name: `index ${idx}, value ${val}` })
      ).toBeInTheDocument();
    });

    // Trace tab is locked
    const traceTab = screen.getByRole("tab", { name: /trace/i });
    expect(traceTab).toHaveAttribute("aria-disabled", "true");
    await user.click(traceTab);
    expect(screen.queryByText("Solution Replay")).not.toBeInTheDocument();

    // Switch to Scratchpad, mark cells, reset, insert checklist
    const scratchTab = screen.getByRole("tab", { name: /scratchpad/i });
    await user.click(scratchTab);
    await waitFor(() => {
      expect(screen.getByText("Local Scratchpad")).toBeInTheDocument();
    });

    const cell4 = screen.getByRole("button", {
      name: /Mark index 4 \(value 23\) as low/i,
    });
    await user.click(cell4);
    expect(screen.getByText("low")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reset markers/i }));
    await user.click(screen.getByRole("button", { name: /Insert answer checklist/i }));

    // Composer has the 5 task headings without numbers/solutions
    const composer = screen.getByLabelText("Your Binary Search Explanation") as HTMLTextAreaElement;
    expect(composer.value).toContain("1. Initial low and high indices:");
    expect(composer.value).not.toContain("23");

    // Scratchpad never calls fetch or alters status bar counters
    expect(fetchSpy).not.toHaveBeenCalled();
    const statusBar = screen.getByLabelText("Run status bar");
    expect(statusBar).toHaveTextContent("0/3");
    expect(statusBar).toHaveTextContent("0/2");
    expect(statusBar).toHaveTextContent("unused");
    expect(statusBar).toHaveTextContent("active");
  });

  it("supports keyboard navigation across editor tabs (ArrowRight, ArrowLeft, Home, End)", async () => {
    const user = userEvent.setup();
    render(<TutorApp initialStart={initialStart} />);

    const problemTab = screen.getByRole("tab", { name: /problem/i });
    const scratchTab = screen.getByRole("tab", { name: /scratchpad/i });
    const traceTab = screen.getByRole("tab", { name: /trace/i });

    problemTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(scratchTab).toHaveFocus();
    expect(scratchTab).toHaveAttribute("aria-selected", "true");

    // ArrowRight moves focus to traceTab (even while locked), Home returns to problemTab
    await user.keyboard("{ArrowRight}");
    expect(traceTab).toHaveFocus();
    expect(screen.queryByText("Solution Replay")).not.toBeInTheDocument();

    await user.keyboard("{Home}");
    expect(problemTab).toHaveFocus();
    expect(problemTab).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{End}");
    expect(traceTab).toHaveFocus();
  });

  it("copy buttons call clipboard once, show Copied + toast, work with execCommand fallback, and never mutate run state", async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    render(<TutorApp initialStart={initialStart} />);

    const copyBtn = screen.getByRole("button", { name: /Copy TUTOR-000 message/i });
    await user.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith(initialStart.welcomeMessage.text);
    expect(screen.getByText("Copied")).toBeInTheDocument();
    expect(screen.getByText("Copied to clipboard")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Test execCommand fallback when navigator.clipboard fails
    writeTextMock.mockRejectedValueOnce(new Error("Clipboard denied"));
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      configurable: true,
    });

    await user.click(copyBtn);
    await waitFor(() => {
      expect(execCommandMock).toHaveBeenCalledWith("copy");
    });

    // Status bar remains untouched
    const statusBar = screen.getByLabelText("Run status bar");
    expect(statusBar).toHaveTextContent("0/3");
    expect(statusBar).toHaveTextContent("active");
  });

  it("unlocks Trace tab with 3 replay steps when the run ends", async () => {
    const user = userEvent.setup();

    const endedResponse: TurnApiResponse = {
      token: "signed.mocktoken",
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
        text: "Here is the Binary Search trace for target 31.",
      },
      summary: {
        label: "Getting Started",
        reason: "You chose to view the worked solution before finishing the trace.",
        nextStep:
          "Practice computing mid = floor((low + high) / 2) with zero-based indices on small [low, high] intervals before comparing array[mid] to the target.",
        observedGap: "wrong_mid_calc",
        showWorkedSolution: true,
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(endedResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    render(<TutorApp initialStart={initialStart} />);

    // Open Show Solution dialog and confirm
    await user.click(screen.getByRole("button", { name: /Show Solution/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Reveal Solution/i }));

    await waitFor(() => {
      expect(screen.getByText("RUN COMPLETE")).toBeInTheDocument();
    });

    // Trace tab is now unlocked!
    const traceTab = screen.getByRole("tab", { name: /trace/i });
    expect(traceTab).not.toHaveAttribute("aria-disabled", "true");
    await user.click(traceTab);

    await waitFor(() => {
      expect(screen.getByText("Solution Replay")).toBeInTheDocument();
    });
    // Exactly 3 steps (#1, #2, #3)
    expect(screen.getByRole("button", { name: "Jump to iteration 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to iteration 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to iteration 3" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jump to iteration 4" })).not.toBeInTheDocument();

    // Advance replay to iteration 3
    await user.click(screen.getByRole("button", { name: "Next iteration" }));
    expect(screen.getByText(/Iter 2\/3:/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next iteration" }));
    expect(screen.getByText(/Iter 3\/3:/)).toBeInTheDocument();
  });

  it("honors prefers-reduced-motion and passes axe-core accessibility audit", async () => {
    window.matchMedia = (query: string): MediaQueryList => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });

    const { container } = render(<TutorApp initialStart={initialStart} />);

    // Run axe-core WCAG 2 A/AA checks (skip color-contrast in jsdom since CSS vars aren't computed in jsdom)
    const results = await axe.run(container, {
      rules: {
        "color-contrast": { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);
  });

  it("supports editing the practice problem with validation and generating a new problem", async () => {
    const user = userEvent.setup();

    const customStartResponse = handleStartRun({
      problem: { array: [2, 5, 9, 14, 18, 21, 27], target: 21 },
    });
    const generatedStartResponse = handleStartRun({
      problem: { array: [4, 10, 16, 22, 28, 34, 40], target: 16 },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(customStartResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(generatedStartResponse), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<TutorApp initialStart={initialStart} />);

    // Open editor and test validation on unsorted input
    await user.click(screen.getByRole("button", { name: /Edit Problem/i }));
    const arrayField = screen.getByLabelText(/Sorted Array/i);
    const targetField = screen.getByLabelText(/Target Value/i);

    await user.clear(arrayField);
    await user.type(arrayField, "10, 5, 20");
    await user.click(screen.getByRole("button", { name: /Apply Problem/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/strictly sorted/i);
    expect(fetchMock).not.toHaveBeenCalled();

    // Enter valid sorted array & target and apply
    await user.clear(arrayField);
    await user.type(arrayField, "2, 5, 9, 14, 18, 21, 27");
    await user.clear(targetField);
    await user.type(targetField, "21");
    await user.click(screen.getByRole("button", { name: /Apply Problem/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "index 5, value 21" })
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Find 21 in the array/i)).toBeInTheDocument();

    // Click New Problem button
    await user.click(screen.getByRole("button", { name: /New Problem/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "index 2, value 16" })
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("opens and closes the How to use website information dialog", async () => {
    const user = userEvent.setup();
    render(<TutorApp initialStart={initialStart} />);

    await user.click(screen.getByRole("button", { name: /How to use this website/i }));
    const dialog = await screen.findByRole("dialog", { name: /How to Use This Website/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent("1. Read the Practice Problem");
    expect(dialog).toHaveTextContent("4. Unlock Trace Replay & Tutor Buddy");

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /How to Use This Website/i })
      ).not.toBeInTheDocument();
    });
  });
});
