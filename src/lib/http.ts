import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodIssue } from "zod";
import { DatabaseNotConfiguredError, isPgErrorCode } from "./db";
import { stripRequirementCodes } from "./format";

/** Names the field, because zod's default texts ("Required", "Number must be ...") do not. */
function describeValidationIssue(issue: ZodIssue | undefined): string {
  if (!issue) return "Validation failed.";
  const message = stripRequirementCodes(issue.message);
  const isGeneric = /^(Required|Number must|String must|Array must|Expected|Invalid)/.test(message);
  const field = issue.path.filter((part) => typeof part === "string").join(" ");
  if (!isGeneric || !field) return message;
  const label = field
    .replace(/_minor\b/, "")
    .replace(/_(at|id)\b/, "")
    .replace(/_/g, " ");
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${message}`;
}

export function getClientIp(req: NextRequest): string | null {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || null;
}

export function parsePositiveIntId(raw: string | undefined | null): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

/** Escapes `%`, `_` and `\` so user text is matched literally inside an ILIKE pattern. */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof SyntaxError) {
    return NextResponse.json(
      { error: "The request body is not valid JSON.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  if (err instanceof DatabaseNotConfiguredError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.statusCode }
    );
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "httpStatus" in err &&
    typeof (err as { httpStatus: unknown }).httpStatus === "number"
  ) {
    const customErr = err as { httpStatus: number; message?: string; code?: string };
    return NextResponse.json(
      {
        error: stripRequirementCodes(customErr.message ?? "Request rejected."),
        ...(customErr.code ? { code: customErr.code } : {}),
      },
      { status: customErr.httpStatus }
    );
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_form";
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return NextResponse.json(
      {
        error: describeValidationIssue(err.issues[0]),
        code: "VALIDATION_ERROR",
        details: { fieldErrors },
      },
      { status: 400 }
    );
  }

  if (isPgErrorCode(err, "23505")) {
    const detail = (err as { constraint?: string; detail?: string }).constraint ?? "";
    if (detail.includes("uq_canonical_ref_active_or_sold")) {
      return NextResponse.json(
        {
          error:
            "This ticket or PNR reference is already listed or sold on LastCall. If it is your own expired listing, withdraw that one first.",
          code: "DUPLICATE_CANONICAL_REF",
        },
        { status: 409 }
      );
    }
    if (detail.includes("users_email_key")) {
      return NextResponse.json(
        { error: "An account with this email address already exists.", code: "EMAIL_EXISTS" },
        { status: 409 }
      );
    }
    if (detail.includes("users_phone_key")) {
      return NextResponse.json(
        { error: "An account with this phone number already exists.", code: "PHONE_EXISTS" },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "A conflicting record already exists.", code: "CONFLICT" },
      { status: 409 }
    );
  }

  if (isPgErrorCode(err, "23514")) {
    // Our own triggers raise readable messages; a plain CHECK failure only names the constraint
    const constraint = (err as { constraint?: string }).constraint;
    if (constraint) console.error("[api] check constraint failed:", constraint, err);
    const msg =
      !constraint && err instanceof Error && err.message
        ? stripRequirementCodes(err.message)
        : "That change is not allowed in the record's current state. Refresh and try again.";
    return NextResponse.json({ error: msg, code: "CONSTRAINT_VIOLATION" }, { status: 400 });
  }

  if (isPgErrorCode(err, "23503")) {
    return NextResponse.json(
      { error: "Referenced record does not exist or cannot be removed while linked.", code: "REFERENCE_ERROR" },
      { status: 400 }
    );
  }

  // Log the cause here; the response must never carry stack traces or secrets (NFR-SEC-10)
  console.error("[api] unexpected error:", err);
  return NextResponse.json(
    { error: "An unexpected server error occurred. Please try again.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
