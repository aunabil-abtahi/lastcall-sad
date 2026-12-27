-- ============================================================================
-- LastCall Marketplace — Analytical Views & Integrity/Audit Triggers
-- Migration: 0002_views_and_triggers.sql
-- Notes:
--   * All views use WITH (security_invoker = true) for Supabase Security Advisor.
--   * All trigger functions pin SET search_path = public, pg_temp.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Analytical Views (BI, Reviews & Food-Savings Gamification)
-- ----------------------------------------------------------------------------

-- Seller BI Analytics Summary View (FR-BI-01)
CREATE OR REPLACE VIEW public.view_seller_analytics
WITH (security_invoker = true) AS
SELECT
    u.id AS seller_id,
    u.full_name AS seller_name,
    COALESCE(sp.seller_type, 'individual_ticket_seller') AS seller_type,
    COALESCE(sp.business_name, u.full_name) AS business_name,
    COALESCE(sp.verification_status, 'approved') AS verification_status,
    COALESCE(list_agg.total_listings, 0) AS total_listings,
    COALESCE(list_agg.active_listings, 0) AS active_listings,
    COALESCE(order_agg.total_revenue_minor, 0)::BIGINT AS total_revenue_minor,
    COALESCE(order_agg.fulfilled_revenue_minor, 0)::BIGINT AS fulfilled_revenue_minor,
    COALESCE(order_agg.paid_orders, 0) AS paid_orders,
    COALESCE(order_agg.fulfilled_orders, 0) AS fulfilled_orders,
    COALESCE(order_agg.total_units_sold, 0)::BIGINT AS total_units_sold,
    COALESCE(review_agg.average_rating, 0.0)::NUMERIC(3,1) AS average_rating,
    COALESCE(review_agg.review_count, 0) AS review_count,
    COALESCE(follow_agg.follower_count, 0) AS follower_count
FROM public.users u
LEFT JOIN public.seller_profiles sp
    ON sp.user_id = u.id
LEFT JOIN (
    SELECT
        l.seller_id,
        COUNT(l.id) AS total_listings,
        COUNT(
            CASE
                WHEN l.listing_status = 'published'
                 AND l.sales_cutoff_at > NOW()
                 AND EXISTS (
                     SELECT 1
                     FROM public.sale_units su
                     WHERE su.listing_id = l.id
                       AND su.unit_status = 'available'
                       AND (su.eligibility_expires_at IS NULL OR su.eligibility_expires_at > NOW())
                 )
                THEN 1
            END
        ) AS active_listings
    FROM public.listings l
    GROUP BY l.seller_id
) list_agg ON list_agg.seller_id = u.id
LEFT JOIN (
    SELECT
        l.seller_id,
        SUM(
            CASE
                WHEN o.order_status IN ('confirmed', 'fulfilled', 'missed')
                THEN o.quoted_amount_minor
                ELSE 0
            END
        ) AS total_revenue_minor,
        SUM(
            CASE
                WHEN o.order_status = 'fulfilled'
                THEN o.quoted_amount_minor
                ELSE 0
            END
        ) AS fulfilled_revenue_minor,
        COUNT(
            DISTINCT CASE
                WHEN o.order_status IN ('confirmed', 'fulfilled', 'missed')
                THEN o.id
            END
        ) AS paid_orders,
        COUNT(
            DISTINCT CASE
                WHEN o.order_status = 'fulfilled'
                THEN o.id
            END
        ) AS fulfilled_orders,
        SUM(
            CASE
                WHEN o.order_status IN ('confirmed', 'fulfilled', 'missed')
                THEN o.quantity
                ELSE 0
            END
        ) AS total_units_sold
    FROM public.orders o
    JOIN public.listings l ON l.id = o.listing_id
    GROUP BY l.seller_id
) order_agg ON order_agg.seller_id = u.id
LEFT JOIN (
    SELECT
        r.seller_id,
        ROUND(AVG(r.rating)::NUMERIC, 1) AS average_rating,
        COUNT(r.id) AS review_count
    FROM public.reviews r
    GROUP BY r.seller_id
) review_agg ON review_agg.seller_id = u.id
LEFT JOIN (
    SELECT
        fs.seller_id,
        COUNT(fs.follower_id) AS follower_count
    FROM public.followed_sellers fs
    GROUP BY fs.seller_id
) follow_agg ON follow_agg.seller_id = u.id
WHERE sp.id IS NOT NULL OR u.can_sell_individual = TRUE;

-- Unified Listing Reviews View (FR-REVIEW-01)
CREATE OR REPLACE VIEW public.view_listing_reviews
WITH (security_invoker = true) AS
SELECT
    r.id AS review_id,
    r.order_id,
    o.listing_id,
    l.title AS listing_title,
    l.category AS listing_category,
    r.rating,
    r.review_text,
    r.review_image_url,
    r.created_at,
    r.seller_id,
    COALESCE(sp.business_name, seller.full_name) AS seller_display_name,
    r.buyer_id,
    buyer.full_name AS buyer_name,
    buyer.profile_picture_url AS buyer_avatar_url
FROM public.reviews r
JOIN public.orders o ON o.id = r.order_id
JOIN public.listings l ON l.id = o.listing_id
JOIN public.users buyer ON buyer.id = r.buyer_id
JOIN public.users seller ON seller.id = r.seller_id
LEFT JOIN public.seller_profiles sp ON sp.user_id = r.seller_id;

-- Food Savings Leaderboard View (FR-GAME-01)
-- Ranks buyers by verified BDT minor-unit savings from fulfilled surplus food rescues
CREATE OR REPLACE VIEW public.view_food_savings_leaderboard
WITH (security_invoker = true) AS
WITH buyer_savings AS (
    SELECT
        u.id AS buyer_id,
        u.full_name AS buyer_name,
        u.profile_picture_url AS buyer_avatar_url,
        COUNT(DISTINCT o.id) AS fulfilled_orders,
        COALESCE(SUM(o.quantity), 0)::BIGINT AS rescued_units,
        COALESCE(SUM(o.quoted_amount_minor), 0)::BIGINT AS total_spent_minor,
        COALESCE(
            SUM(GREATEST((l.original_price_minor * o.quantity) - o.quoted_amount_minor, 0)),
            0
        )::BIGINT AS total_saved_minor,
        'BDT'::CHAR(3) AS currency
    FROM public.users u
    JOIN public.orders o ON o.buyer_id = u.id
    JOIN public.listings l ON l.id = o.listing_id
    WHERE o.order_status = 'fulfilled'
      AND l.category = 'food'
    GROUP BY u.id, u.full_name, u.profile_picture_url
)
SELECT
    DENSE_RANK() OVER (
        ORDER BY total_saved_minor DESC, fulfilled_orders DESC, buyer_id ASC
    ) AS rank,
    buyer_id,
    buyer_name,
    buyer_avatar_url,
    fulfilled_orders,
    rescued_units,
    total_spent_minor,
    total_saved_minor,
    currency
FROM buyer_savings;

-- Public-Safe Catalogue View (FR-SEARCH-01, FR-LIST-07, NFR-PRIV-01)
-- Strictly excludes private ticket codes, PNR numbers, canonical hashes, and private evidence
CREATE OR REPLACE VIEW public.view_public_catalogue
WITH (security_invoker = true) AS
SELECT
    l.id AS listing_id,
    l.seller_id,
    COALESCE(sp.business_name, u.full_name) AS seller_display_name,
    COALESCE(sp.seller_type, 'individual_ticket_seller') AS seller_type,
    l.category,
    l.title,
    l.description,
    l.image_url,
    l.original_price_minor,
    l.sale_price_minor,
    l.currency,
    l.sales_cutoff_at,
    l.is_demo,
    l.created_at,
    loc.city,
    loc.area,
    loc.address_line,
    stock.available_units,
    stock.total_units,
    stock.earliest_fulfilment_deadline_at
FROM public.listings l
JOIN public.users u ON u.id = l.seller_id
LEFT JOIN public.seller_profiles sp ON sp.user_id = l.seller_id
JOIN public.locations loc ON loc.id = l.location_id
JOIN (
    SELECT
        su.listing_id,
        COUNT(*) AS total_units,
        COUNT(*) FILTER (
            WHERE su.unit_status = 'available'
              AND (su.eligibility_expires_at IS NULL OR su.eligibility_expires_at > NOW())
        ) AS available_units,
        MIN(su.fulfilment_deadline_at) AS earliest_fulfilment_deadline_at
    FROM public.sale_units su
    GROUP BY su.listing_id
) stock ON stock.listing_id = l.id
WHERE l.listing_status = 'published'
  AND l.sales_cutoff_at > NOW()
  AND stock.available_units > 0;

-- ----------------------------------------------------------------------------
-- 2. Timestamp Maintenance Trigger Function
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl TEXT;
    updated_tables TEXT[] := ARRAY[
        'users',
        'seller_profiles',
        'app_settings',
        'events',
        'listings',
        'sale_units',
        'draft_entitlement_details',
        'orders',
        'payment_attempts',
        'refund_reviews',
        'community_posts',
        'user_preferences'
    ];
BEGIN
    FOREACH tbl IN ARRAY updated_tables LOOP
        EXECUTE format(
            'CREATE OR REPLACE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Audit Log Trigger Functions (listings, sale_units, seller_profiles)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_audit_listings_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.listing_status IS DISTINCT FROM NEW.listing_status
       OR OLD.original_price_minor IS DISTINCT FROM NEW.original_price_minor
       OR OLD.sale_price_minor IS DISTINCT FROM NEW.sale_price_minor
       OR OLD.sales_cutoff_at IS DISTINCT FROM NEW.sales_cutoff_at
    THEN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            actor_id,
            old_data,
            new_data
        )
        VALUES (
            'listings',
            NEW.id,
            'UPDATE',
            NULLIF(current_setting('app.current_user_id', TRUE), '')::BIGINT,
            jsonb_build_object(
                'listing_status', OLD.listing_status,
                'original_price_minor', OLD.original_price_minor,
                'sale_price_minor', OLD.sale_price_minor,
                'sales_cutoff_at', OLD.sales_cutoff_at
            ),
            jsonb_build_object(
                'listing_status', NEW.listing_status,
                'original_price_minor', NEW.original_price_minor,
                'sale_price_minor', NEW.sale_price_minor,
                'sales_cutoff_at', NEW.sales_cutoff_at
            )
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_audit_listings_update
AFTER UPDATE ON public.listings
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_listings_update();

CREATE OR REPLACE FUNCTION public.fn_audit_sale_units_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.unit_status IS DISTINCT FROM NEW.unit_status
       OR OLD.active_hold_order_id IS DISTINCT FROM NEW.active_hold_order_id
       OR OLD.sold_order_id IS DISTINCT FROM NEW.sold_order_id
       OR OLD.current_owner_id IS DISTINCT FROM NEW.current_owner_id
       OR OLD.eligibility_expires_at IS DISTINCT FROM NEW.eligibility_expires_at
    THEN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            actor_id,
            old_data,
            new_data
        )
        VALUES (
            'sale_units',
            NEW.id,
            'UPDATE',
            NULLIF(current_setting('app.current_user_id', TRUE), '')::BIGINT,
            jsonb_build_object(
                'unit_status', OLD.unit_status,
                'active_hold_order_id', OLD.active_hold_order_id,
                'sold_order_id', OLD.sold_order_id,
                'current_owner_id', OLD.current_owner_id,
                'eligibility_expires_at', OLD.eligibility_expires_at
            ),
            jsonb_build_object(
                'unit_status', NEW.unit_status,
                'active_hold_order_id', NEW.active_hold_order_id,
                'sold_order_id', NEW.sold_order_id,
                'current_owner_id', NEW.current_owner_id,
                'eligibility_expires_at', NEW.eligibility_expires_at
            )
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_audit_sale_units_update
AFTER UPDATE ON public.sale_units
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_sale_units_update();

CREATE OR REPLACE FUNCTION public.fn_audit_seller_profiles_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.verification_status IS DISTINCT FROM NEW.verification_status
       OR OLD.seller_type IS DISTINCT FROM NEW.seller_type
       OR OLD.business_name IS DISTINCT FROM NEW.business_name
       OR OLD.rejection_reason IS DISTINCT FROM NEW.rejection_reason
    THEN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            actor_id,
            old_data,
            new_data
        )
        VALUES (
            'seller_profiles',
            NEW.id,
            'UPDATE',
            COALESCE(
                NULLIF(current_setting('app.current_user_id', TRUE), '')::BIGINT,
                NEW.verified_by
            ),
            jsonb_build_object(
                'verification_status', OLD.verification_status,
                'seller_type', OLD.seller_type,
                'business_name', OLD.business_name,
                'verified_by', OLD.verified_by,
                'rejection_reason', OLD.rejection_reason
            ),
            jsonb_build_object(
                'verification_status', NEW.verification_status,
                'seller_type', NEW.seller_type,
                'business_name', NEW.business_name,
                'verified_by', NEW.verified_by,
                'rejection_reason', NEW.rejection_reason
            )
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_audit_seller_profiles_update
AFTER UPDATE ON public.seller_profiles
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_seller_profiles_update();

-- ----------------------------------------------------------------------------
-- 4. Domain Invariant Guard Triggers (FR-LIST-06, FR-LIST-08, FR-ORDER-05, FR-REVIEW-01)
-- ----------------------------------------------------------------------------

-- Guard sale_units:
--  1) FR-LIST-08 / NFR-INT-01: Sold units can never revert or change sold_order_id.
--  2) FR-LIST-06: Parent listing sales_cutoff_at cannot exceed unit fulfilment_deadline_at.
CREATE OR REPLACE FUNCTION public.fn_guard_sale_unit_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_cutoff TIMESTAMPTZ;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.unit_status = 'sold' THEN
        IF NEW.unit_status <> 'sold' OR NEW.sold_order_id IS DISTINCT FROM OLD.sold_order_id THEN
            RAISE EXCEPTION 'Sold sale_unit (%) cannot be restocked or reassigned (FR-LIST-08 / NFR-INT-01)', OLD.id
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    SELECT sales_cutoff_at INTO v_cutoff
    FROM public.listings
    WHERE id = NEW.listing_id;

    IF v_cutoff IS NOT NULL AND v_cutoff > NEW.fulfilment_deadline_at THEN
        RAISE EXCEPTION 'Listing sales_cutoff_at (%) cannot exceed sale_unit fulfilment_deadline_at (%) (FR-LIST-06)',
            v_cutoff, NEW.fulfilment_deadline_at
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_guard_sale_unit_invariants
BEFORE INSERT OR UPDATE ON public.sale_units
FOR EACH ROW
EXECUTE FUNCTION public.fn_guard_sale_unit_invariants();

-- Guard orders: FR-ORDER-05 rejects seller self-reservation
CREATE OR REPLACE FUNCTION public.fn_guard_order_no_self_reservation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_seller_id BIGINT;
BEGIN
    SELECT seller_id INTO v_seller_id
    FROM public.listings
    WHERE id = NEW.listing_id;

    IF v_seller_id IS NOT NULL AND v_seller_id = NEW.buyer_id THEN
        RAISE EXCEPTION 'Seller (%) cannot reserve their own listing (%) (FR-ORDER-05)',
            NEW.buyer_id, NEW.listing_id
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_guard_order_no_self_reservation
BEFORE INSERT ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.fn_guard_order_no_self_reservation();

-- Guard reviews: FR-REVIEW-01 only purchasing buyer may rate a fulfilled order
CREATE OR REPLACE FUNCTION public.fn_guard_review_fulfilled_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order_status TEXT;
    v_order_buyer_id BIGINT;
    v_listing_seller_id BIGINT;
BEGIN
    SELECT o.order_status, o.buyer_id, l.seller_id
    INTO v_order_status, v_order_buyer_id, v_listing_seller_id
    FROM public.orders o
    JOIN public.listings l ON l.id = o.listing_id
    WHERE o.id = NEW.order_id;

    IF v_order_status IS DISTINCT FROM 'fulfilled' THEN
        RAISE EXCEPTION 'Reviews are only permitted after order fulfilment (FR-REVIEW-01); order % is %',
            NEW.order_id, COALESCE(v_order_status, 'missing')
            USING ERRCODE = 'check_violation';
    END IF;

    IF v_order_buyer_id IS DISTINCT FROM NEW.buyer_id THEN
        RAISE EXCEPTION 'Only the purchasing buyer may submit a review for order % (FR-REVIEW-01)',
            NEW.order_id
            USING ERRCODE = 'check_violation';
    END IF;

    IF v_listing_seller_id IS DISTINCT FROM NEW.seller_id THEN
        RAISE EXCEPTION 'Review seller_id (%) must match listing seller (%) for order %',
            NEW.seller_id, v_listing_seller_id, NEW.order_id
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_guard_review_fulfilled_order
BEFORE INSERT ON public.reviews
FOR EACH ROW
EXECUTE FUNCTION public.fn_guard_review_fulfilled_order();
