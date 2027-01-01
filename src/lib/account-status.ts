import type { PoolClient } from "pg";
import { revokeAllUserSessions } from "./auth";
import { voidHoldsForInactiveSeller } from "./listing-lifecycle";
import type { User } from "./types";

type AccountStatus = User["account_status"];

export interface UpdatedAccount {
  id: number;
  full_name: string;
  email: string;
  role: User["role"];
  account_status: AccountStatus;
  can_sell_individual: boolean;
}

/**
 * Single entry point for changing an account's status: updates the user, ends their sessions,
 * releases unpaid holds on their listings and writes an audit row with the admin's reason.
 */
export async function setAccountStatus(
  client: PoolClient,
  params: { userId: number; status: AccountStatus; adminId: number; reason: string | null }
): Promise<UpdatedAccount> {
  const current = await client.query<{ account_status: AccountStatus }>(
    `SELECT account_status FROM public.users WHERE id = $1 FOR UPDATE`,
    [params.userId]
  );
  const previousStatus = current.rows[0]?.account_status;
  if (!previousStatus) {
    throw Object.assign(new Error("User not found."), { httpStatus: 404 });
  }

  const updated = await client.query<UpdatedAccount>(
    `
    UPDATE public.users
    SET account_status = $2
    WHERE id = $1
    RETURNING id, full_name, email, role, account_status, can_sell_individual
    `,
    [params.userId, params.status]
  );

  if (params.status !== "active") {
    await revokeAllUserSessions(params.userId, client);
    await voidHoldsForInactiveSeller(client, params.userId, params.adminId);
  }

  await client.query(
    `
    INSERT INTO public.audit_logs (table_name, record_id, action, actor_id, old_data, new_data)
    VALUES ('users', $1, 'UPDATE', $2, $3::jsonb, $4::jsonb)
    `,
    [
      params.userId,
      params.adminId,
      JSON.stringify({ account_status: previousStatus }),
      JSON.stringify({ account_status: params.status, reason: params.reason }),
    ]
  );

  return updated.rows[0];
}
