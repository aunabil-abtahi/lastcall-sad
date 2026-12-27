-- ============================================================================
-- LastCall Marketplace — Idempotent Demo & Acceptance Seed Data
-- File: src/supabase/seed.sql
--
-- DEMO ACCOUNT CREDENTIALS (all passwords hashed with distinct salted $2b$10$
-- bcrypt hashes satisfying NFR-SEC-01 / TC-42):
--   * Admin              : admin@lastcall.test    / Admin@1234
--   * Food Business #1   : food@lastcall.test     / Demo@1234
--   * Food Business #2   : bakery@lastcall.test   / Demo@1234
--   * Event Organizer    : events@lastcall.test   / Demo@1234
--   * Bus Operator Desk  : bus@lastcall.test      / Demo@1234
--   * Individual Reseller: reseller@lastcall.test / Demo@1234
--   * Buyer #1           : buyer@lastcall.test    / Demo@1234
--   * Buyer #2           : buyer2@lastcall.test   / Demo@1234
-- ============================================================================

DO $$
DECLARE
    -- Locations
    v_loc_dhanmondi BIGINT;
    v_loc_gulshan BIGINT;
    v_loc_banani BIGINT;
    v_loc_uttara BIGINT;
    v_loc_mirpur BIGINT;
    v_loc_ctg BIGINT;
    v_loc_sylhet BIGINT;
    v_loc_cxb BIGINT;

    -- Users
    v_admin_id BIGINT;
    v_food_id BIGINT;
    v_bakery_id BIGINT;
    v_events_id BIGINT;
    v_bus_id BIGINT;
    v_reseller_id BIGINT;
    v_buyer1_id BIGINT;
    v_buyer2_id BIGINT;

    -- Events
    v_evt_indie BIGINT;
    v_evt_tech BIGINT;
    v_evt_scifi BIGINT;
    v_evt_comedy BIGINT;
    v_evt_classical BIGINT;
    v_evt_prohibited BIGINT;

    -- Listings
    v_lst_kacchi BIGINT;
    v_lst_sourdough BIGINT;
    v_lst_bento BIGINT;
    v_lst_bbq BIGINT;
    v_lst_eclair BIGINT;
    v_lst_ev_indie BIGINT;
    v_lst_ev_tech BIGINT;
    v_lst_ev_scifi BIGINT;
    v_lst_ev_comedy BIGINT;
    v_lst_bus_cxb BIGINT;
    v_lst_bus_ctg BIGINT;
    v_lst_bus_syl BIGINT;
    v_lst_bus_wallet BIGINT;
    v_lst_pending_ev BIGINT;
    v_lst_pending_bus BIGINT;
    v_lst_prohibited_ev BIGINT;
    v_lst_rejected_ev BIGINT;
    v_lst_draft_train BIGINT;
    v_lst_draft_coupon BIGINT;
    v_lst_draft_voucher BIGINT;

    -- Sale units
    v_su_id BIGINT;
    v_su_kacchi_sold BIGINT;
    v_su_bento_sold BIGINT;
    v_su_comedy_sold BIGINT;
    v_su_bus_wallet_sold BIGINT;

    -- Orders
    v_ord_food1 BIGINT;
    v_ord_food2 BIGINT;
    v_ord_ev1 BIGINT;
    v_ord_bus1 BIGINT;

    -- Community
    v_post1_id BIGINT;
    v_post2_id BIGINT;
    v_post3_id BIGINT;
    v_comment1_id BIGINT;
BEGIN
    -- Idempotency guard: skip if seed has already been applied
    IF EXISTS (SELECT 1 FROM public.users WHERE email = 'admin@lastcall.test') THEN
        RAISE NOTICE 'LastCall seed already present; skipping duplicate seed.';
        RETURN;
    END IF;

    -- ------------------------------------------------------------------------
    -- 1. Locations (Dhaka, Chattogram, Sylhet, Cox's Bazar)
    -- ------------------------------------------------------------------------
    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Dhaka', 'Dhanmondi', 'Road 27, Dhanmondi, Dhaka 1209')
    RETURNING id INTO v_loc_dhanmondi;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Dhaka', 'Gulshan', 'Gulshan 1 Avenue, Dhaka 1212')
    RETURNING id INTO v_loc_gulshan;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Dhaka', 'Banani', 'Road 11, Banani, Dhaka 1213')
    RETURNING id INTO v_loc_banani;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Dhaka', 'Uttara', 'Sector 7, Jashimuddin Road, Uttara, Dhaka 1230')
    RETURNING id INTO v_loc_uttara;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Dhaka', 'Mirpur', 'Mirpur 10 Circle, Dhaka 1216')
    RETURNING id INTO v_loc_mirpur;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Chattogram', 'GEC Circle', 'GEC Circle, CDA Avenue, Chattogram 4000')
    RETURNING id INTO v_loc_ctg;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Sylhet', 'Zindabazar', 'Zindabazar Point, Sylhet 3100')
    RETURNING id INTO v_loc_sylhet;

    INSERT INTO public.locations (city, area, address_line)
    VALUES ('Cox''s Bazar', 'Kolatoli', 'Kolatoli Dolphin More, Cox''s Bazar 4700')
    RETURNING id INTO v_loc_cxb;

    -- ------------------------------------------------------------------------
    -- 2. Users (unique salted $2b$10$ bcrypt hashes per account)
    -- ------------------------------------------------------------------------
    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'LastCall Admin', 'admin@lastcall.test', '+8801700000001',
        '$2b$10$WJIUkVl1t2YaEKdyfRBHTOLR.tJqp3Y.H5ttAtFqOMWLT/Z/pJ20q',
        'admin', FALSE, v_loc_dhanmondi, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_admin_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Dhaka Food House', 'food@lastcall.test', '+8801700000002',
        '$2b$10$xM5TvDJH1BuM7U9VNZbdbOZBFZ98bQhV/6ZyZD.VRrt8xAIrBvnbe',
        'seller', FALSE, v_loc_dhanmondi, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_food_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Gulshan Artisan Bakery', 'bakery@lastcall.test', '+8801700000008',
        '$2b$10$4uV8STRWXanbnvR2rjV/auKUzExkAHOMH7L/SNjQmRZIEb0pfZG1i',
        'seller', FALSE, v_loc_gulshan, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_bakery_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Dhaka Live Events', 'events@lastcall.test', '+8801700000003',
        '$2b$10$WS10zbi8KLKYnPfQVkiB6uMJVeLkhlcJicfUA2NKL7xAYtYjBj1vC',
        'seller', FALSE, v_loc_gulshan, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_events_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Green Line & Intercity Desk', 'bus@lastcall.test', '+8801700000004',
        '$2b$10$9wc6JgzBoiXl4iAMQJexbO7dhoz2Tdq.Efxnl.yU4HdRWNeS9BcGC',
        'seller', FALSE, v_loc_banani, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_bus_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Karim Hasan', 'reseller@lastcall.test', '+8801700000005',
        '$2b$10$Ud4oHjvekFCJ8/gMEAt3kuvlFZH6RRZuVzT7lYZ9kx.G8L.NWfoVK',
        'buyer', TRUE, v_loc_ctg, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_reseller_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Rahim Ahmed', 'buyer@lastcall.test', '+8801700000006',
        '$2b$10$hio/5HJjsROU/8n.EfCvE./PZy5B636g0XdkeLR0DLgj.oTKTmVSS',
        'buyer', FALSE, v_loc_dhanmondi, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_buyer1_id;

    INSERT INTO public.users (
        full_name, email, phone, password_hash, role, can_sell_individual,
        location_id, terms_accepted, terms_version, terms_accepted_at, account_status
    ) VALUES (
        'Nadia Islam', 'buyer2@lastcall.test', '+8801700000007',
        '$2b$10$MkTyOh7ZHo00KlU/nRBezezu39WHEoldN6soWTsRtdivQTGHzkXhK',
        'buyer', FALSE, v_loc_gulshan, TRUE, 'v0.2', NOW(), 'active'
    ) RETURNING id INTO v_buyer2_id;

    -- Runtime configuration (NFR-MNT-01)
    INSERT INTO public.app_settings (setting_key, setting_value, description, updated_by)
    VALUES
        ('default_hold_minutes', '10', 'Default checkout reservation hold duration in minutes (FR-ORDER-02 / NFR-MNT-01)', v_admin_id),
        ('login_throttle_max_failures', '5', 'Max failed sign-in attempts within rolling window (NFR-SEC-03)', v_admin_id),
        ('login_throttle_window_minutes', '5', 'Rolling sign-in throttle window in minutes (NFR-SEC-03)', v_admin_id),
        ('session_idle_minutes', '15', 'Session idle expiry in minutes (NFR-SEC-08)', v_admin_id),
        ('session_absolute_hours', '8', 'Session absolute expiry in hours (NFR-SEC-08)', v_admin_id);

    -- ------------------------------------------------------------------------
    -- 3. Seller KYC Profiles
    -- ------------------------------------------------------------------------
    INSERT INTO public.seller_profiles (
        user_id, seller_type, business_name, verification_document_path,
        verification_status, verified_by, verified_at
    ) VALUES
        (v_food_id,     'food_business',            'Dhaka Food House',                'kyc/dhaka-food-house-trade-license.pdf',  'approved', v_admin_id, NOW() - INTERVAL '14 days'),
        (v_bakery_id,   'food_business',            'Gulshan Artisan Bakery',          'kyc/gulshan-bakery-bsti-cert.pdf',        'approved', v_admin_id, NOW() - INTERVAL '12 days'),
        (v_events_id,   'event_organizer',          'Dhaka Live Events',               'kyc/dhaka-live-events-organizer-id.pdf',  'approved', v_admin_id, NOW() - INTERVAL '10 days'),
        (v_bus_id,      'bus_operator',             'Green Line Paribahan — Authorized Desk', 'kyc/greenline-operator-auth.pdf',  'approved', v_admin_id, NOW() - INTERVAL '9 days'),
        (v_reseller_id, 'individual_ticket_seller', 'Karim Hasan (Verified Reseller)', 'kyc/karim-reseller-id-synthetic.pdf',     'approved', v_admin_id, NOW() - INTERVAL '5 days');

    -- ------------------------------------------------------------------------
    -- 4. Events
    -- ------------------------------------------------------------------------
    INSERT INTO public.events (organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status)
    VALUES (
        v_events_id, v_loc_gulshan,
        'Dhaka Summer Indie Music Festival 2026',
        'Open-air evening concert featuring Bangladesh alternative rock & indie fusion lineups.',
        'ICCB Expo Arena, Kuril, Dhaka',
        NOW() + INTERVAL '3 days', 'upcoming'
    ) RETURNING id INTO v_evt_indie;

    INSERT INTO public.events (organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status)
    VALUES (
        v_events_id, v_loc_dhanmondi,
        'National Tech & AI Innovation Summit 2026',
        'Full-day developer summit with AI demos, engineering talks, and startup showcase.',
        'BICC Convention Hall, Agargaon, Dhaka',
        NOW() + INTERVAL '5 days', 'upcoming'
    ) RETURNING id INTO v_evt_tech;

    INSERT INTO public.events (organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status)
    VALUES (
        v_events_id, v_loc_dhanmondi,
        'VIP Sci-Fi Cinema Premiere Night',
        'Opening-night Atmos 3D screening in luxury recliner seats with complimentary popcorn.',
        'Star Cineplex VIP Lounge, Bashundhara City',
        NOW() + INTERVAL '18 hours', 'upcoming'
    ) RETURNING id INTO v_evt_scifi;

    INSERT INTO public.events (organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status)
    VALUES (
        v_events_id, v_loc_dhanmondi,
        'All-Star Standup Comedy Gala Live',
        'Two hours of standup comedy featuring top national headliners.',
        'National Theatre Hall, Segunbagicha, Dhaka',
        NOW() + INTERVAL '2 days', 'upcoming'
    ) RETURNING id INTO v_evt_comedy;

    INSERT INTO public.events (organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status)
    VALUES (
        v_events_id, v_loc_banani,
        'Dhaka Classical Fusion Night',
        'Intimate acoustic sitar & contemporary orchestral performance.',
        'Banani Cultural Auditorium, Dhaka',
        NOW() + INTERVAL '4 days', 'upcoming'
    ) RETURNING id INTO v_evt_classical;

    INSERT INTO public.events (organizer_id, location_id, event_name, description, venue_name, event_start_at, event_status)
    VALUES (
        v_events_id, v_loc_mirpur,
        'Invitational Club VIP Charity Dinner (Non-Transferable)',
        'Private named-guest gala where tickets explicitly prohibit third-party transfer.',
        'Dhaka Club Grand Ballroom',
        NOW() + INTERVAL '6 days', 'upcoming'
    ) RETURNING id INTO v_evt_prohibited;

    -- ------------------------------------------------------------------------
    -- 5. Surplus Food Rescue Listings (Multi-Unit Stock + Time-Decay Rules)
    -- ------------------------------------------------------------------------

    -- Food 1: Royal Mutton Kacchi Biryani & Firni Box (Dhanmondi — 3 available + 1 fulfilled)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_food_id, v_loc_dhanmondi, 'food',
        'Royal Mutton Kacchi Biryani & Firni Feast',
        'Fresh evening surplus portions of aromatic Basmati mutton kacchi with roasted potato, borhani, and saffron firni. Sealed food-grade boxes ready for pickup.',
        '/images/listings/biryani_feast.jpg',
        52000, 31200, 'BDT', NOW() + INTERVAL '6 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_kacchi;

    INSERT INTO public.food_offer_details (
        listing_id, food_category, portions_per_unit,
        pickup_start_at, pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
    ) VALUES (
        v_lst_kacchi, 'meal', 2,
        NOW() - INTERVAL '30 minutes', NOW() + INTERVAL '7 hours', NOW() + INTERVAL '8 hours',
        'Dhaka Food House, House 42, Road 27, Dhanmondi, Dhaka',
        ARRAY['halal', 'fresh-today']
    );

    INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent) VALUES
        (v_lst_kacchi, 240, 20.00),
        (v_lst_kacchi, 120, 30.00),
        (v_lst_kacchi,  60, 40.00);

    INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id) VALUES
        (v_lst_kacchi, 'Kacchi Feast Box #1', 'available', NOW() + INTERVAL '7 hours', v_food_id),
        (v_lst_kacchi, 'Kacchi Feast Box #2', 'available', NOW() + INTERVAL '7 hours', v_food_id),
        (v_lst_kacchi, 'Kacchi Feast Box #3', 'available', NOW() + INTERVAL '7 hours', v_food_id);

    -- Food 2: Urgent <60m Last Chance — Artisanal Sourdough & Croissant Box (Gulshan)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_bakery_id, v_loc_gulshan, 'food',
        'Artisanal Sourdough & Croissant Baker''s Box',
        'End-of-day oven batch: 1 country sourdough boule, 2 butter croissants, and 2 pain au chocolat. Closing-hour Last Chance pricing.',
        '/images/listings/sourdough_box.jpg',
        65000, 32500, 'BDT', NOW() + INTERVAL '55 minutes', 'published', TRUE
    ) RETURNING id INTO v_lst_sourdough;

    INSERT INTO public.food_offer_details (
        listing_id, food_category, portions_per_unit,
        pickup_start_at, pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
    ) VALUES (
        v_lst_sourdough, 'bakery', 4,
        NOW() - INTERVAL '15 minutes', NOW() + INTERVAL '75 minutes', NOW() + INTERVAL '4 hours',
        'Gulshan Artisan Bakery, Plot 14, Gulshan 1 Avenue, Dhaka',
        ARRAY['vegetarian', 'baked-today']
    );

    INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent) VALUES
        (v_lst_sourdough, 120, 25.00),
        (v_lst_sourdough,  60, 40.00),
        (v_lst_sourdough,  30, 50.00);

    INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id) VALUES
        (v_lst_sourdough, 'Baker Box #1', 'available', NOW() + INTERVAL '75 minutes', v_bakery_id),
        (v_lst_sourdough, 'Baker Box #2', 'available', NOW() + INTERVAL '75 minutes', v_bakery_id),
        (v_lst_sourdough, 'Baker Box #3', 'available', NOW() + INTERVAL '75 minutes', v_bakery_id),
        (v_lst_sourdough, 'Baker Box #4', 'available', NOW() + INTERVAL '75 minutes', v_bakery_id);

    -- Food 3: Japanese Teriyaki Chicken Bento Set (Banani — 3 available + 1 fulfilled)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_food_id, v_loc_banani, 'food',
        'Japanese Teriyaki Chicken Bento Set',
        'Flame-grilled teriyaki chicken, steamed jasmine rice, 3 vegetable gyoza, and sesame wakame salad prepared fresh for evening service.',
        '/images/listings/bento_set.jpg',
        48000, 31200, 'BDT', NOW() + INTERVAL '10 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_bento;

    INSERT INTO public.food_offer_details (
        listing_id, food_category, portions_per_unit,
        pickup_start_at, pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
    ) VALUES (
        v_lst_bento, 'meal', 1,
        NOW(), NOW() + INTERVAL '11 hours', NOW() + INTERVAL '12 hours',
        'Dhaka Food House Kitchen, Road 11, Block F, Banani, Dhaka',
        ARRAY['halal', 'high-protein']
    );

    INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent) VALUES
        (v_lst_bento, 180, 15.00),
        (v_lst_bento,  90, 30.00),
        (v_lst_bento,  45, 45.00);

    INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id) VALUES
        (v_lst_bento, 'Bento Set #1', 'available', NOW() + INTERVAL '11 hours', v_food_id),
        (v_lst_bento, 'Bento Set #2', 'available', NOW() + INTERVAL '11 hours', v_food_id),
        (v_lst_bento, 'Bento Set #3', 'available', NOW() + INTERVAL '11 hours', v_food_id);

    -- Food 4: Charcoal BBQ Chicken & Garlic Naan Platter (Uttara — 4 available)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_food_id, v_loc_uttara, 'food',
        'Charcoal BBQ Chicken & Garlic Naan Platter',
        'Smoky charcoal quarter chicken, 2 butter garlic naans, mint raita, and pickled onion salad.',
        '/images/listings/bbq_chicken.jpg',
        42000, 27300, 'BDT', NOW() + INTERVAL '14 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_bbq;

    INSERT INTO public.food_offer_details (
        listing_id, food_category, portions_per_unit,
        pickup_start_at, pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
    ) VALUES (
        v_lst_bbq, 'meal', 1,
        NOW() + INTERVAL '30 minutes', NOW() + INTERVAL '15 hours', NOW() + INTERVAL '16 hours',
        'Dhaka Food House Grill, Sector 7, Uttara, Dhaka',
        ARRAY['halal']
    );

    INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent) VALUES
        (v_lst_bbq, 180, 15.00),
        (v_lst_bbq,  60, 35.00);

    INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id) VALUES
        (v_lst_bbq, 'BBQ Platter #1', 'available', NOW() + INTERVAL '15 hours', v_food_id),
        (v_lst_bbq, 'BBQ Platter #2', 'available', NOW() + INTERVAL '15 hours', v_food_id),
        (v_lst_bbq, 'BBQ Platter #3', 'available', NOW() + INTERVAL '15 hours', v_food_id),
        (v_lst_bbq, 'BBQ Platter #4', 'available', NOW() + INTERVAL '15 hours', v_food_id);

    -- Food 5: Belgian Chocolate Eclair & Macaron Assortment (Gulshan — 3 available)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_bakery_id, v_loc_gulshan, 'food',
        'Belgian Chocolate Éclair & Macaron Assortment',
        'Patisserie surplus box with 2 dark chocolate éclairs, 4 pistachio & raspberry macarons, and 1 lemon tartlet.',
        '/images/listings/eclair_macaron.jpg',
        45000, 27000, 'BDT', NOW() + INTERVAL '8 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_eclair;

    INSERT INTO public.food_offer_details (
        listing_id, food_category, portions_per_unit,
        pickup_start_at, pickup_end_at, suitability_limit_at, pickup_address, dietary_tags
    ) VALUES (
        v_lst_eclair, 'snack', 2,
        NOW(), NOW() + INTERVAL '9 hours', NOW() + INTERVAL '12 hours',
        'Gulshan Artisan Bakery, Plot 14, Gulshan 1 Avenue, Dhaka',
        ARRAY['vegetarian', 'patisserie']
    );

    INSERT INTO public.discount_rules (listing_id, threshold_minutes, discount_percent) VALUES
        (v_lst_eclair, 120, 25.00),
        (v_lst_eclair,  60, 40.00);

    INSERT INTO public.sale_units (listing_id, unit_label, unit_status, fulfilment_deadline_at, current_owner_id) VALUES
        (v_lst_eclair, 'Patisserie Box #1', 'available', NOW() + INTERVAL '9 hours', v_bakery_id),
        (v_lst_eclair, 'Patisserie Box #2', 'available', NOW() + INTERVAL '9 hours', v_bakery_id),
        (v_lst_eclair, 'Patisserie Box #3', 'available', NOW() + INTERVAL '9 hours', v_bakery_id);

    -- ------------------------------------------------------------------------
    -- 6. Verified Event Tickets (Published + Approved Eligibility + Custody)
    -- ------------------------------------------------------------------------

    -- Event Ticket 1: Dhaka Indie Music Festival
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_events_id, v_loc_gulshan, 'event_ticket',
        'Dhaka Summer Indie Music Festival — General Admission Pass',
        'Verified primary organizer ticket with instant QR reissue via Dhaka Live Events portal.',
        '/images/listings/indie_music_fest.jpg',
        120000, 84000, 'BDT', NOW() + INTERVAL '64 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_ev_indie;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_ev_indie, 'GA Pass #A-104', 'available', NOW() + INTERVAL '70 hours',
        NOW() + INTERVAL '71 hours', 'dhaka-live-events',
        encode(sha256('dhaka-live-events|INDIE-2026-GA-A104'::BYTEA), 'hex'),
        v_events_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_id, v_evt_indie, 'Dhaka Live Events', 'Dhaka Summer Indie Music Festival 2026',
        'ICCB Expo Arena, Kuril, Dhaka', NOW() + INTERVAL '3 days',
        'General Admission — Zone A (A-104)', NOW() + INTERVAL '70 hours',
        'issuer_portal_reissue', 'SYNTH-INDIE-2026-A104-PRIV'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_id, v_lst_ev_indie, v_admin_id, 'approved', 'Dhaka Live Events Organizer Portal',
        'valid_transferable', 'issuer_portal_reissue', NOW() + INTERVAL '71 hours',
        'Primary organizer allocation verified; portal QR reissue permitted up to 2h before doors.'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_ev_indie, v_events_id, 'issuer_confirmation', 'tickets/indie-fest-a104-issuer-proof.pdf', 'Organizer batch manifest #DLE-2026-09 (synthetic).');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, transfer_method)
    VALUES (v_su_id, NULL, v_events_id, 'primary_issuance');

    -- Event Ticket 2: National Tech & AI Summit (Listed by Individual Reseller Karim!)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_dhanmondi, 'event_ticket',
        'National Tech & AI Summit — Full Day Delegate Pass',
        'Unable to travel to Dhaka on summit day. Verified delegate pass eligible for official name transfer.',
        '/images/listings/tech_summit.jpg',
        150000, 105000, 'BDT', NOW() + INTERVAL '110 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_ev_tech;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_ev_tech, 'Delegate Pass #DEL-088', 'available', NOW() + INTERVAL '116 hours',
        NOW() + INTERVAL '118 hours', 'dhaka-live-events',
        encode(sha256('dhaka-live-events|TECH-2026-DEL-088'::BYTEA), 'hex'),
        v_reseller_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_id, v_evt_tech, 'Dhaka Live Events', 'National Tech & AI Innovation Summit 2026',
        'BICC Convention Hall, Agargaon, Dhaka', NOW() + INTERVAL '5 days',
        'Full-Day Delegate Pass (#DEL-088)', NOW() + INTERVAL '116 hours',
        'issuer_name_reassignment', 'SYNTH-TECH-2026-DEL088-PRIV'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_id, v_lst_ev_tech, v_admin_id, 'approved', 'BICC Summit Ticketing Desk',
        'valid_transferable', 'issuer_name_reassignment', NOW() + INTERVAL '118 hours',
        'Purchase receipt and organizer reassignment policy confirmed for individual resale.'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_ev_tech, v_reseller_id, 'ticket_receipt', 'tickets/tech-summit-del088-receipt.pdf', 'Synthetic delegate purchase invoice + transfer clause.');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, transfer_method)
    VALUES (v_su_id, v_events_id, v_reseller_id, 'original_purchase');

    -- Event Ticket 3: VIP Sci-Fi Cinema Premiere
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_events_id, v_loc_dhanmondi, 'event_ticket',
        'VIP Sci-Fi Cinema Premiere — Atmos 3D Recliner',
        'Opening night luxury VIP recliner seat with complimentary gourmet popcorn combo.',
        '/images/listings/scifi_premiere.jpg',
        75000, 45000, 'BDT', NOW() + INTERVAL '15 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_ev_scifi;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_ev_scifi, 'VIP Recliner R-12', 'available', NOW() + INTERVAL '17 hours',
        NOW() + INTERVAL '17 hours 30 minutes', 'star-cineplex-bd',
        encode(sha256('star-cineplex-bd|SCIFI-2026-VIP-R12'::BYTEA), 'hex'),
        v_events_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_id, v_evt_scifi, 'Star Cineplex Partner Desk', 'VIP Sci-Fi Cinema Premiere Night',
        'Star Cineplex VIP Lounge, Bashundhara City', NOW() + INTERVAL '18 hours',
        'VIP Recliner — Seat R-12', NOW() + INTERVAL '17 hours',
        'digital_qr_reissue', 'SYNTH-SCIFI-R12-PRIV'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_id, v_lst_ev_scifi, v_admin_id, 'approved', 'Star Cineplex Partner Voucher Registry',
        'valid_transferable', 'digital_qr_reissue', NOW() + INTERVAL '17 hours 30 minutes',
        'Unredeemed partner premiere voucher verified eligible for QR reissue.'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_ev_scifi, v_events_id, 'issuer_confirmation', 'tickets/scifi-r12-voucher-proof.pdf', 'Synthetic cinema partner allocation slip.');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, transfer_method)
    VALUES (v_su_id, NULL, v_events_id, 'primary_issuance');

    -- ------------------------------------------------------------------------
    -- 7. Verified Intercity Bus Tickets (Published — Live 3rd Major Category!)
    -- ------------------------------------------------------------------------

    -- Bus 1: Green Line DHK -> CXB (AC Business, Seat B-4)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_bus_id, v_loc_cxb, 'bus_ticket',
        'Green Line Paribahan — Dhaka → Cox''s Bazar (AC Business)',
        'Double-decker Volvo AC Business Class window seat (B-4). Verified operator counter passenger name reassignment included.',
        NULL,
        250000, 175000, 'BDT', NOW() + INTERVAL '40 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_bus_cxb;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_bus_cxb, 'Coach GL-701 · Seat B-4', 'available', NOW() + INTERVAL '44 hours',
        NOW() + INTERVAL '45 hours', 'green-line-paribahan',
        encode(sha256('green-line-paribahan|GLP-2612-8841|B-4'::BYTEA), 'hex'),
        v_bus_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.bus_ticket_details (
        sale_unit_id, operator_name, coach_number, origin_city, destination_city,
        boarding_point, departure_at, coach_class, seat_number,
        transfer_deadline_at, permitted_handover_method, booking_pnr_private
    ) VALUES (
        v_su_id, 'Green Line Paribahan', 'GL-701-CXB', 'Dhaka', 'Cox''s Bazar',
        'Arambagh Main Counter, Dhaka', NOW() + INTERVAL '48 hours',
        'AC Business', 'B-4', NOW() + INTERVAL '44 hours',
        'operator_counter_reissue', 'SYNTH-GLP-2612-8841'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_id, v_lst_bus_cxb, v_admin_id, 'approved', 'Green Line Arambagh Dispatch Policy',
        'valid_transferable', 'operator_counter_reissue', NOW() + INTERVAL '45 hours',
        'Unused PNR confirmed; Green Line counter authorizes passenger name update up to 4h pre-departure.'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_bus_cxb, v_bus_id, 'bus_pnr_slip', 'bus/greenline-gl701-b4-pnr.pdf', 'Synthetic Green Line PNR booking confirmation + counter reissue endorsement.');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, transfer_method)
    VALUES (v_su_id, NULL, v_bus_id, 'operator_issuance');

    -- Bus 2: Hanif Enterprise DHK -> CTG (AC Sleeper, Seat A-2)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_bus_id, v_loc_ctg, 'bus_ticket',
        'Hanif Enterprise — Dhaka → Chattogram (AC Sleeper)',
        'Overnight AC Sleeper lower berth A-2 from Sayedabad to GEC Circle. Operator-approved digital passenger reassignment.',
        NULL,
        140000, 98000, 'BDT', NOW() + INTERVAL '24 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_bus_ctg;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_bus_ctg, 'Coach HNF-304 · Seat A-2', 'available', NOW() + INTERVAL '27 hours',
        NOW() + INTERVAL '28 hours', 'hanif-enterprise',
        encode(sha256('hanif-enterprise|HNF-2612-4429|A-2'::BYTEA), 'hex'),
        v_bus_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.bus_ticket_details (
        sale_unit_id, operator_name, coach_number, origin_city, destination_city,
        boarding_point, departure_at, coach_class, seat_number,
        transfer_deadline_at, permitted_handover_method, booking_pnr_private
    ) VALUES (
        v_su_id, 'Hanif Enterprise', 'HNF-304-CTG', 'Dhaka', 'Chattogram',
        'Sayedabad Terminal Counter 4, Dhaka', NOW() + INTERVAL '30 hours',
        'AC Sleeper', 'A-2', NOW() + INTERVAL '27 hours',
        'operator_digital_reassignment', 'SYNTH-HNF-2612-4429'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_id, v_lst_bus_ctg, v_admin_id, 'approved', 'Hanif Enterprise Ticketing Policy',
        'valid_transferable', 'operator_digital_reassignment', NOW() + INTERVAL '28 hours',
        'Unused berth confirmed; digital passenger reassignment permitted up to 3h before departure.'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_bus_ctg, v_bus_id, 'bus_pnr_slip', 'bus/hanif-hnf304-a2-pnr.pdf', 'Synthetic Hanif e-ticket slip and operator transfer authorization.');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, transfer_method)
    VALUES (v_su_id, NULL, v_bus_id, 'operator_issuance');

    -- Bus 3: Desh Travels DHK -> SYL (AC Economy, Seat C-3)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_bus_id, v_loc_sylhet, 'bus_ticket',
        'Desh Travels — Dhaka → Sylhet (AC Economy)',
        'Morning highway express AC Economy seat C-3 departing Mohakhali to Zindabazar counter.',
        NULL,
        120000, 84000, 'BDT', NOW() + INTERVAL '30 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_bus_syl;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_bus_syl, 'Coach DSH-118 · Seat C-3', 'available', NOW() + INTERVAL '33 hours',
        NOW() + INTERVAL '34 hours', 'desh-travels',
        encode(sha256('desh-travels|DSH-2612-9102|C-3'::BYTEA), 'hex'),
        v_bus_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.bus_ticket_details (
        sale_unit_id, operator_name, coach_number, origin_city, destination_city,
        boarding_point, departure_at, coach_class, seat_number,
        transfer_deadline_at, permitted_handover_method, booking_pnr_private
    ) VALUES (
        v_su_id, 'Desh Travels', 'DSH-118-SYL', 'Dhaka', 'Sylhet',
        'Mohakhali Bus Terminal Desk 2, Dhaka', NOW() + INTERVAL '36 hours',
        'AC Economy', 'C-3', NOW() + INTERVAL '33 hours',
        'operator_counter_reissue', 'SYNTH-DSH-2612-9102'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_id, v_lst_bus_syl, v_admin_id, 'approved', 'Desh Travels Counter Verification',
        'valid_transferable', 'operator_counter_reissue', NOW() + INTERVAL '34 hours',
        'Verified unused booking with counter reissue enabled.'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_bus_syl, v_bus_id, 'bus_pnr_slip', 'bus/desh-dsh118-c3-pnr.pdf', 'Synthetic Desh Travels booking slip.');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, transfer_method)
    VALUES (v_su_id, NULL, v_bus_id, 'operator_issuance');

    -- ------------------------------------------------------------------------
    -- 8. Admin Eligibility Review Desk Queue (Pending Event, Pending Bus,
    --    Prohibited/Unknown-Policy Fixture, & Historical Rejected Example)
    -- ------------------------------------------------------------------------

    -- Pending Event Ticket (awaiting Admin decision in Review Desk)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_banani, 'event_ticket',
        'Dhaka Classical Fusion Night — Balcony Seat B-14',
        'Individual resale submission awaiting eligibility verification of organizer transfer policy.',
        '/images/listings/concert_ticket.jpg',
        110000, 75000, 'BDT', NOW() + INTERVAL '84 hours', 'pending_review', TRUE
    ) RETURNING id INTO v_lst_pending_ev;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_pending_ev, 'Balcony Seat B-14', 'unavailable', NOW() + INTERVAL '90 hours',
        'banani-cultural-society',
        encode(sha256('banani-cultural-society|CFN-2026-B14'::BYTEA), 'hex'),
        v_reseller_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_id, v_evt_classical, 'Banani Cultural Society', 'Dhaka Classical Fusion Night',
        'Banani Cultural Auditorium, Dhaka', NOW() + INTERVAL '4 days',
        'Balcony Row B — Seat 14', NOW() + INTERVAL '90 hours',
        'issuer_portal_reissue', 'SYNTH-CFN-2026-B14-PRIV'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_pending_ev, v_reseller_id, 'ticket_receipt', 'tickets/pending-cfn-b14-receipt.pdf', 'Synthetic receipt + screenshot of Banani Cultural Society transfer policy.');

    -- Pending Bus Ticket (awaiting Admin decision in Review Desk)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_cxb, 'bus_ticket',
        'Shyamoli NR Travels — Dhaka → Cox''s Bazar (AC Sleeper)',
        'Individual passenger resale submission with PNR receipt attached for counter transfer verification.',
        NULL,
        220000, 155000, 'BDT', NOW() + INTERVAL '50 hours', 'pending_review', TRUE
    ) RETURNING id INTO v_lst_pending_bus;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_pending_bus, 'Coach SHY-509 · Seat D-2', 'unavailable', NOW() + INTERVAL '54 hours',
        'shyamoli-nr-travels',
        encode(sha256('shyamoli-nr-travels|SHY-2612-5091|D-2'::BYTEA), 'hex'),
        v_reseller_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.bus_ticket_details (
        sale_unit_id, operator_name, coach_number, origin_city, destination_city,
        boarding_point, departure_at, coach_class, seat_number,
        transfer_deadline_at, permitted_handover_method, booking_pnr_private
    ) VALUES (
        v_su_id, 'Shyamoli NR Travels', 'SHY-509-CXB', 'Dhaka', 'Cox''s Bazar',
        'Gabtoli Shyamoli Counter 2, Dhaka', NOW() + INTERVAL '58 hours',
        'AC Sleeper', 'D-2', NOW() + INTERVAL '54 hours',
        'operator_counter_reissue', 'SYNTH-SHY-2612-5091'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_pending_bus, v_reseller_id, 'bus_pnr_slip', 'bus/pending-shyamoli-509-d2.pdf', 'Synthetic Shyamoli NR PNR slip + counter transfer rules.');

    -- Prohibited / Unknown-Policy Fixture (Pending in Review Desk for live FR-VERIFY-01 rejection demo!)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_mirpur, 'event_ticket',
        '[FIXTURE: Unknown/Prohibited Policy] Invitational Club VIP Gala Pass',
        'Test fixture with missing issuer transfer permission and suspected non-transferable guest-list clause. Reviewers MUST reject per FR-VERIFY-01.',
        '/images/listings/football_cup.jpg',
        300000, 180000, 'BDT', NOW() + INTERVAL '120 hours', 'pending_review', TRUE
    ) RETURNING id INTO v_lst_prohibited_ev;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_prohibited_ev, 'VIP Guest Pass #PROHIB-01', 'unavailable', NOW() + INTERVAL '130 hours',
        'dhaka-club-invitational',
        encode(sha256('dhaka-club-invitational|VIP-PROHIB-01'::BYTEA), 'hex'),
        v_reseller_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_id, v_evt_prohibited, 'Dhaka Club Invitational (Policy Unknown)',
        'Invitational Club VIP Charity Dinner (Non-Transferable)',
        'Dhaka Club Grand Ballroom', NOW() + INTERVAL '6 days',
        'Named VIP Table 3', NOW() + INTERVAL '130 hours',
        'unverified_seller_claim', 'SYNTH-PROHIB-01-PRIV'
    );

    INSERT INTO public.private_evidence (sale_unit_id, listing_id, uploaded_by, evidence_type, storage_path, summary_note)
    VALUES (v_su_id, v_lst_prohibited_ev, v_reseller_id, 'ownership_proof', 'tickets/fixture-prohibited-unknown-policy.pdf', 'FIXTURE: Seller self-claim only; issuer transfer policy unknown/prohibited (must reject under FR-VERIFY-01).');

    -- Already-Rejected Historical Fixture (populates Review Desk audit history for TC-12)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_mirpur, 'event_ticket',
        '[REJECTED FIXTURE] Named Corporate Pass — Non-Transferable',
        'Previously rejected submission demonstrating recorded reviewer audit trail (FR-VERIFY-03).',
        NULL,
        100000, 60000, 'BDT', NOW() + INTERVAL '72 hours', 'rejected', TRUE
    ) RETURNING id INTO v_lst_rejected_ev;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        issuer_slug, canonical_ref_hash, current_owner_id
    ) VALUES (
        v_lst_rejected_ev, 'Corp Pass #REJ-99', 'unavailable', NOW() + INTERVAL '80 hours',
        'dhaka-club-invitational',
        encode(sha256('dhaka-club-invitational|CORP-REJ-99'::BYTEA), 'hex'),
        v_reseller_id
    ) RETURNING id INTO v_su_id;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_id, v_evt_prohibited, 'Dhaka Club Invitational',
        'Invitational Club VIP Charity Dinner (Non-Transferable)',
        'Dhaka Club Grand Ballroom', NOW() + INTERVAL '6 days',
        'Corporate Badge #REJ-99', NOW() + INTERVAL '80 hours',
        'prohibited', 'SYNTH-REJ-99-PRIV'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, reason
    ) VALUES (
        v_su_id, v_lst_rejected_ev, v_admin_id, 'rejected', 'Issuer Terms Section 4.2',
        'prohibited_non_transferable', NULL,
        'Rejected per FR-VERIFY-01: issuer explicitly forbids third-party resale and requires original photo ID at gate.'
    );

    -- ------------------------------------------------------------------------
    -- 9. Draft-Only Compliance Fixtures (Train NID-Blocked, Coupon, Voucher)
    -- ------------------------------------------------------------------------

    -- Train Ticket Draft (NID-Blocked under Bangladesh Railway regulations)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_ctg, 'train_ticket',
        '[DRAFT ONLY] Bangladesh Railway — Suborna Express (702) Dhaka → Chattogram',
        'Saved draft demonstrating transport form persistence (FR-TRANS-02). Publication is permanently blocked due to Bangladesh Railway NID passenger verification rules.',
        NULL,
        96600, 75000, 'BDT', NOW() + INTERVAL '3 days', 'draft', TRUE
    ) RETURNING id INTO v_lst_draft_train;

    INSERT INTO public.draft_entitlement_details (listing_id, entitlement_kind, payload_json, compliance_note)
    VALUES (
        v_lst_draft_train,
        'train_ticket',
        jsonb_build_object(
            'operator', 'Bangladesh Railway',
            'train_name', 'Suborna Express',
            'train_number', '702',
            'origin_station', 'Dhaka Kamalapur (DA)',
            'destination_station', 'Chattogram (CGP)',
            'coach', 'UMA',
            'seat_number', '42',
            'travel_class', 'Snigdha (AC Chair)',
            'passenger_restriction', 'NID / Birth Registration mandatory at boarding; non-transferable',
            'publication_allowed', FALSE
        ),
        'Blocked from live trading: Bangladesh Railway e-tickets are legally tied to verified passenger NID/Birth Registration via Shohoz/eticket.railway.gov.bd and cannot be reassigned without an official railway transfer API (SRS FR-LIST-03, FR-TRANS-03).'
    );

    -- Coupon Draft (FR-COUPON-01)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_dhanmondi, 'coupon',
        '[DRAFT ONLY] Aarong Festive Apparel — 25% Discount Coupon',
        'Draft-only merchant coupon fixture demonstrating percentage benefit, minimum spend, and single-use persistence (FR-COUPON-01).',
        NULL,
        50000, 25000, 'BDT', NOW() + INTERVAL '10 days', 'draft', TRUE
    ) RETURNING id INTO v_lst_draft_coupon;

    INSERT INTO public.draft_entitlement_details (listing_id, entitlement_kind, payload_json, compliance_note)
    VALUES (
        v_lst_draft_coupon,
        'coupon',
        jsonb_build_object(
            'issuer', 'Aarong Lifestyle',
            'benefit_type', 'percentage',
            'benefit_value', 25,
            'min_spend_minor', 200000,
            'currency', 'BDT',
            'usage_mode', 'single_use',
            'eligibility_conditions', 'Valid on regular-priced festive apparel in Dhaka outlets; excludes gold jewelry.',
            'publication_allowed', FALSE
        ),
        'Draft-only in current academic release (FR-LIST-03 / FR-COUPON-01): merchant coupon live resale awaits issuer redemption verification API.'
    );

    -- Gift Voucher Draft (FR-VOUCHER-01)
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_reseller_id, v_loc_gulshan, 'voucher',
        '[DRAFT ONLY] Shwapno Superstore — ৳1,000 Gift Voucher (৳750 Remaining)',
        'Draft-only partial-balance gift voucher fixture storing denomination and evidenced remaining balance distinctly (FR-VOUCHER-01).',
        NULL,
        75000, 58000, 'BDT', NOW() + INTERVAL '14 days', 'draft', TRUE
    ) RETURNING id INTO v_lst_draft_voucher;

    INSERT INTO public.draft_entitlement_details (listing_id, entitlement_kind, payload_json, compliance_note)
    VALUES (
        v_lst_draft_voucher,
        'voucher',
        jsonb_build_object(
            'issuer', 'Shwapno Superstore',
            'denomination_minor', 100000,
            'remaining_balance_minor', 75000,
            'currency', 'BDT',
            'redemption_channels', ARRAY['in_store_pos'],
            'balance_evidence_status', 'issuer_check_pending',
            'publication_allowed', FALSE
        ),
        'Draft-only in current academic release (FR-LIST-03 / FR-VOUCHER-01): gift voucher trading requires issuer-backed remaining balance verification.'
    );

    -- ------------------------------------------------------------------------
    -- 10. Fulfilled Orders, Payments, Events, Wallet Passes & Verified Reviews
    -- ------------------------------------------------------------------------

    -- Order 1: buyer@lastcall.test fulfilled Kacchi Biryani rescue (saves ৳208.00)
    INSERT INTO public.orders (
        buyer_id, listing_id, quantity, quoted_amount_minor, currency,
        order_status, hold_expires_at, fulfilment_deadline_at,
        fulfilled_at, fulfilled_by, fulfilment_method, fulfilment_note, created_at
    ) VALUES (
        v_buyer1_id, v_lst_kacchi, 1, 31200, 'BDT',
        'fulfilled', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '7 hours',
        NOW() - INTERVAL '1 hour 15 minutes', v_food_id, 'in_store_pickup',
        'Collected at Dhanmondi 27 counter with pickup code verified.', NOW() - INTERVAL '2 hours 10 minutes'
    ) RETURNING id INTO v_ord_food1;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        current_owner_id, sold_order_id
    ) VALUES (
        v_lst_kacchi, 'Kacchi Feast Box #0 (Fulfilled)', 'sold', NOW() + INTERVAL '7 hours',
        v_buyer1_id, v_ord_food1
    ) RETURNING id INTO v_su_kacchi_sold;

    INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor)
    VALUES (v_ord_food1, v_su_kacchi_sold, 31200);

    INSERT INTO public.payment_attempts (
        order_id, provider, idempotency_key, transaction_reference,
        amount_minor, currency, attempt_status, application_disposition,
        card_type, gateway_payload, verified_at
    ) VALUES (
        v_ord_food1, 'sslcommerz_sandbox', 'seed-idem-food-001', 'SSLCZ-SBX-SEED-001',
        31200, 'BDT', 'succeeded', 'applied',
        'BKASH-BKash', jsonb_build_object('status', 'VALID', 'val_id', 'VAL-SEED-001', 'bank_tran_id', 'BK-SEED-001'),
        NOW() - INTERVAL '2 hours 5 minutes'
    );

    INSERT INTO public.order_events (order_id, actor_id, actor_type, from_status, to_status, event_type, note, created_at) VALUES
        (v_ord_food1, v_buyer1_id, 'buyer', NULL, 'held', 'hold_created', 'Reserved 1 Kacchi Feast Box at frozen 40% discount price.', NOW() - INTERVAL '2 hours 10 minutes'),
        (v_ord_food1, NULL, 'payment_provider', 'held', 'confirmed', 'payment_applied', 'SSLCOMMERZ Sandbox bKash payment validated atomically.', NOW() - INTERVAL '2 hours 5 minutes'),
        (v_ord_food1, v_food_id, 'seller', 'confirmed', 'fulfilled', 'order_fulfilled', 'Pickup completed within stated food window.', NOW() - INTERVAL '1 hour 15 minutes');

    INSERT INTO public.notifications (user_id, order_id, title, body, kind, is_read) VALUES
        (v_buyer1_id, v_ord_food1, 'Food Rescue Confirmed & Collected', 'Your Royal Mutton Kacchi Biryani & Firni Feast order was picked up. You saved ৳208.00!', 'order_fulfilled', TRUE);

    INSERT INTO public.reviews (order_id, buyer_id, seller_id, rating, review_text)
    VALUES (
        v_ord_food1, v_buyer1_id, v_food_id, 5,
        'Piping hot kacchi biryani and generous firni portion. Smooth counter pickup in Dhanmondi and saved over ৳200!'
    );

    -- Order 2: buyer2@lastcall.test fulfilled Teriyaki Bento rescue (saves ৳168.00)
    INSERT INTO public.orders (
        buyer_id, listing_id, quantity, quoted_amount_minor, currency,
        order_status, hold_expires_at, fulfilment_deadline_at,
        fulfilled_at, fulfilled_by, fulfilment_method, fulfilment_note, created_at
    ) VALUES (
        v_buyer2_id, v_lst_bento, 1, 31200, 'BDT',
        'fulfilled', NOW() - INTERVAL '3 hours', NOW() + INTERVAL '11 hours',
        NOW() - INTERVAL '2 hours', v_food_id, 'in_store_pickup',
        'Collected at Banani Road 11 kitchen.', NOW() - INTERVAL '3 hours 10 minutes'
    ) RETURNING id INTO v_ord_food2;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        current_owner_id, sold_order_id
    ) VALUES (
        v_lst_bento, 'Bento Set #0 (Fulfilled)', 'sold', NOW() + INTERVAL '11 hours',
        v_buyer2_id, v_ord_food2
    ) RETURNING id INTO v_su_bento_sold;

    INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor)
    VALUES (v_ord_food2, v_su_bento_sold, 31200);

    INSERT INTO public.payment_attempts (
        order_id, provider, idempotency_key, transaction_reference,
        amount_minor, currency, attempt_status, application_disposition,
        card_type, gateway_payload, verified_at
    ) VALUES (
        v_ord_food2, 'simulator', 'seed-idem-food-002', 'SIM-SEED-002',
        31200, 'BDT', 'succeeded', 'applied',
        'SIMULATOR-TIMELY-SUCCESS', jsonb_build_object('mode', 'academic_simulator', 'outcome', 'timely_success'),
        NOW() - INTERVAL '3 hours 5 minutes'
    );

    INSERT INTO public.order_events (order_id, actor_id, actor_type, from_status, to_status, event_type, note, created_at) VALUES
        (v_ord_food2, v_buyer2_id, 'buyer', NULL, 'held', 'hold_created', 'Reserved 1 Bento Set at 35% off.', NOW() - INTERVAL '3 hours 10 minutes'),
        (v_ord_food2, NULL, 'payment_provider', 'held', 'confirmed', 'payment_applied', 'Academic Payment Simulator timely success applied.', NOW() - INTERVAL '3 hours 5 minutes'),
        (v_ord_food2, v_food_id, 'seller', 'confirmed', 'fulfilled', 'order_fulfilled', 'Pickup confirmed by seller.', NOW() - INTERVAL '2 hours');

    INSERT INTO public.reviews (order_id, buyer_id, seller_id, rating, review_text)
    VALUES (
        v_ord_food2, v_buyer2_id, v_food_id, 5,
        'Super fresh teriyaki bento and zero packaging waste. Best last-minute dinner find in Banani.'
    );

    -- Order 3: Fulfilled Event Ticket in buyer@lastcall.test's Digital Ticket Wallet
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_events_id, v_loc_dhanmondi, 'event_ticket',
        'All-Star Standup Comedy Gala — Front Zone A Ticket',
        'Front row Zone A seating with priority gate entry.',
        '/images/listings/comedy_gala.jpg',
        80000, 52000, 'BDT', NOW() + INTERVAL '40 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_ev_comedy;

    INSERT INTO public.orders (
        buyer_id, listing_id, quantity, quoted_amount_minor, currency,
        order_status, hold_expires_at, fulfilment_deadline_at,
        fulfilled_at, fulfilled_by, fulfilment_method, fulfilment_note, created_at
    ) VALUES (
        v_buyer1_id, v_lst_ev_comedy, 1, 52000, 'BDT',
        'fulfilled', NOW() - INTERVAL '4 hours', NOW() + INTERVAL '44 hours',
        NOW() - INTERVAL '3 hours 40 minutes', v_events_id, 'issuer_portal_reissue',
        'Reissued digital QR pass directly to Rahim Ahmed via Dhaka Live Events portal.', NOW() - INTERVAL '4 hours 10 minutes'
    ) RETURNING id INTO v_ord_ev1;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id, sold_order_id
    ) VALUES (
        v_lst_ev_comedy, 'Zone A · Seat A-11', 'sold', NOW() + INTERVAL '44 hours',
        NOW() + INTERVAL '46 hours', 'dhaka-live-events',
        encode(sha256('dhaka-live-events|COMEDY-2026-ZA-11'::BYTEA), 'hex'),
        v_buyer1_id, v_ord_ev1
    ) RETURNING id INTO v_su_comedy_sold;

    INSERT INTO public.event_ticket_details (
        sale_unit_id, event_id, issuer_name, event_name, venue_name,
        event_start_at, seat_or_tier, transfer_deadline_at, permitted_handover_method, ticket_code_private
    ) VALUES (
        v_su_comedy_sold, v_evt_comedy, 'Dhaka Live Events', 'All-Star Standup Comedy Gala Live',
        'National Theatre Hall, Segunbagicha, Dhaka', NOW() + INTERVAL '2 days',
        'Front Zone A — Seat A-11', NOW() + INTERVAL '44 hours',
        'issuer_portal_reissue', 'SYNTH-COMEDY-ZA11-WALLET'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_comedy_sold, v_lst_ev_comedy, v_admin_id, 'approved', 'Dhaka Live Events Organizer Portal',
        'valid_transferable', 'issuer_portal_reissue', NOW() + INTERVAL '46 hours',
        'Primary organizer pass approved for digital QR reissue.'
    );

    INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor)
    VALUES (v_ord_ev1, v_su_comedy_sold, 52000);

    INSERT INTO public.payment_attempts (
        order_id, provider, idempotency_key, transaction_reference,
        amount_minor, currency, attempt_status, application_disposition,
        card_type, gateway_payload, verified_at
    ) VALUES (
        v_ord_ev1, 'sslcommerz_sandbox', 'seed-idem-ev-003', 'SSLCZ-SBX-SEED-003',
        52000, 'BDT', 'succeeded', 'applied',
        'VISA-SSL', jsonb_build_object('status', 'VALID', 'val_id', 'VAL-SEED-003'),
        NOW() - INTERVAL '4 hours 5 minutes'
    );

    INSERT INTO public.order_events (order_id, actor_id, actor_type, from_status, to_status, event_type, note, created_at) VALUES
        (v_ord_ev1, v_buyer1_id, 'buyer', NULL, 'held', 'hold_created', 'Reserved Comedy Gala Zone A pass.', NOW() - INTERVAL '4 hours 10 minutes'),
        (v_ord_ev1, NULL, 'payment_provider', 'held', 'confirmed', 'payment_applied', 'SSLCOMMERZ Sandbox VISA validated.', NOW() - INTERVAL '4 hours 5 minutes'),
        (v_ord_ev1, v_events_id, 'seller', 'confirmed', 'fulfilled', 'order_fulfilled', 'Authorized issuer portal reissue completed.', NOW() - INTERVAL '3 hours 40 minutes');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, order_id, transfer_method, transferred_at) VALUES
        (v_su_comedy_sold, NULL, v_events_id, NULL, 'primary_issuance', NOW() - INTERVAL '2 days'),
        (v_su_comedy_sold, v_events_id, v_buyer1_id, v_ord_ev1, 'issuer_portal_reissue', NOW() - INTERVAL '3 hours 40 minutes');

    INSERT INTO public.notifications (user_id, order_id, title, body, kind, is_read) VALUES
        (v_buyer1_id, v_ord_ev1, 'Event Ticket Ready in Wallet', 'Your All-Star Standup Comedy Gala pass (Zone A-11) has been reissued to your Digital Ticket Wallet.', 'order_fulfilled', FALSE);

    -- Order 4: Fulfilled Intercity Bus Pass in buyer@lastcall.test's Digital Ticket Wallet
    INSERT INTO public.listings (
        seller_id, location_id, category, title, description, image_url,
        original_price_minor, sale_price_minor, currency, sales_cutoff_at, listing_status, is_demo
    ) VALUES (
        v_bus_id, v_loc_ctg, 'bus_ticket',
        'Green Line Paribahan — Dhaka → Chattogram (AC Business)',
        'Executive AC Business Class seat B-1 departing Kallyanpur Counter to GEC Circle.',
        NULL,
        160000, 112000, 'BDT', NOW() + INTERVAL '28 hours', 'published', TRUE
    ) RETURNING id INTO v_lst_bus_wallet;

    INSERT INTO public.orders (
        buyer_id, listing_id, quantity, quoted_amount_minor, currency,
        order_status, hold_expires_at, fulfilment_deadline_at,
        fulfilled_at, fulfilled_by, fulfilment_method, fulfilment_note, created_at
    ) VALUES (
        v_buyer1_id, v_lst_bus_wallet, 1, 112000, 'BDT',
        'fulfilled', NOW() - INTERVAL '5 hours', NOW() + INTERVAL '32 hours',
        NOW() - INTERVAL '4 hours 30 minutes', v_bus_id, 'operator_counter_reissue',
        'Passenger name updated to Rahim Ahmed on Green Line manifest GL-202.', NOW() - INTERVAL '5 hours 10 minutes'
    ) RETURNING id INTO v_ord_bus1;

    INSERT INTO public.sale_units (
        listing_id, unit_label, unit_status, fulfilment_deadline_at,
        eligibility_expires_at, issuer_slug, canonical_ref_hash, current_owner_id, sold_order_id
    ) VALUES (
        v_lst_bus_wallet, 'Coach GL-202 · Seat B-1', 'sold', NOW() + INTERVAL '32 hours',
        NOW() + INTERVAL '34 hours', 'green-line-paribahan',
        encode(sha256('green-line-paribahan|GLP-2612-2021|B-1'::BYTEA), 'hex'),
        v_buyer1_id, v_ord_bus1
    ) RETURNING id INTO v_su_bus_wallet_sold;

    INSERT INTO public.bus_ticket_details (
        sale_unit_id, operator_name, coach_number, origin_city, destination_city,
        boarding_point, departure_at, coach_class, seat_number,
        transfer_deadline_at, permitted_handover_method, booking_pnr_private
    ) VALUES (
        v_su_bus_wallet_sold, 'Green Line Paribahan', 'GL-202-CTG', 'Dhaka', 'Chattogram',
        'Kallyanpur Main Counter, Dhaka', NOW() + INTERVAL '36 hours',
        'AC Business', 'B-1', NOW() + INTERVAL '32 hours',
        'operator_counter_reissue', 'SYNTH-GLP-2612-2021'
    );

    INSERT INTO public.eligibility_decisions (
        sale_unit_id, listing_id, reviewer_id, decision, issuer_source,
        observed_status, permitted_handover_method, eligibility_expires_at, reason
    ) VALUES (
        v_su_bus_wallet_sold, v_lst_bus_wallet, v_admin_id, 'approved', 'Green Line Kallyanpur Dispatch',
        'valid_transferable', 'operator_counter_reissue', NOW() + INTERVAL '34 hours',
        'Verified operator allocation with counter reassignment enabled.'
    );

    INSERT INTO public.order_units (order_id, sale_unit_id, unit_price_minor)
    VALUES (v_ord_bus1, v_su_bus_wallet_sold, 112000);

    INSERT INTO public.payment_attempts (
        order_id, provider, idempotency_key, transaction_reference,
        amount_minor, currency, attempt_status, application_disposition,
        card_type, gateway_payload, verified_at
    ) VALUES (
        v_ord_bus1, 'sslcommerz_sandbox', 'seed-idem-bus-004', 'SSLCZ-SBX-SEED-004',
        112000, 'BDT', 'succeeded', 'applied',
        'NAGAD-Nagad', jsonb_build_object('status', 'VALID', 'val_id', 'VAL-SEED-004'),
        NOW() - INTERVAL '5 hours 5 minutes'
    );

    INSERT INTO public.order_events (order_id, actor_id, actor_type, from_status, to_status, event_type, note, created_at) VALUES
        (v_ord_bus1, v_buyer1_id, 'buyer', NULL, 'held', 'hold_created', 'Reserved Green Line Coach GL-202 Seat B-1.', NOW() - INTERVAL '5 hours 10 minutes'),
        (v_ord_bus1, NULL, 'payment_provider', 'held', 'confirmed', 'payment_applied', 'SSLCOMMERZ Sandbox Nagad payment confirmed.', NOW() - INTERVAL '5 hours 5 minutes'),
        (v_ord_bus1, v_bus_id, 'seller', 'confirmed', 'fulfilled', 'order_fulfilled', 'Operator counter passenger reassignment completed.', NOW() - INTERVAL '4 hours 30 minutes');

    INSERT INTO public.ticket_ownership_history (sale_unit_id, from_user_id, to_user_id, order_id, transfer_method, transferred_at) VALUES
        (v_su_bus_wallet_sold, NULL, v_bus_id, NULL, 'operator_issuance', NOW() - INTERVAL '1 day'),
        (v_su_bus_wallet_sold, v_bus_id, v_buyer1_id, v_ord_bus1, 'operator_counter_reissue', NOW() - INTERVAL '4 hours 30 minutes');

    INSERT INTO public.notifications (user_id, order_id, title, body, kind, is_read) VALUES
        (v_buyer1_id, v_ord_bus1, 'Bus Boarding Pass Reassigned', 'Green Line DHK → CTG (Coach GL-202, Seat B-1) is now reassigned to your name in Digital Ticket Wallet.', 'order_fulfilled', FALSE);

    -- ------------------------------------------------------------------------
    -- 11. Follows, Preferences & Community Hub (3 Posts, Comments, Likes, Edit)
    -- ------------------------------------------------------------------------

    INSERT INTO public.followed_sellers (follower_id, seller_id) VALUES
        (v_buyer1_id, v_food_id),
        (v_buyer1_id, v_bakery_id),
        (v_buyer1_id, v_bus_id),
        (v_buyer2_id, v_events_id),
        (v_buyer2_id, v_food_id);

    INSERT INTO public.user_preferences (user_id, preferred_category, preferred_city, preferred_area) VALUES
        (v_buyer1_id, 'food', 'Dhaka', 'Dhanmondi'),
        (v_buyer2_id, 'event_ticket', 'Dhaka', 'Gulshan');

    -- Post 1: Surplus Food Rescue story
    INSERT INTO public.community_posts (author_id, topic, title, content, is_edited, created_at)
    VALUES (
        v_buyer1_id, 'food',
        'Rescued Dhanmondi Kacchi Biryani at 40% off before closing!',
        'Just picked up my Royal Mutton Kacchi box from Dhaka Food House on Road 27. The dynamic discount dropped to 40% under the 60-minute threshold, food was freshly sealed, and nothing went to waste tonight.',
        FALSE, NOW() - INTERVAL '1 hour'
    ) RETURNING id INTO v_post1_id;

    INSERT INTO public.community_comments (post_id, author_id, content, created_at)
    VALUES (
        v_post1_id, v_bakery_id,
        'Love seeing evening pickups succeed! We also put our remaining sourdough loaves up around 8:30 PM in Gulshan 1.',
        NOW() - INTERVAL '45 minutes'
    ) RETURNING id INTO v_comment1_id;

    INSERT INTO public.community_comments (post_id, parent_id, author_id, content, created_at)
    VALUES (
        v_post1_id, v_comment1_id, v_buyer1_id,
        'Just followed Gulshan Artisan Bakery so I catch the next sourdough drop!',
        NOW() - INTERVAL '30 minutes'
    );

    INSERT INTO public.community_likes (post_id, user_id) VALUES
        (v_post1_id, v_buyer2_id),
        (v_post1_id, v_food_id),
        (v_post1_id, v_bakery_id);

    -- Post 2: Intercity Bus transfer tips
    INSERT INTO public.community_posts (author_id, topic, title, content, is_edited, created_at)
    VALUES (
        v_reseller_id, 'bus',
        'Tip: Always check operator transfer cutoffs before listing Cox''s Bazar bus seats',
        'Green Line and Desh Travels allow counter passenger name reassignment up to 3–4 hours before departure, whereas Bangladesh Railway train tickets cannot be resold due to mandatory NID matching. Uploading the clear PNR slip makes Admin review super fast.',
        FALSE, NOW() - INTERVAL '5 hours'
    ) RETURNING id INTO v_post2_id;

    INSERT INTO public.community_comments (post_id, author_id, content, created_at)
    VALUES (
        v_post2_id, v_bus_id,
        'Confirmed — once the buyer pays, our dispatch desk updates the passenger manifest and the new boarding pass shows up right in their Digital Ticket Wallet.',
        NOW() - INTERVAL '4 hours'
    );

    INSERT INTO public.community_likes (post_id, user_id) VALUES
        (v_post2_id, v_buyer1_id),
        (v_post2_id, v_bus_id);

    -- Post 3: Event Ticket custody chain (with recorded edit history)
    INSERT INTO public.community_posts (author_id, topic, title, content, is_edited, created_at)
    VALUES (
        v_buyer2_id, 'events',
        'Why verified chain-of-custody beats random social-media ticket groups',
        'Two friends got burned by duplicate PDF concert tickets last season. Seeing the canonical duplicate check and full ownership history before checkout on LastCall makes last-minute concert buys stress-free.',
        TRUE, NOW() - INTERVAL '8 hours'
    ) RETURNING id INTO v_post3_id;

    INSERT INTO public.community_post_edits (post_id, old_title, old_content, old_topic, edited_at)
    VALUES (
        v_post3_id,
        'Verified ticket custody vs Facebook groups',
        'Seeing the duplicate check and ownership history before checkout makes last-minute concert buys way safer.',
        'events',
        NOW() - INTERVAL '7 hours 30 minutes'
    );

    INSERT INTO public.community_comments (post_id, author_id, content, created_at)
    VALUES (
        v_post3_id, v_events_id,
        'Every ticket we issue or approve on LastCall gets a unique canonical hash so the same ticket code can never be listed twice.',
        NOW() - INTERVAL '6 hours'
    );

    INSERT INTO public.community_likes (post_id, user_id) VALUES
        (v_post3_id, v_buyer1_id),
        (v_post3_id, v_events_id);

    -- 1 Open Moderation Report (non-blocking sample for Admin Moderation Center)
    INSERT INTO public.reports (reporter_id, listing_id, report_reason, report_status)
    VALUES (
        v_buyer2_id, v_lst_prohibited_ev,
        'Fixture report: suspected non-transferable invitational pass listed without official organizer approval.',
        'open'
    );

END $$;
