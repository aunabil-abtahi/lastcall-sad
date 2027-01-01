import { NextResponse, type NextRequest } from "next/server";
import {
  checkLoginThrottle,
  createSession,
  recordLoginAttempt,
  revokeSessionByRawToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { rejectCrossSiteRequest } from "@/lib/csrf";
import { query } from "@/lib/db";
import { getClientIp, handleApiError } from "@/lib/http";
import type { SellerProfile, User } from "@/lib/types";
import { loginSchema } from "@/lib/validators";

interface UserLoginRow extends User {
  password_hash: string;
  loc_city: string | null;
  loc_area: string | null;
  loc_address_line: string | null;
  sp_id: number | null;
  sp_seller_type: SellerProfile["seller_type"] | null;
  sp_business_name: string | null;
  sp_verification_document_path: string | null;
  sp_verification_status: SellerProfile["verification_status"] | null;
  sp_verified_by: number | null;
  sp_verified_at: string | null;
  sp_rejection_reason: string | null;
  sp_created_at: string | null;
  sp_updated_at: string | null;
}

const DUMMY_BCRYPT_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export async function POST(req: NextRequest) {
  try {
    const crossSite = rejectCrossSiteRequest(req);
    if (crossSite) return crossSite;

    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const ip = getClientIp(req);

    // NFR-SEC-03: Rolling 5-minute per-email & per-IP sign-in throttle
    const throttle = await checkLoginThrottle(parsed.email, ip);
    if (throttle.throttled) {
      return NextResponse.json(
        {
          error: `Too many failed sign-in attempts (${throttle.failures}/${throttle.maxFailures}). Try again in ${throttle.retryAfterSeconds} seconds.`,
          code: "LOGIN_THROTTLED",
          retryAfterSeconds: throttle.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(throttle.retryAfterSeconds) },
        }
      );
    }

    const res = await query<UserLoginRow>(
      `
      SELECT
        u.id, u.full_name, u.email, u.phone, u.password_hash, u.profile_picture_url,
        u.role, u.can_sell_individual, u.location_id, u.terms_accepted,
        u.terms_version, u.terms_accepted_at, u.account_status, u.created_at, u.updated_at,
        loc.city AS loc_city, loc.area AS loc_area, loc.address_line AS loc_address_line,
        sp.id AS sp_id, sp.seller_type AS sp_seller_type, sp.business_name AS sp_business_name,
        sp.verification_document_path AS sp_verification_document_path,
        sp.verification_status AS sp_verification_status,
        sp.verified_by AS sp_verified_by, sp.verified_at AS sp_verified_at,
        sp.rejection_reason AS sp_rejection_reason,
        sp.created_at AS sp_created_at, sp.updated_at AS sp_updated_at
      FROM public.users u
      LEFT JOIN public.locations loc ON loc.id = u.location_id
      LEFT JOIN public.seller_profiles sp ON sp.user_id = u.id
      WHERE u.email = $1
      LIMIT 1
      `,
      [parsed.email]
    );

    const row = res.rows[0];
    if (!row) {
      await verifyPassword(parsed.password, DUMMY_BCRYPT_HASH);
      await recordLoginAttempt(parsed.email, ip, false);
      return NextResponse.json(
        { error: "Invalid email address or password.", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    const validPassword = await verifyPassword(parsed.password, row.password_hash);
    if (!validPassword) {
      await recordLoginAttempt(parsed.email, ip, false);
      return NextResponse.json(
        { error: "Invalid email address or password.", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    // FR-AUTH-02: Reject suspended or blocked accounts
    if (row.account_status !== "active") {
      await recordLoginAttempt(parsed.email, ip, false);
      return NextResponse.json(
        {
          error: `This account is currently ${row.account_status}. Contact LastCall administration.`,
          code: "ACCOUNT_INACTIVE",
        },
        { status: 403 }
      );
    }

    await recordLoginAttempt(parsed.email, ip, true);

    // Rotate any existing session cookie to prevent session fixation
    const existingRawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (existingRawToken) {
      await revokeSessionByRawToken(existingRawToken);
    }

    const session = await createSession(row.id, req);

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

    const response = NextResponse.json({
      user,
      csrfToken: session.csrfToken,
    });
    setSessionCookie(response, session.rawToken, session.maxAgeSeconds);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
