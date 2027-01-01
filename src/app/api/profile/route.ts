import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, requireAuth } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { assertResellerActivationAllowed } from "@/lib/reseller-access";
import { profileUpdateSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: false });
    if (authRes.response) return authRes.response;

    return NextResponse.json({ user: authRes.auth.user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authRes = await requireAuth(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = profileUpdateSchema.parse(body);

    const normalizedPhone =
      parsed.phone === undefined
        ? undefined
        : parsed.phone && parsed.phone.trim().length > 0
          ? parsed.phone.trim()
          : null;

    await withTransaction(
      async (client) => {
        const updates: string[] = [];
        const values: unknown[] = [];

        if (parsed.full_name !== undefined) {
          values.push(parsed.full_name);
          updates.push(`full_name = $${values.length}`);
        }
        if (normalizedPhone !== undefined) {
          values.push(normalizedPhone);
          updates.push(`phone = $${values.length}`);
        }
        if (parsed.location_id !== undefined) {
          values.push(parsed.location_id);
          updates.push(`location_id = $${values.length}`);
        }
        // FR-USER-02: Registered buyers may self-activate individual reseller access
        if (parsed.can_sell_individual !== undefined) {
          if (parsed.can_sell_individual && !authRes.auth.user.can_sell_individual) {
            await assertResellerActivationAllowed(client, authRes.auth.user.id);
          }
          values.push(parsed.can_sell_individual);
          updates.push(`can_sell_individual = $${values.length}`);
        }

        if (updates.length > 0) {
          values.push(authRes.auth.user.id);
          await client.query(
            `UPDATE public.users SET ${updates.join(", ")} WHERE id = $${values.length}`,
            values
          );
        }
      },
      { actorId: authRes.auth.user.id }
    );

    const refreshed = await getAuthContext(req);
    return NextResponse.json({ user: refreshed?.user ?? authRes.auth.user });
  } catch (err) {
    return handleApiError(err);
  }
}
