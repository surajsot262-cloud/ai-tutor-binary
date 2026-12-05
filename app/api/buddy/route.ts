import { NextRequest, NextResponse } from "next/server";
import {
  BuddyQuotaError,
  BuddyRunActiveError,
  BuddyValidationError,
  InvalidTokenError,
  handleBuddyRequest,
} from "@/lib/buddy";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 30;

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`buddy:${ip}`);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for Tutor Buddy. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    const rawText = await req.text();
    if (rawText.length > 32_768) {
      return NextResponse.json({ error: "Request payload too large." }, { status: 413 });
    }
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  try {
    const data = await handleBuddyRequest(body);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    if (error instanceof BuddyRunActiveError) {
      // Fairness rule: return 409 with no content when the run is still active
      return new NextResponse(null, { status: 409 });
    }
    if (error instanceof InvalidTokenError || error instanceof BuddyValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof BuddyQuotaError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: "Unable to load Tutor Buddy response." },
      { status: 500 }
    );
  }
}
