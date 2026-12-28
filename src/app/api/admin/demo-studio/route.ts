import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getAppConfig, setAppSetting } from "@/lib/config";
import { query, withTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import { revalidateImpactStats } from "@/lib/impact-stats";
import { runMaintenanceSweep } from "@/lib/maintenance";
import { adminDemoStudioSchema, normalizeCanonicalRef } from "@/lib/validators";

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
    const pgErr = err as { code?: string; constraint?: string; detail?: string; message?: string };
    if (pgErr && typeof pgErr.code === "string") {
      console.error("[admin/demo-studio] POST DB error:", {
        code: pgErr.code,
        constraint: pgErr.constraint,
        detail: pgErr.detail,
        message: pgErr.message,
      });
      return NextResponse.json(
        {
          error: `Database error (${pgErr.code}${pgErr.constraint ? ` / ${pgErr.constraint}` : ""}): ${pgErr.detail || pgErr.message || "Operation failed."}`,
        },
        { status: 500 }
      );
    }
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

    if (parsed.action === "clear_demo_data") {
      const cleared = await withTransaction(
        async (client) => {
          const lstRes = await client.query<{ id: number }>(
            `SELECT id FROM public.listings WHERE is_demo = TRUE`
          );
          const demoListingIds = lstRes.rows.map((r) => Number(r.id));
          if (demoListingIds.length === 0) return { listings: 0, orders: 0 };

          const unitRes = await client.query<{ id: number }>(
            `SELECT id FROM public.sale_units WHERE listing_id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );
          const demoUnitIds = unitRes.rows.map((r) => Number(r.id));

          const ordRes = await client.query<{ id: number }>(
            `SELECT id FROM public.orders WHERE listing_id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );
          const demoOrderIds = ordRes.rows.map((r) => Number(r.id));

          await client.query(
            `DELETE FROM public.reports WHERE listing_id = ANY($1::BIGINT[]) OR order_id = ANY($2::BIGINT[])`,
            [demoListingIds, demoOrderIds]
          );

          if (demoOrderIds.length > 0) {
            for (const tbl of [
              "reviews",
              "exception_cases",
              "refund_reviews",
              "ticket_ownership_history",
              "notifications",
              "order_events",
              "payment_attempts",
              "order_units",
            ]) {
              await client.query(
                `DELETE FROM public.${tbl} WHERE order_id = ANY($1::BIGINT[])`,
                [demoOrderIds]
              );
            }
          }

          await client.query(
            `DELETE FROM public.private_evidence WHERE listing_id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );
          await client.query(
            `DELETE FROM public.eligibility_decisions WHERE listing_id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );

          if (demoUnitIds.length > 0) {
            for (const tbl of [
              "event_ticket_details",
              "bus_ticket_details",
              "ticket_ownership_history",
              "order_units",
            ]) {
              await client.query(
                `DELETE FROM public.${tbl} WHERE sale_unit_id = ANY($1::BIGINT[])`,
                [demoUnitIds]
              );
            }
          }

          for (const tbl of [
            "food_offer_details",
            "discount_rules",
            "draft_entitlement_details",
          ]) {
            await client.query(
              `DELETE FROM public.${tbl} WHERE listing_id = ANY($1::BIGINT[])`,
              [demoListingIds]
            );
          }

          await client.query(
            `DELETE FROM public.sale_units WHERE listing_id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );
          await client.query(
            `DELETE FROM public.orders WHERE listing_id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );
          await client.query(
            `DELETE FROM public.listings WHERE id = ANY($1::BIGINT[])`,
            [demoListingIds]
          );
          return { listings: demoListingIds.length, orders: demoOrderIds.length };
        },
        { actorId: authRes.auth.user.id }
      );

      revalidateImpactStats();

      return NextResponse.json({
        ok: true,
        action: "clear_demo_data",
        cleared,
        message: `Cleared ${cleared.listings} sample listing(s) and ${cleared.orders} sample order(s). Live user listings were untouched.`,
      });
    }

    if (parsed.action === "create_demo_data") {
      const created = await withTransaction(
        async (client) => {
          const locTargets = [
            ["Dhaka", "Dhanmondi", "Road 27, Dhanmondi 1209"],
            ["Dhaka", "Gulshan", "Gulshan Avenue, Gulshan 2"],
            ["Chattogram", "GEC Circle", "CDA Avenue, GEC Circle"],
            ["Sylhet", "Zindabazar", "Zindabazar Point, Sylhet"],
          ] as const;

          const locIds = new Map<string, number>();
          for (const [city, area, addr] of locTargets) {
            const existingLoc = await client.query<{ id: number }>(
              `SELECT id FROM public.locations WHERE LOWER(city) = LOWER($1) AND LOWER(area) = LOWER($2) LIMIT 1`,
              [city, area]
            );
            if (existingLoc.rows[0]) {
              locIds.set(`${city}:${area}`, existingLoc.rows[0].id);
            } else {
              const insLoc = await client.query<{ id: number }>(
                `INSERT INTO public.locations (city, area, address_line) VALUES ($1, $2, $3) RETURNING id`,
                [city, area, addr]
              );
              locIds.set(`${city}:${area}`, insLoc.rows[0].id);
            }
          }

          const sellerRes = await client.query<{ id: number; email: string }>(
            `SELECT id, email FROM public.users WHERE email IN ('food@lastcall.test', 'bakery@lastcall.test', 'events@lastcall.test', 'bus@lastcall.test')`
          );
          const sellerByEmail = new Map(sellerRes.rows.map((u) => [u.email, u.id]));
          const fallbackSeller = sellerRes.rows[0]?.id ?? authRes.auth.user.id;
          const foodSellerId = sellerByEmail.get("food@lastcall.test") ?? fallbackSeller;
          const bakerySellerId = sellerByEmail.get("bakery@lastcall.test") ?? foodSellerId;
          const eventSellerId = sellerByEmail.get("events@lastcall.test") ?? fallbackSeller;
          const busSellerId = sellerByEmail.get("bus@lastcall.test") ?? fallbackSeller;

          const foodFixtures = [
            {
              sellerId: bakerySellerId,
              locKey: "Dhaka:Gulshan",
              title: "Artisan Sourdough & Croissant Rescue Box (Demo)",
              desc: "Freshly baked sourdough loaf, 2 butter croissants, and chocolate Danish.",
              img: "/images/listings/sourdough_box.jpg",
              cat: "bakery",
              orig: 85000,
              sale: 55000,
              cutoffMins: 45,
              units: 4,
              addr: "Road 71, Gulshan 2, Dhaka",
            },
            {
              sellerId: foodSellerId,
              locKey: "Dhaka:Dhanmondi",
              title: "Sultan's Kacchi Biryani & Borhani Pack (Demo)",
              desc: "Evening surplus kacchi biryani portions sealed hot for quick pickup.",
              img: "/images/listings/biryani_feast.jpg",
              cat: "meal",
              orig: 65000,
              sale: 39000,
              cutoffMins: 180,
              units: 5,
              addr: "Satmasjid Road, Dhanmondi 27, Dhaka",
            },
            {
              sellerId: foodSellerId,
              locKey: "Chattogram:GEC Circle",
              title: "Smoked BBQ Chicken & Naan Platter (Demo)",
              desc: "Closing-hour grill surplus ready for immediate counter pickup.",
              img: "/images/listings/bbq_chicken.jpg",
              cat: "meal",
              orig: 58000,
              sale: 34000,
              cutoffMins: 240,
              units: 3,
              addr: "CDA Avenue, GEC Circle, Chattogram",
            },
            {
              sellerId: bakerySellerId,
              locKey: "Sylhet:Zindabazar",
              title: "French Eclair & Macaron Assortment (Demo)",
              desc: "Patisserie counter surplus boxed fresh for evening pickup.",
              img: "/images/listings/eclair_macaron.jpg",
              cat: "bakery",
              orig: 72000,
              sale: 42000,
              cutoffMins: 360,
              units: 4,
              addr: "Zindabazar Main Road, Sylhet",
            },
          ];

          let createdCount = 0;

          for (const f of foodFixtures) {
            const locId = locIds.get(f.locKey)!;
            const lst = await client.query<{ id: number }>(
              `
              INSERT INTO public.listings (
                seller_id, location_id, category, title, description, image_url,
                original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
              )
              VALUES ($1, $2, 'food', $3, $4, $5, $6, $7, 'BDT', NOW() + ($8::INT * INTERVAL '1 minute'), 'published', TRUE)
              RETURNING id
              `,
              [f.sellerId, locId, f.title, f.desc, f.img, f.orig, f.sale, f.cutoffMins]
            );
            const lid = lst.rows[0].id;
            await client.query(
              `
              INSERT INTO public.food_offer_details (
                listing_id, food_category, portions_per_unit, pickup_start_at,
                pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
              )
              VALUES ($1, $2, 1, NOW() - INTERVAL '5 minutes', NOW() + ($3::INT * INTERVAL '1 minute'), NOW() + ($4::INT * INTERVAL '1 minute'), $5, ARRAY['Halal','Fresh'])
              `,
              [lid, f.cat, f.cutoffMins + 15, f.cutoffMins + 90, f.addr]
            );
            await client.query(
              `
              INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent)
              VALUES ($1, 180, 35), ($1, 60, 50)
              `,
              [lid]
            );
            for (let i = 1; i <= f.units; i++) {
              await client.query(
                `
                INSERT INTO public.sale_units (
                  listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id
                )
                VALUES ($1, $2, 'available', NOW() + ($3::INT * INTERVAL '1 minute'), $4)
                `,
                [lid, `Box #${i}`, f.cutoffMins + 15, f.sellerId]
              );
            }
            createdCount += 1;
          }

          const uniqueTag = crypto.randomBytes(4).toString("hex").toUpperCase();
          const eventFixtures = [
            {
              title: "Dhaka Indie Rock Night — VIP Pass (Demo)",
              eventName: "Dhaka Indie Rock Night",
              venue: "ICCB Hall 4, Bashundhara",
              issuer: "TicketChai",
              seat: "VIP Row B-12",
              img: "/images/listings/indie_music_fest.jpg",
              orig: 180000,
              sale: 120000,
              locKey: "Dhaka:Gulshan",
              ref: `TC-DEMO-${uniqueTag}-1`,
            },
            {
              title: "Tech & Startup Summit Bangladesh — Full Pass (Demo)",
              eventName: "Tech & Startup Summit Bangladesh",
              venue: "Bangabandhu International Conference Center",
              issuer: "EventHub BD",
              seat: "Delegate Pass #44",
              img: "/images/listings/tech_summit.jpg",
              orig: 150000,
              sale: 95000,
              locKey: "Dhaka:Dhanmondi",
              ref: `EH-DEMO-${uniqueTag}-2`,
            },
          ];

          for (const ev of eventFixtures) {
            const locId = locIds.get(ev.locKey)!;
            const { issuerSlug, canonicalRefHash } = normalizeCanonicalRef(ev.issuer, ev.ref);
            const lst = await client.query<{ id: number }>(
              `
              INSERT INTO public.listings (
                seller_id, location_id, category, title, description, image_url,
                original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
              )
              VALUES ($1, $2, 'event_ticket', $3, $4, $5, $6, $7, 'BDT', NOW() + INTERVAL '6 hours', 'published', TRUE)
              RETURNING id
              `,
              [eventSellerId, locId, ev.title, `Verified transferable pass for ${ev.eventName}.`, ev.img, ev.orig, ev.sale]
            );
            const lid = lst.rows[0].id;
            const su = await client.query<{ id: number }>(
              `
              INSERT INTO public.sale_units (
                listing_id, unit_label, unit_status, fulfilment_deadline_at, eligibility_expires_at,
                issuer_slug, canonical_ref_hash, current_owner_id
              )
              VALUES ($1, $2, 'available', NOW() + INTERVAL '7 hours', NOW() + INTERVAL '7 hours', $3, $4, $5)
              RETURNING id
              `,
              [lid, ev.seat, issuerSlug, canonicalRefHash, eventSellerId]
            );
            await client.query(
              `
              INSERT INTO public.event_ticket_details (
                sale_unit_id, issuer_name, event_name, venue_name, event_start_at,
                seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
              )
              VALUES ($1, $2, $3, $4, NOW() + INTERVAL '8 hours', $5, NOW() + INTERVAL '7 hours', 'Official issuer portal name reassignment', $6)
              `,
              [su.rows[0].id, ev.issuer, ev.eventName, ev.venue, ev.seat, ev.ref]
            );
            await client.query(
              `
              INSERT INTO public.eligibility_decisions (
                sale_unit_id, listing_id, reviewer_id, decision, issuer_source, observed_status,
                permitted_handover_method, eligibility_expires_at, reason
              )
              VALUES ($1, $2, $3, 'approved', $4, 'Verified transferable pass', 'Official issuer portal name reassignment', NOW() + INTERVAL '7 hours', 'Sample seeded verified event ticket.')
              `,
              [su.rows[0].id, lid, authRes.auth.user.id, ev.issuer]
            );
            createdCount += 1;
          }

          const busFixtures = [
            {
              title: "Green Line AC Business — Dhaka → Cox's Bazar (Demo)",
              operator: "Green Line Paribahan",
              coach: "GL-402",
              origin: "Dhaka",
              dest: "Cox's Bazar",
              boarding: "Counter 3, Arambagh, Dhaka",
              coachClass: "AC Business",
              seat: "B-4",
              orig: 200000,
              sale: 165000,
              locKey: "Dhaka:Dhanmondi",
              ref: `GL-DEMO-${uniqueTag}-1`,
            },
            {
              title: "Desh Travels AC Sleeper — Dhaka → Sylhet (Demo)",
              operator: "Desh Travels",
              coach: "DT-218",
              origin: "Dhaka",
              dest: "Sylhet",
              boarding: "Mohakhali Terminal Counter 2, Dhaka",
              coachClass: "AC Sleeper",
              seat: "C-2",
              orig: 140000,
              sale: 99000,
              locKey: "Sylhet:Zindabazar",
              ref: `DT-DEMO-${uniqueTag}-2`,
            },
          ];

          for (const b of busFixtures) {
            const locId = locIds.get(b.locKey)!;
            const { issuerSlug, canonicalRefHash } = normalizeCanonicalRef(b.operator, b.ref);
            const lst = await client.query<{ id: number }>(
              `
              INSERT INTO public.listings (
                seller_id, location_id, category, title, description, image_url,
                original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
              )
              VALUES ($1, $2, 'bus_ticket', $3, $4, NULL, $5, $6, 'BDT', NOW() + INTERVAL '5 hours', 'published', TRUE)
              RETURNING id
              `,
              [busSellerId, locId, b.title, `${b.operator} ${b.coachClass} seat ${b.seat} transfer.`, b.orig, b.sale]
            );
            const lid = lst.rows[0].id;
            const su = await client.query<{ id: number }>(
              `
              INSERT INTO public.sale_units (
                listing_id, unit_label, unit_status, fulfilment_deadline_at, eligibility_expires_at,
                issuer_slug, canonical_ref_hash, current_owner_id
              )
              VALUES ($1, $2, 'available', NOW() + INTERVAL '6 hours', NOW() + INTERVAL '6 hours', $3, $4, $5)
              RETURNING id
              `,
              [lid, `Seat ${b.seat} (${b.coachClass})`, issuerSlug, canonicalRefHash, busSellerId]
            );
            await client.query(
              `
              INSERT INTO public.bus_ticket_details (
                sale_unit_id, operator_name, coach_number, origin_city, destination_city,
                boarding_point, departure_at, coach_class, seat_number,
                transfer_deadline_at, permitted_handover_method, booking_pnr_private
              )
              VALUES ($1, $2, $3, $4, $5, $6, NOW() + INTERVAL '7 hours', $7, $8, NOW() + INTERVAL '6 hours', 'Counter seat reassignment', $9)
              `,
              [su.rows[0].id, b.operator, b.coach, b.origin, b.dest, b.boarding, b.coachClass, b.seat, b.ref]
            );
            await client.query(
              `
              INSERT INTO public.eligibility_decisions (
                sale_unit_id, listing_id, reviewer_id, decision, issuer_source, observed_status,
                permitted_handover_method, eligibility_expires_at, reason
              )
              VALUES ($1, $2, $3, 'approved', $4, 'Verified transferable seat', 'Counter seat reassignment', NOW() + INTERVAL '6 hours', 'Sample seeded verified bus ticket.')
              `,
              [su.rows[0].id, lid, authRes.auth.user.id, b.operator]
            );
            createdCount += 1;
          }

          return createdCount;
        },
        { actorId: authRes.auth.user.id }
      );

      return NextResponse.json({
        ok: true,
        action: "create_demo_data",
        createdCount: created,
        message: `Seeded ${created} fresh demo listings across Dhaka, Chattogram, and Sylhet (4 food lots, 2 events, 2 bus tickets).`,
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
    const pgErr = err as { code?: string; constraint?: string; detail?: string; message?: string };
    if (pgErr && typeof pgErr.code === "string") {
      console.error("[admin/demo-studio] POST DB error:", {
        code: pgErr.code,
        constraint: pgErr.constraint,
        detail: pgErr.detail,
        message: pgErr.message,
      });
      return NextResponse.json(
        {
          error: `Database error (${pgErr.code}${pgErr.constraint ? ` / ${pgErr.constraint}` : ""}): ${pgErr.detail || pgErr.message || "Operation failed."}`,
        },
        { status: 500 }
      );
    }
    return handleApiError(err);
  }
}
