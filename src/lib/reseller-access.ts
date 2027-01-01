import type { PoolClient } from "pg";
import type { SellerProfile } from "./types";

/**
 * Buyers may switch on individual reseller access themselves (FR-USER-02), unless an admin
 * rejected their seller profile or is still reviewing it. Returns the existing profile, if any.
 */
export async function assertResellerActivationAllowed(
  client: PoolClient,
  userId: number
): Promise<SellerProfile | null> {
  const res = await client.query<SellerProfile>(
    `SELECT * FROM public.seller_profiles WHERE user_id = $1 FOR UPDATE`,
    [userId]
  );
  const profile = res.rows[0] ?? null;
  if (profile && profile.verification_status !== "approved") {
    throw Object.assign(
      new Error(
        profile.verification_status === "rejected"
          ? "An administrator rejected your seller application, so reseller access cannot be switched on."
          : "Your seller application is still under review. You can switch on reseller access after the decision."
      ),
      { httpStatus: 403, code: "RESELLER_ACCESS_BLOCKED" }
    );
  }
  return profile;
}
