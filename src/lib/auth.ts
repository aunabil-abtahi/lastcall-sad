import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { getAppConfig } from "./config";
import { generateCsrfToken, validateCsrfRequest } from "./csrf";
import { query } from "./db";
import { getClientIp } from "./http";
import type { ListingCategory, SellerProfile, SellerType, User } from "./types";

export const SESSION_COOKIE_NAME = "lastcall_session";
const BCRYPT_ROUNDS = 10;

export interface AuthContext {
  user: User;
  sessionId: number;
  csrfToken: string;
  rawToken: string;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  if (!plainPassword || !passwordHash) return false;
  return bcrypt.compare(plainPassword, passwordHash);
}

function shouldUseSecureCookie(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return (process.env.APP_URL ?? "").toLowerCase().startsWith("https://");
}

export function setSessionCookie(
  res: NextResponse,
  rawToken: string,
  maxAgeSeconds: number
): void {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(),
    path: "/",
    maxAge: 0,
  });
}

/**
 * Checks rolling 5-minute failed sign-in throttle for an account identifier AND optional IP (NFR-SEC-03).
 */
export async function checkLoginThrottle(
  identifier: string,
  ipAddress?: string | null
): Promise<{
  throttled: boolean;
  failures: number;
  maxFailures: number;
  windowMinutes: number;
  retryAfterSeconds: number;
}> {
  const cfg = await getAppConfig();
  const normalized = identifier.toLowerCase().trim();
  const maxIpFailures = Math.max(cfg.login_throttle_max_failures * 3, 15);

  const [emailRes, ipRes] = await Promise.all([
    query<{ fail_count: number; oldest_attempt: string | null }>(
      `
      SELECT
        COUNT(*)::INT AS fail_count,
        MIN(attempted_at) AS oldest_attempt
      FROM public.login_attempts
      WHERE identifier = $1
        AND succeeded = FALSE
        AND attempted_at > NOW() - ($2::INT * INTERVAL '1 minute')
      `,
      [normalized, cfg.login_throttle_window_minutes]
    ),
    ipAddress
      ? query<{ fail_count: number; oldest_attempt: string | null }>(
          `
          SELECT
            COUNT(*)::INT AS fail_count,
            MIN(attempted_at) AS oldest_attempt
          FROM public.login_attempts
          WHERE ip_address = $1
            AND succeeded = FALSE
            AND attempted_at > NOW() - ($2::INT * INTERVAL '1 minute')
          `,
          [ipAddress, cfg.login_throttle_window_minutes]
        )
      : Promise.resolve({ rows: [{ fail_count: 0, oldest_attempt: null }] }),
  ]);

  const emailRow = emailRes.rows[0];
  const emailFailures = Number(emailRow?.fail_count ?? 0);
  const emailThrottled = emailFailures >= cfg.login_throttle_max_failures;

  const ipRow = ipRes.rows[0];
  const ipFailures = Number(ipRow?.fail_count ?? 0);
  const ipThrottled = Boolean(ipAddress) && ipFailures >= maxIpFailures;

  const throttled = emailThrottled || ipThrottled;
  const activeOldest = emailThrottled ? emailRow?.oldest_attempt : ipRow?.oldest_attempt;

  let retryAfterSeconds = 0;
  if (throttled && activeOldest) {
    const windowEndsMs =
      new Date(activeOldest).getTime() + cfg.login_throttle_window_minutes * 60_000;
    retryAfterSeconds = Math.max(1, Math.ceil((windowEndsMs - Date.now()) / 1000));
  }

  return {
    throttled,
    failures: emailThrottled ? emailFailures : ipFailures,
    maxFailures: emailThrottled ? cfg.login_throttle_max_failures : maxIpFailures,
    windowMinutes: cfg.login_throttle_window_minutes,
    retryAfterSeconds,
  };
}

export async function recordLoginAttempt(
  identifier: string,
  ipAddress: string | null,
  succeeded: boolean
): Promise<void> {
  await query(
    `
    INSERT INTO public.login_attempts (identifier, ip_address, succeeded, attempted_at)
    VALUES ($1, $2, $3, NOW())
    `,
    [identifier.toLowerCase().trim(), ipAddress, succeeded]
  );
}

/**
 * Creates a brand-new rotated server-side session in public.sessions (NFR-SEC-08 / NFR-SEC-11).
 */
export async function createSession(
  userId: number,
  req: NextRequest,
  client?: PoolClient
): Promise<{
  sessionId: number;
  rawToken: string;
  csrfToken: string;
  maxAgeSeconds: number;
}> {
  const cfg = await getAppConfig(client);
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateCsrfToken();
  const ip = getClientIp(req);
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 300) || null;

  const sql = `
    INSERT INTO public.sessions (
      token_hash, user_id, csrf_token, created_at, last_active_at,
      expires_at, absolute_expires_at, ip_address, user_agent
    )
    VALUES (
      $1, $2, $3, NOW(), NOW(),
      NOW() + ($4::INT * INTERVAL '1 minute'),
      NOW() + ($5::INT * INTERVAL '1 hour'),
      $6, $7
    )
    RETURNING id
  `;
  const params = [
    tokenHash,
    userId,
    csrfToken,
    cfg.session_idle_minutes,
    cfg.session_absolute_hours,
    ip,
    ua,
  ];

  const res = client
    ? await client.query<{ id: number }>(sql, params)
    : await query<{ id: number }>(sql, params);

  return {
    sessionId: res.rows[0].id,
    rawToken,
    csrfToken,
    maxAgeSeconds: cfg.session_absolute_hours * 3600,
  };
}

export async function revokeSessionByRawToken(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await query(
    `UPDATE public.sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
}

export async function revokeAllUserSessions(
  userId: number,
  client?: PoolClient
): Promise<void> {
  const sql = `UPDATE public.sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`;
  if (client) {
    await client.query(sql, [userId]);
  } else {
    await query(sql, [userId]);
  }
}

interface SessionUserRow {
  session_id: number;
  csrf_token: string;
  last_active_at: string;
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  profile_picture_url: string | null;
  role: User["role"];
  can_sell_individual: boolean;
  location_id: number | null;
  terms_accepted: boolean;
  terms_version: string | null;
  terms_accepted_at: string | null;
  account_status: User["account_status"];
  created_at: string;
  updated_at: string;
  loc_city: string | null;
  loc_area: string | null;
  loc_address_line: string | null;
  sp_id: number | null;
  sp_seller_type: SellerType | null;
  sp_business_name: string | null;
  sp_verification_document_path: string | null;
  sp_verification_status: SellerProfile["verification_status"] | null;
  sp_verified_by: number | null;
  sp_verified_at: string | null;
  sp_rejection_reason: string | null;
  sp_created_at: string | null;
  sp_updated_at: string | null;
}

function mapSessionRowToUser(row: SessionUserRow): User {
  const user: User = {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    profile_picture_url: row.profile_picture_url,
    role: row.role,
    can_sell_individual: row.can_sell_individual,
    location_id: row.location_id,
    location: row.location_id
      ? {
          id: row.location_id,
          city: row.loc_city ?? "",
          area: row.loc_area ?? "",
          address_line: row.loc_address_line,
        }
      : null,
    terms_accepted: row.terms_accepted,
    terms_version: row.terms_version,
    terms_accepted_at: row.terms_accepted_at,
    account_status: row.account_status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    seller_profile: row.sp_id
      ? {
          id: row.sp_id,
          user_id: row.id,
          seller_type: row.sp_seller_type!,
          business_name: row.sp_business_name,
          verification_document_path: row.sp_verification_document_path,
          verification_status: row.sp_verification_status!,
          verified_by: row.sp_verified_by,
          verified_at: row.sp_verified_at,
          rejection_reason: row.sp_rejection_reason,
          created_at: row.sp_created_at!,
          updated_at: row.sp_updated_at!,
        }
      : null,
  };
  return user;
}

export async function getAuthContext(req?: NextRequest): Promise<AuthContext | null> {
  let rawToken: string | undefined;
  if (req) {
    rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const cookieStore = await cookies();
    rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!rawToken || rawToken.length < 32) return null;
  const tokenHash = hashSessionToken(rawToken);
  const cfg = await getAppConfig();

  const res = await query<SessionUserRow>(
    `
    SELECT
      s.id AS session_id,
      s.csrf_token,
      s.last_active_at,
      u.id, u.full_name, u.email, u.phone, u.profile_picture_url,
      u.role, u.can_sell_individual, u.location_id,
      u.terms_accepted, u.terms_version, u.terms_accepted_at,
      u.account_status, u.created_at, u.updated_at,
      loc.city AS loc_city, loc.area AS loc_area, loc.address_line AS loc_address_line,
      sp.id AS sp_id, sp.seller_type AS sp_seller_type, sp.business_name AS sp_business_name,
      sp.verification_document_path AS sp_verification_document_path,
      sp.verification_status AS sp_verification_status,
      sp.verified_by AS sp_verified_by, sp.verified_at AS sp_verified_at,
      sp.rejection_reason AS sp_rejection_reason,
      sp.created_at AS sp_created_at, sp.updated_at AS sp_updated_at
    FROM public.sessions s
    JOIN public.users u ON u.id = s.user_id
    LEFT JOIN public.locations loc ON loc.id = u.location_id
    LEFT JOIN public.seller_profiles sp ON sp.user_id = u.id
    WHERE s.token_hash = $1
      AND s.revoked_at IS NULL
      AND s.expires_at > NOW()
      AND s.absolute_expires_at > NOW()
      AND u.account_status = 'active'
    LIMIT 1
    `,
    [tokenHash]
  );

  const row = res.rows[0];
  if (!row) return null;

  // Slide idle timeout capped at absolute_expires_at (NFR-SEC-08), throttled to once per 60s
  const lastActiveMs = Date.parse(row.last_active_at);
  if (Number.isNaN(lastActiveMs) || Date.now() - lastActiveMs >= 60_000) {
    await query(
      `
      UPDATE public.sessions
      SET last_active_at = NOW(),
          expires_at = LEAST(NOW() + ($2::INT * INTERVAL '1 minute'), absolute_expires_at)
      WHERE id = $1
      `,
      [row.session_id, cfg.session_idle_minutes]
    );
  }

  return {
    user: mapSessionRowToUser(row),
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    rawToken,
  };
}

export async function requireAuth(
  req: NextRequest,
  options?: { csrf?: boolean }
): Promise<{ auth: AuthContext; response?: undefined } | { auth?: undefined; response: NextResponse }> {
  const auth = await getAuthContext(req);
  if (!auth) {
    return {
      response: NextResponse.json(
        { error: "Authentication required. Please sign in.", code: "UNAUTHORIZED" },
        { status: 401 }
      ),
    };
  }

  const shouldCheckCsrf = options?.csrf ?? req.method !== "GET";
  if (shouldCheckCsrf) {
    const csrfError = validateCsrfRequest(req, auth.csrfToken);
    if (csrfError) {
      return { response: csrfError };
    }
  }

  return { auth };
}

export function isApprovedSeller(
  user: User,
  options?: { allowedTypes?: SellerType[]; allowIndividual?: boolean }
): boolean {
  if (user.role === "admin") return true;
  const allowIndividual = options?.allowIndividual ?? true;
  if (allowIndividual && user.can_sell_individual) {
    if (!options?.allowedTypes || options.allowedTypes.includes("individual_ticket_seller")) {
      return true;
    }
  }
  const sp = user.seller_profile;
  if (sp && sp.verification_status === "approved") {
    if (!options?.allowedTypes) return true;
    return options.allowedTypes.includes(sp.seller_type);
  }
  return false;
}

export function canUserSellCategory(user: User, category: ListingCategory): boolean {
  if (user.role === "admin") return true;
  const approvedType =
    user.seller_profile?.verification_status === "approved"
      ? user.seller_profile.seller_type
      : null;

  switch (category) {
    case "food":
      // FR-FOOD-01: commercial food_business sellers only
      return approvedType === "food_business";
    case "event_ticket":
      return (
        user.can_sell_individual ||
        approvedType === "event_organizer" ||
        approvedType === "individual_ticket_seller"
      );
    case "bus_ticket":
      return (
        user.can_sell_individual ||
        approvedType === "bus_operator" ||
        approvedType === "individual_ticket_seller"
      );
    case "train_ticket":
    case "coupon":
    case "voucher":
      // Draft-only forms open to any active seller or individual reseller
      return user.can_sell_individual || approvedType !== null || user.role === "seller";
    default:
      return false;
  }
}

export async function requireSeller(
  req: NextRequest,
  options?: { csrf?: boolean; allowedTypes?: SellerType[]; allowIndividual?: boolean }
): Promise<{ auth: AuthContext; response?: undefined } | { auth?: undefined; response: NextResponse }> {
  const res = await requireAuth(req, { csrf: options?.csrf });
  if (res.response) return res;

  if (!isApprovedSeller(res.auth.user, options)) {
    return {
      response: NextResponse.json(
        {
          error:
            "Seller permissions required. Complete Seller KYC or activate individual reseller access.",
          code: "FORBIDDEN_SELLER",
        },
        { status: 403 }
      ),
    };
  }

  return res;
}

export async function requireAdmin(
  req: NextRequest,
  options?: { csrf?: boolean }
): Promise<{ auth: AuthContext; response?: undefined } | { auth?: undefined; response: NextResponse }> {
  const res = await requireAuth(req, { csrf: options?.csrf });
  if (res.response) return res;

  if (res.auth.user.role !== "admin") {
    return {
      response: NextResponse.json(
        { error: "Administrator privileges required (NFR-SEC-02).", code: "FORBIDDEN_ADMIN" },
        { status: 403 }
      ),
    };
  }

  return res;
}
