import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getAppConfig, setAppSetting } from "@/lib/config";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { runMaintenanceSweep } from "@/lib/maintenance";
import { adminDemoStudioSchema } from "@/lib/validators";

/**
 * GET /api/admin/demo-studio
 * Returns live app_settings (NFR-MNT-01) and current demo dataset counts for viva demos.
 */
export async function GET(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: false });
    if (authRes.response) return authRes.response;

    const [config, statsRes, nowRes] = await Promise.all([
      getAppConfig(),
      query<{
        demo_listings: number;
        live_catalogue: number;
        expiring_soon: number;
        pending_review: number;
        train_nid_drafts: number;
        active_holds: number;
      }>(
        `
        SELECT
          (SELECT COUNT(*)::INT FROM public.listings WHERE is_demo = TRUE) AS demo_listings,
          (SELECT COUNT(*)::INT FROM public.view_public_catalogue) AS live_catalogue,
          (SELECT COUNT(*)::INT FROM public.view_public_catalogue WHERE sales_cutoff_at <= NOW() + INTERVAL '60 minutes') AS expiring_soon,
          (SELECT COUNT(*)::INT FROM public.listings WHERE listing_status = 'pending_review') AS pending_review,
          (SELECT COUNT(*)::INT FROM public.listings WHERE category = 'train_ticket' AND listing_status = 'draft') AS train_nid_drafts,
          (SELECT COUNT(*)::INT FROM public.orders WHERE order_status = 'held') AS active_holds
        `
      ),
      query<{ now: string }>("SELECT NOW()::TEXT AS now"),
    ]);

    return NextResponse.json({
      config,
      demoStats: statsRes.rows[0],
      serverNow: nowRes.rows[0]?.now ?? new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/admin/demo-studio
 * FR-ADM-02 & NFR-MNT-01:
 * - update_config: live-updates default_hold_minutes in app_settings (e.g. 10m -> 1m)
 * - run_sweep: triggers idempotent runMaintenanceSweep and returns transitioned counts
 * - seed_demo: safely refreshes timestamps & availability on is_demo=TRUE fixtures for live viva demos
 */
export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAdmin(req, { csrf: true });
    if (authRes.response) return authRes.response;

    const body = await req.json();
    const parsed = adminDemoStudioSchema.parse(body);

    if (parsed.action === "update_config") {
      if (!parsed.default_hold_minutes) {
        return NextResponse.json(
          { error: "default_hold_minutes (1..60) is required." },
          { status: 400 }
        );
      }
      await setAppSetting(
        "default_hold_minutes",
        String(parsed.default_hold_minutes),
        authRes.auth.user.id,
        "Default checkout reservation hold duration in minutes (FR-ORDER-02 / NFR-MNT-01)"
      );
      const config = await getAppConfig();
      return NextResponse.json({
        ok: true,
        action: "update_config",
        config,
        message: `Updated default_hold_minutes to ${config.default_hold_minutes} minutes.`,
      });
    }

    if (parsed.action === "run_sweep") {
      const sweep = await runMaintenanceSweep(undefined, authRes.auth.user.id);
      return NextResponse.json({
        ok: true,
        action: "run_sweep",
        sweep,
        message: `Maintenance sweep finished: ${sweep.expired_holds} hold(s) expired, ${sweep.released_units} unit(s) released, ${sweep.missed_orders} order(s) marked missed, ${sweep.expired_listings} listing(s) expired.`,
      });
    }

    // seed_demo: safely refresh future windows on is_demo=TRUE listings without violating sold-unit immutability
    const refreshed = await withTransaction(
      async (client) => {
        // Refresh demo food listings (make sourdough urgent < 45m, others 4-6h ahead)
        const foodDemo = await client.query<{ id: number; title: string }>(
          `SELECT id, title FROM public.listings WHERE is_demo = TRUE AND category = 'food' ORDER BY id ASC`
        );
        let refreshedCount = 0;

        for (const f of foodDemo.rows) {
          const isUrgent = f.title.toLowerCase().includes("sourdough");
          const cutoffMins = isUrgent ? 45 : 300;
          const pickupEndMins = isUrgent ? 50 : 360;
          const suitMins = isUrgent ? 90 : 480;

          // Update unit fulfilment deadlines FIRST so trg_guard_sale_unit_invariants always passes (cutoff <= deadline)
          await client.query(
            `
            UPDATE public.sale_units
            SET fulfilment_deadline_at = NOW() + ($2::INT * INTERVAL '1 minute'),
                unit_status = CASE WHEN unit_status = 'unavailable' AND sold_order_id IS NULL THEN 'available' ELSE unit_status END
            WHERE listing_id = $1 AND unit_status <> 'sold'
            `,
            [f.id, pickupEndMins]
          );

          await client.query(
            `
            UPDATE public.listings
            SET sales_cutoff_at = NOW() + ($2::INT * INTERVAL '1 minute'),
                listing_status = CASE WHEN listing_status = 'expired' THEN 'published' ELSE listing_status END
            WHERE id = $1
            `,
            [f.id, cutoffMins]
          );

          await client.query(
            `
            UPDATE public.food_offer_details
            SET pickup_start_at = NOW() - INTERVAL '15 minutes',
                pickup_end_at = NOW() + ($2::INT * INTERVAL '1 minute'),
                suitability_limit_at = NOW() + ($3::INT * INTERVAL '1 minute')
            WHERE listing_id = $1
            `,
            [f.id, pickupEndMins, suitMins]
          );
          refreshedCount += 1;
        }

        // Refresh demo published/pending Event & Bus tickets so departure/transfer deadlines stay in the future
        const ticketDemo = await client.query<{ id: number; category: string }>(
          `
          SELECT id, category
          FROM public.listings
          WHERE is_demo = TRUE
            AND category IN ('event_ticket', 'bus_ticket')
            AND listing_status IN ('published', 'expired', 'pending_review')
          `
        );

        for (const t of ticketDemo.rows) {
          const hasUnsold = await client.query<{ id: number }>(
            `SELECT id FROM public.sale_units WHERE listing_id = $1 AND unit_status <> 'sold' LIMIT 1`,
            [t.id]
          );
          if (hasUnsold.rows.length === 0) continue;

          await client.query(
            `
            UPDATE public.sale_units
            SET fulfilment_deadline_at = NOW() + INTERVAL '48 hours',
                eligibility_expires_at = NOW() + INTERVAL '48 hours'
            WHERE listing_id = $1 AND unit_status <> 'sold'
            `,
            [t.id]
          );

          await client.query(
            `
            UPDATE public.listings
            SET sales_cutoff_at = NOW() + INTERVAL '36 hours',
                listing_status = CASE WHEN listing_status = 'expired' THEN 'published' ELSE listing_status END
            WHERE id = $1
            `,
            [t.id]
          );

          if (t.category === "event_ticket") {
            await client.query(
              `
              UPDATE public.event_ticket_details
              SET event_start_at = NOW() + INTERVAL '60 hours',
                  transfer_deadline_at = NOW() + INTERVAL '48 hours'
              WHERE sale_unit_id = $1
              `,
              [hasUnsold.rows[0].id]
            );
          } else {
            await client.query(
              `
              UPDATE public.bus_ticket_details
              SET departure_at = NOW() + INTERVAL '60 hours',
                  transfer_deadline_at = NOW() + INTERVAL '48 hours'
              WHERE sale_unit_id = $1
              `,
              [hasUnsold.rows[0].id]
            );
          }
          refreshedCount += 1;
        }

        return refreshedCount;
      },
      { actorId: authRes.auth.user.id }
    );

    return NextResponse.json({
      ok: true,
      action: "seed_demo",
      refreshedCount: refreshed,
      message: `Demo Data Studio refreshed ${refreshed} demo listing windows (including urgent <60m Sourdough lot) with zero disruption to sold units.`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
