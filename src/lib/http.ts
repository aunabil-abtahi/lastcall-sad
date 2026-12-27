import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { DatabaseNotConfiguredError, isPgErrorCode } from "./db";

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

export function handleApiError(err: unknown): NextResponse {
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
        error: customErr.message ?? "Request rejected.",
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
        error: err.issues[0]?.message ?? "Validation failed.",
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
            "Duplicate canonical ticket or PNR reference detected across active or sold units (FR-EVENT-03 / FR-BUS-02).",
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
    const msg =
      err instanceof Error && err.message
        ? err.message
        : "Database integrity constraint rejected this operation.";
    return NextResponse.json({ error: msg, code: "CONSTRAINT_VIOLATION" }, { status: 400 });
  }

  if (isPgErrorCode(err, "23503")) {
    return NextResponse.json(
      { error: "Referenced record does not exist or cannot be removed while linked.", code: "REFERENCE_ERROR" },
      { status: 400 }
    );
  }

  // Never leak stack traces, DB credentials, or secrets in API responses (NFR-SEC-10)
  return NextResponse.json(
    { error: "An unexpected server error occurred. Please try again.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
