import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as startPost } from "@/app/api/start/route";
import { POST as turnPost } from "@/app/api/turn/route";
import { resetRateLimitForTesting } from "@/lib/rateLimit";
import { clearTurnDedupForTesting } from "@/lib/turnHandler";
import type { StartApiResponse, TurnApiResponse } from "@/lib/types";

function jsonRequest(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "127.0.0.1",
    },
    body: JSON.stringify(body),
  });
}

describe("Next.js API Routes (/api/start & /api/turn)", () => {
  beforeEach(() => {
    resetRateLimitForTesting();
    clearTurnDedupForTesting();
  });

  it("POST /api/start returns signed token, initial uiState, and welcome message with no hints", async () => {
    const res = await startPost(jsonRequest("http://localhost/api/start", {}));
    expect(res.status).toBe(200);
    const data = (await res.json()) as StartApiResponse;
    expect(data.token).toContain(".");
    expect(data.uiState.turn).toBe(0);
    expect(data.uiState.hintsGiven).toBe(0);
    expect(data.uiState.status).toBe("active");
    expect(data.welcomeMessage.type).toBe("welcome");
    expect(data.welcomeMessage.text).not.toContain("index 5");
  });

  it("POST /api/turn returns 400 on forged token and 400 on >1000 chars", async () => {
    const startRes = await startPost(jsonRequest("http://localhost/api/start", {}));
    const startData = (await startRes.json()) as StartApiResponse;

    const forgedRes = await turnPost(
      jsonRequest("http://localhost/api/turn", {
        token: `${startData.token}tamper`,
        turnId: "t1",
        message: "hello",
        action: "message",
      })
    );
    expect(forgedRes.status).toBe(400);

    const tooLongRes = await turnPost(
      jsonRequest("http://localhost/api/turn", {
        token: startData.token,
        turnId: "t2",
        message: "a".repeat(1001),
        action: "message",
      })
    );
    expect(tooLongRes.status).toBe(400);
  });

  it("POST /api/turn returns 409 when called on an ended run", async () => {
    const startRes = await startPost(jsonRequest("http://localhost/api/start", {}));
    const startData = (await startRes.json()) as StartApiResponse;

    const revealRes = await turnPost(
      jsonRequest("http://localhost/api/turn", {
        token: startData.token,
        turnId: "t-reveal",
        message: "",
        action: "show_solution",
      })
    );
    expect(revealRes.status).toBe(200);
    const revealData = (await revealRes.json()) as TurnApiResponse;
    expect(revealData.uiState.status).toBe("ended");

    const fourthRes = await turnPost(
      jsonRequest("http://localhost/api/turn", {
        token: revealData.token,
        turnId: "t-after-end",
        message: "one more try",
        action: "message",
      })
    );
    expect(fourthRes.status).toBe(409);
  });

  it("POST /api/start accepts custom problem, mode='new', and rejects unsorted arrays with 400", async () => {
    const customRes = await startPost(
      jsonRequest("http://localhost/api/start", {
        problem: { array: [10, 20, 30, 40, 50], target: 40 },
      })
    );
    expect(customRes.status).toBe(200);
    const customData = (await customRes.json()) as StartApiResponse;
    expect(customData.uiState.problem).toEqual({
      array: [10, 20, 30, 40, 50],
      target: 40,
    });
    expect(customData.welcomeMessage.text).toContain("40");

    const newRes = await startPost(
      jsonRequest("http://localhost/api/start", { mode: "new" })
    );
    expect(newRes.status).toBe(200);
    const newData = (await newRes.json()) as StartApiResponse;
    expect(newData.uiState.problem.array.length).toBeGreaterThanOrEqual(3);

    const badRes = await startPost(
      jsonRequest("http://localhost/api/start", {
        problem: { array: [30, 10, 20], target: 10 },
      })
    );
    expect(badRes.status).toBe(400);
  });

  it("enforces 32KB payload limits (413) and per-IP rate limiting (429)", async () => {
    const startRes = await startPost(jsonRequest("http://localhost/api/start", {}));
    const startData = (await startRes.json()) as StartApiResponse;

    const hugeReq = new NextRequest("http://localhost/api/turn", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.99",
      },
      body: JSON.stringify({
        token: startData.token,
        turnId: "huge-1",
        message: "a".repeat(33_000),
        action: "message",
      }),
    });
    const hugeRes = await turnPost(hugeReq);
    expect(hugeRes.status).toBe(413);

    // Trigger rate limit (>60 requests from same IP)
    let hit429 = false;
    for (let i = 0; i < 65; i += 1) {
      const r = await startPost(
        new NextRequest("http://localhost/api/start", {
          method: "POST",
          headers: { "x-forwarded-for": "10.0.0.77" },
          body: "{}",
        })
      );
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});
