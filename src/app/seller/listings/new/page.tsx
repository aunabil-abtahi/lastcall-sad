"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Bus,
  CalendarPlus,
  Clock,
  FileEdit,
  Gift,
  Image as ImageIcon,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Ticket,
  TrainFront,
  Trash2,
  Upload,
  UtensilsCrossed,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  ErrorBanner,
  InlineFieldError,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { bdtToMinor, formatBDT, formatDhakaTime } from "@/lib/format";
import type {
  CoachClass,
  EventRecord,
  FoodCategory,
  Listing,
  Location,
} from "@/lib/types";
import { SellerShell } from "../../_components/SellerShell";

type StudioTab = "food" | "event_ticket" | "bus_ticket" | "train_ticket" | "coupon_voucher";

const PRESET_FOOD_IMAGES = [
  { label: "Biryani Box", path: "/images/listings/biryani_box.jpg" },
  { label: "Biryani Feast", path: "/images/listings/biryani_feast.jpg" },
  { label: "Sourdough Box", path: "/images/listings/sourdough_box.jpg" },
  { label: "Eclair & Macaron", path: "/images/listings/eclair_macaron.jpg" },
  { label: "BBQ Chicken", path: "/images/listings/bbq_chicken.jpg" },
  { label: "Bento Set", path: "/images/listings/bento_set.jpg" },
  { label: "Juice Trio", path: "/images/listings/juice_trio.jpg" },
];

const PRESET_EVENT_IMAGES = [
  { label: "Concert Pass", path: "/images/listings/concert_ticket.jpg" },
  { label: "Indie Music Fest", path: "/images/listings/indie_music_fest.jpg" },
  { label: "Comedy Gala", path: "/images/listings/comedy_gala.jpg" },
  { label: "Tech Summit", path: "/images/listings/tech_summit.jpg" },
  { label: "Football Cup", path: "/images/listings/football_cup.jpg" },
  { label: "Sci-Fi Premiere", path: "/images/listings/scifi_premiere.jpg" },
];

const BUS_OPERATORS = [
  "Green Line Paribahan",
  "Hanif Enterprise",
  "Shyamoli NR Travels",
  "Desh Travels",
  "Ena Transport",
];

const BUS_ROUTE_PRESETS = [
  { origin: "Dhaka", destination: "Cox's Bazar", counter: "Arambagh AC Counter, Dhaka" },
  { origin: "Dhaka", destination: "Chattogram", counter: "Sayedabad / Arambagh Counter" },
  { origin: "Dhaka", destination: "Sylhet", counter: "Fakirapool Counter, Dhaka" },
  { origin: "Dhaka", destination: "Rajshahi", counter: "Kallyanpur Counter, Dhaka" },
  { origin: "Dhaka", destination: "Khulna", counter: "Gabtoli AC Counter, Dhaka" },
];

const DIETARY_PRESETS = ["Halal", "Freshly Baked", "Chef Special", "Vegetarian", "Spicy", "Ready to Eat"];

interface TierDraft {
  id: string;
  threshold_minutes: string;
  discount_percent: string;
}

function toLocalInput(offsetMinutes: number): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ListingStudioInner() {
  const searchParams = useSearchParams();
  const { user, apiFetch } = useAuth();

  const initialTab = useMemo<StudioTab>(() => {
    const t = searchParams.get("tab");
    if (
      t === "food" ||
      t === "event_ticket" ||
      t === "bus_ticket" ||
      t === "train_ticket" ||
      t === "coupon_voucher"
    ) {
      return t;
    }
    if (
      user?.seller_profile?.verification_status === "approved" &&
      user.seller_profile.seller_type === "bus_operator"
    ) {
      return "bus_ticket";
    }
    if (
      user?.seller_profile?.verification_status === "approved" &&
      user.seller_profile.seller_type === "event_organizer"
    ) {
      return "event_ticket";
    }
    return "food";
  }, [searchParams, user]);

  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [locations, setLocations] = useState<Location[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [recentListings, setRecentListings] = useState<Listing[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [createdListing, setCreatedListing] = useState<Listing | null>(null);

  // Shared location default
  const [locationId, setLocationId] = useState<string>("");

  // --- TAB 1: FOOD RESCUE ---
  const [foodTitle, setFoodTitle] = useState<string>("");
  const [foodDesc, setFoodDesc] = useState<string>("");
  const [foodCategory, setFoodCategory] = useState<FoodCategory>("meal");
  const [foodPickupAddress, setFoodPickupAddress] = useState<string>("Road 27, Dhanmondi, Dhaka");
  const [foodOriginalBdt, setFoodOriginalBdt] = useState<string>("560");
  const [foodSaleBdt, setFoodSaleBdt] = useState<string>("390");
  const [foodUnitCount, setFoodUnitCount] = useState<string>("4");
  const [foodPortions, setFoodPortions] = useState<string>("1");
  const [foodPickupStart, setFoodPickupStart] = useState<string>(() => toLocalInput(30));
  const [foodPickupEnd, setFoodPickupEnd] = useState<string>(() => toLocalInput(180));
  const [foodSalesCutoff, setFoodSalesCutoff] = useState<string>(() => toLocalInput(165));
  const [foodSuitability, setFoodSuitability] = useState<string>(() => toLocalInput(240));
  const [foodImagePreset, setFoodImagePreset] = useState<string>("/images/listings/biryani_box.jpg");
  const [foodImageFile, setFoodImageFile] = useState<File | null>(null);
  const [foodDietaryTags, setFoodDietaryTags] = useState<string[]>(["Halal", "Ready to Eat"]);
  const [discountTiers, setDiscountTiers] = useState<TierDraft[]>([
    { id: "tier-1", threshold_minutes: "120", discount_percent: "40" },
    { id: "tier-2", threshold_minutes: "60", discount_percent: "55" },
  ]);

  // --- TAB 2: EVENT TICKET ---
  const [selectedEventId, setSelectedEventId] = useState<string>(searchParams.get("eventId") ?? "");
  const [evTitle, setEvTitle] = useState<string>("");
  const [evDesc, setEvDesc] = useState<string>("");
  const [evIssuerName, setEvIssuerName] = useState<string>("Dhaka Live Events");
  const [evEventName, setEvEventName] = useState<string>("");
  const [evVenueName, setEvVenueName] = useState<string>("");
  const [evStartAt, setEvStartAt] = useState<string>(() => toLocalInput(72 * 60));
  const [evTransferDeadline, setEvTransferDeadline] = useState<string>(() => toLocalInput(68 * 60));
  const [evSalesCutoff, setEvSalesCutoff] = useState<string>(() => toLocalInput(66 * 60));
  const [evSeatOrTier, setEvSeatOrTier] = useState<string>("Zone A · Row 4 · Seat 12");
  const [evHandoverMethod, setEvHandoverMethod] = useState<string>(
    "Official Organizer Gate Name Reassignment"
  );
  const [evOriginalBdt, setEvOriginalBdt] = useState<string>("2500");
  const [evSaleBdt, setEvSaleBdt] = useState<string>("1850");
  const [evCanonicalRef, setEvCanonicalRef] = useState<string>("");
  const [evEvidencePath, setEvEvidencePath] = useState<string>("");
  const [evEvidenceFile, setEvEvidenceFile] = useState<File | null>(null);
  const [evEvidenceNote, setEvEvidenceNote] = useState<string>("");
  const [evImagePreset, setEvImagePreset] = useState<string>("/images/listings/concert_ticket.jpg");

  // --- TAB 3: INTERCITY BUS TICKET ---
  const [busTitle, setBusTitle] = useState<string>("");
  const [busDesc, setBusDesc] = useState<string>("");
  const [busOperator, setBusOperator] = useState<string>("Green Line Paribahan");
  const [busCoachNumber, setBusCoachNumber] = useState<string>("GL-408");
  const [busOrigin, setBusOrigin] = useState<string>("Dhaka");
  const [busDestination, setBusDestination] = useState<string>("Cox's Bazar");
  const [busBoardingPoint, setBusBoardingPoint] = useState<string>("Arambagh AC Counter, Dhaka");
  const [busCoachClass, setBusCoachClass] = useState<CoachClass>("AC Business");
  const [busSeatNumber, setBusSeatNumber] = useState<string>("B-4");
  const [busDepartureAt, setBusDepartureAt] = useState<string>(() => toLocalInput(30 * 60));
  const [busTransferDeadline, setBusTransferDeadline] = useState<string>(() => toLocalInput(28 * 60));
  const [busSalesCutoff, setBusSalesCutoff] = useState<string>(() => toLocalInput(27 * 60));
  const [busHandoverMethod, setBusHandoverMethod] = useState<string>(
    "Arambagh Counter Passenger Name Reassignment & Boarding Pass Handover"
  );
  const [busOriginalBdt, setBusOriginalBdt] = useState<string>("2200");
  const [busSaleBdt, setBusSaleBdt] = useState<string>("1650");
  const [busCanonicalPnr, setBusCanonicalPnr] = useState<string>("");
  const [busEvidencePath, setBusEvidencePath] = useState<string>("");
  const [busEvidenceFile, setBusEvidenceFile] = useState<File | null>(null);
  const [busEvidenceNote, setBusEvidenceNote] = useState<string>("");

  // --- TAB 4: TRAIN TICKET (DRAFT-ONLY · BD RAILWAY NID LOCK) ---
  const [trainTitle, setTrainTitle] = useState<string>("Suborna Express 702 · Dhaka → Chattogram (Draft)");
  const [trainService, setTrainService] = useState<string>("Suborna Express (702)");
  const [trainOrigin, setTrainOrigin] = useState<string>("Kamalapur Railway Station, Dhaka");
  const [trainDest, setTrainDest] = useState<string>("Chattogram Railway Station");
  const [trainCoachClass, setTrainCoachClass] = useState<string>("Snigdha AC Chair · Coach KA Seat 24");
  const [trainDepartureAt, setTrainDepartureAt] = useState<string>(() => toLocalInput(48 * 60));
  const [trainOriginalBdt, setTrainOriginalBdt] = useState<string>("855");
  const [trainSaleBdt, setTrainSaleBdt] = useState<string>("680");
  const [trainDesc, setTrainDesc] = useState<string>(
    "Academic draft-only record demonstrating Bangladesh Railway NID verification policy lock."
  );

  // --- TAB 5: COUPONS & GIFT VOUCHERS (DRAFT-ONLY) ---
  const [voucherKind, setVoucherKind] = useState<"coupon" | "voucher">("coupon");
  const [voucherTitle, setVoucherTitle] = useState<string>("");
  const [voucherIssuer, setVoucherIssuer] = useState<string>("");
  const [voucherBenefitType, setVoucherBenefitType] = useState<string>("fixed_bdt");
  const [voucherMinSpend, setVoucherMinSpend] = useState<string>("1500");
  const [voucherUsageType, setVoucherUsageType] = useState<string>("single_use");
  const [voucherBalanceOrUses, setVoucherBalanceOrUses] = useState<string>("1 use / BDT 500 face value");
  const [voucherOriginalBdt, setVoucherOriginalBdt] = useState<string>("1000");
  const [voucherSaleBdt, setVoucherSaleBdt] = useState<string>("650");
  const [voucherExpiry, setVoucherExpiry] = useState<string>(() => toLocalInput(14 * 24 * 60));
  const [voucherDesc, setVoucherDesc] = useState<string>("");

  const loadMetadata = useCallback(async () => {
    try {
      const [locRes, evRes, myRes] = await Promise.all([
        apiFetch<{ locations: Location[] }>("/api/locations"),
        apiFetch<{ events: EventRecord[] }>("/api/events?upcoming=true"),
        apiFetch<{ listings: Listing[] }>("/api/listings?mine=true"),
      ]);
      setLocations(locRes.locations ?? []);
      if (locRes.locations?.length) {
        setLocationId((prev) => prev || String(locRes.locations[0].id));
      }
      setEvents(evRes.events ?? []);
      setRecentListings((myRes.listings ?? []).slice(0, 6));
    } catch {
      // Non-blocking metadata load
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  // Pre-fill Event fields when an eventId is selected
  useEffect(() => {
    if (!selectedEventId || events.length === 0) return;
    const match = events.find((e) => String(e.id) === selectedEventId);
    if (!match) return;
    setEvEventName(match.event_name);
    setEvVenueName(match.venue_name);
    if (match.organizer_name) setEvIssuerName(match.organizer_name);
    setLocationId(String(match.location_id));
    if (!evTitle) {
      setEvTitle(`${match.event_name} — ${evSeatOrTier}`);
    }
    const startMs = new Date(match.event_start_at).getTime();
    if (!Number.isNaN(startMs) && startMs > Date.now() + 3600_000) {
      const pad = (n: number) => String(n).padStart(2, "0");
      const fmt = (ms: number) => {
        const d = new Date(ms);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };
      setEvStartAt(fmt(startMs));
      setEvTransferDeadline(fmt(Math.max(Date.now() + 3600_000, startMs - 2 * 3600_000)));
      setEvSalesCutoff(fmt(Math.max(Date.now() + 3000_000, startMs - 3 * 3600_000)));
    }
  }, [selectedEventId, events, evTitle, evSeatOrTier]);

  const canPublishFood =
    user?.role === "admin" ||
    (user?.seller_profile?.verification_status === "approved" &&
      user.seller_profile.seller_type === "food_business");

  // Inline Food Validation
  const foodValidation = useMemo(() => {
    const errors: Record<string, string> = {};
    const origMinor = bdtToMinor(foodOriginalBdt);
    const saleMinor = bdtToMinor(foodSaleBdt);
    if (origMinor <= 0) errors.original = "Original price must be greater than ৳0.";
    if (saleMinor <= 0 || saleMinor >= origMinor) {
      errors.sale = "Base sale price must be > ৳0 and strictly below Original BDT (FR-LIST-01).";
    }
    const s = new Date(foodPickupStart).getTime();
    const e = new Date(foodPickupEnd).getTime();
    const c = new Date(foodSalesCutoff).getTime();
    const suit = new Date(foodSuitability).getTime();
    if (!Number.isNaN(s) && !Number.isNaN(e) && s >= e) {
      errors.pickupEnd = "Pickup end must be strictly after pickup start (FR-FOOD-02).";
    }
    if (!Number.isNaN(e) && !Number.isNaN(suit) && e > suit) {
      errors.suitability =
        "Pickup end cannot exceed food suitability limit (pickup_end <= suitability_limit, FR-FOOD-02).";
    }
    if (!Number.isNaN(c) && !Number.isNaN(e) && c > e) {
      errors.cutoff = "Sales cutoff cannot exceed pickup end deadline (FR-LIST-06).";
    }
    const seen = new Set<number>();
    for (const tier of discountTiers) {
      const m = Number(tier.threshold_minutes);
      const pct = Number(tier.discount_percent);
      if (!Number.isInteger(m) || m <= 0) {
        errors.tiers = "Every tier requires a positive integer threshold in minutes.";
        break;
      }
      if (seen.has(m)) {
        errors.tiers = `Duplicate threshold (${m} min). Each time-decay tier must be unique.`;
        break;
      }
      seen.add(m);
      if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
        errors.tiers = "Tier discount must be strictly between 0% and 100% (FR-PRICE-01).";
        break;
      }
    }
    return errors;
  }, [
    foodOriginalBdt,
    foodSaleBdt,
    foodPickupStart,
    foodPickupEnd,
    foodSalesCutoff,
    foodSuitability,
    discountTiers,
  ]);

  // Inline Event Validation
  const eventValidation = useMemo(() => {
    const errors: Record<string, string> = {};
    const orig = bdtToMinor(evOriginalBdt);
    const sale = bdtToMinor(evSaleBdt);
    if (sale <= 0 || sale >= orig) {
      errors.sale = "Sale price must be strictly lower than original BDT (FR-LIST-01).";
    }
    const start = new Date(evStartAt).getTime();
    const td = new Date(evTransferDeadline).getTime();
    const cutoff = new Date(evSalesCutoff).getTime();
    if (!Number.isNaN(td) && !Number.isNaN(start) && td > start) {
      errors.transfer = "Transfer deadline cannot exceed event start time (FR-LIST-10).";
    }
    if (!Number.isNaN(cutoff) && !Number.isNaN(td) && cutoff > td) {
      errors.cutoff = "Sales cutoff cannot exceed transfer deadline (FR-LIST-06).";
    }
    return errors;
  }, [evOriginalBdt, evSaleBdt, evStartAt, evTransferDeadline, evSalesCutoff]);

  // Inline Bus Validation
  const busValidation = useMemo(() => {
    const errors: Record<string, string> = {};
    const orig = bdtToMinor(busOriginalBdt);
    const sale = bdtToMinor(busSaleBdt);
    if (sale <= 0 || sale >= orig) {
      errors.sale = "Sale price must be strictly lower than original BDT (FR-LIST-01).";
    }
    if (busOrigin.trim().toLowerCase() === busDestination.trim().toLowerCase()) {
      errors.route = "Origin city and destination city must be distinct.";
    }
    const dep = new Date(busDepartureAt).getTime();
    const td = new Date(busTransferDeadline).getTime();
    const cutoff = new Date(busSalesCutoff).getTime();
    if (!Number.isNaN(td) && !Number.isNaN(dep) && td > dep) {
      errors.transfer = "Counter transfer cutoff cannot exceed bus departure time (FR-LIST-10).";
    }
    if (!Number.isNaN(cutoff) && !Number.isNaN(td) && cutoff > td) {
      errors.cutoff = "Sales cutoff cannot exceed counter transfer cutoff (FR-LIST-06).";
    }
    return errors;
  }, [
    busOriginalBdt,
    busSaleBdt,
    busOrigin,
    busDestination,
    busDepartureAt,
    busTransferDeadline,
    busSalesCutoff,
  ]);

  const toggleDietaryTag = (tag: string) => {
    setFoodDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addDiscountTier = () => {
    setDiscountTiers((prev) => [
      ...prev,
      { id: `tier-${Date.now()}`, threshold_minutes: "30", discount_percent: "65" },
    ]);
  };

  const updateTier = (id: string, field: "threshold_minutes" | "discount_percent", val: string) => {
    setDiscountTiers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  const removeTier = (id: string) => {
    setDiscountTiers((prev) => prev.filter((t) => t.id !== id));
  };

  const submitFoodListing = async (targetStatus: "published" | "draft") => {
    setError(null);
    setCreatedListing(null);
    if (Object.keys(foodValidation).length > 0) {
      setError(Object.values(foodValidation)[0]);
      return;
    }
    if (!locationId) {
      setError("Please select a Dhaka / Bangladesh location.");
      return;
    }
    setSubmitting(true);
    try {
      const rules = discountTiers.map((t) => ({
        threshold_minutes: Number(t.threshold_minutes),
        discount_percent: Number(t.discount_percent),
      }));
      let res: { listing: Listing };
      if (foodImageFile) {
        const fd = new FormData();
        fd.append("category", "food");
        fd.append("title", foodTitle.trim());
        fd.append("description", foodDesc.trim());
        fd.append("location_id", locationId);
        fd.append("original_price_minor", String(bdtToMinor(foodOriginalBdt)));
        fd.append("sale_price_minor", String(bdtToMinor(foodSaleBdt)));
        fd.append("sales_cutoff_at", new Date(foodSalesCutoff).toISOString());
        fd.append("listing_status", targetStatus);
        fd.append("unit_count", String(Number(foodUnitCount)));
        fd.append("food_category", foodCategory);
        fd.append("portions_per_unit", String(Number(foodPortions)));
        fd.append("pickup_start_at", new Date(foodPickupStart).toISOString());
        fd.append("pickup_end_at", new Date(foodPickupEnd).toISOString());
        fd.append("suitability_limit_at", new Date(foodSuitability).toISOString());
        fd.append("pickup_address", foodPickupAddress.trim());
        fd.append("dietary_tags", JSON.stringify(foodDietaryTags));
        fd.append("discount_rules", JSON.stringify(rules));
        fd.append("image_file", foodImageFile);
        res = await apiFetch<{ listing: Listing }>("/api/listings", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await apiFetch<{ listing: Listing }>("/api/listings", {
          method: "POST",
          json: {
            category: "food",
            title: foodTitle.trim(),
            description: foodDesc.trim() || null,
            location_id: Number(locationId),
            image_url: foodImagePreset,
            original_price_minor: bdtToMinor(foodOriginalBdt),
            sale_price_minor: bdtToMinor(foodSaleBdt),
            sales_cutoff_at: new Date(foodSalesCutoff).toISOString(),
            listing_status: targetStatus,
            unit_count: Number(foodUnitCount),
            food_category: foodCategory,
            portions_per_unit: Number(foodPortions),
            pickup_start_at: new Date(foodPickupStart).toISOString(),
            pickup_end_at: new Date(foodPickupEnd).toISOString(),
            suitability_limit_at: new Date(foodSuitability).toISOString(),
            pickup_address: foodPickupAddress.trim(),
            dietary_tags: foodDietaryTags,
            discount_rules: rules,
          },
        });
      }
      setCreatedListing(res.listing);
      setFoodTitle("");
      setFoodDesc("");
      setFoodImageFile(null);
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save food rescue lot.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitEventTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedListing(null);
    if (Object.keys(eventValidation).length > 0) {
      setError(Object.values(eventValidation)[0]);
      return;
    }
    if (!evEvidenceFile && evEvidencePath.trim().length < 3) {
      setError("Attach a Private Evidence file or enter a sealed storage reference path.");
      return;
    }
    setSubmitting(true);
    try {
      let res: { listing: Listing };
      if (evEvidenceFile) {
        const fd = new FormData();
        fd.append("category", "event_ticket");
        fd.append("title", evTitle.trim());
        fd.append("description", evDesc.trim());
        fd.append("location_id", locationId);
        fd.append("image_url", evImagePreset);
        fd.append("original_price_minor", String(bdtToMinor(evOriginalBdt)));
        fd.append("sale_price_minor", String(bdtToMinor(evSaleBdt)));
        fd.append("sales_cutoff_at", new Date(evSalesCutoff).toISOString());
        if (selectedEventId) fd.append("event_id", selectedEventId);
        fd.append("issuer_name", evIssuerName.trim());
        fd.append("event_name", evEventName.trim());
        fd.append("venue_name", evVenueName.trim());
        fd.append("event_start_at", new Date(evStartAt).toISOString());
        fd.append("seat_or_tier", evSeatOrTier.trim());
        fd.append("transfer_deadline_at", new Date(evTransferDeadline).toISOString());
        fd.append("permitted_handover_method", evHandoverMethod.trim());
        fd.append("canonical_reference", evCanonicalRef.trim());
        fd.append("evidence_type", "event_ticket_proof");
        fd.append("evidence_storage_path", evEvidencePath.trim() || `entitlements/${evEvidenceFile.name}`);
        if (evEvidenceNote.trim()) fd.append("evidence_summary_note", evEvidenceNote.trim());
        fd.append("evidence_file", evEvidenceFile);
        res = await apiFetch<{ listing: Listing }>("/api/listings", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await apiFetch<{ listing: Listing }>("/api/listings", {
          method: "POST",
          json: {
            category: "event_ticket",
            title: evTitle.trim(),
            description: evDesc.trim() || null,
            location_id: Number(locationId),
            image_url: evImagePreset,
            original_price_minor: bdtToMinor(evOriginalBdt),
            sale_price_minor: bdtToMinor(evSaleBdt),
            sales_cutoff_at: new Date(evSalesCutoff).toISOString(),
            event_id: selectedEventId ? Number(selectedEventId) : null,
            issuer_name: evIssuerName.trim(),
            event_name: evEventName.trim(),
            venue_name: evVenueName.trim(),
            event_start_at: new Date(evStartAt).toISOString(),
            seat_or_tier: evSeatOrTier.trim(),
            transfer_deadline_at: new Date(evTransferDeadline).toISOString(),
            permitted_handover_method: evHandoverMethod.trim(),
            canonical_reference: evCanonicalRef.trim(),
            evidence_type: "event_ticket_proof",
            evidence_storage_path: evEvidencePath.trim(),
            evidence_summary_note: evEvidenceNote.trim() || null,
          },
        });
      }
      setCreatedListing(res.listing);
      setEvCanonicalRef("");
      setEvEvidenceFile(null);
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit Event Ticket for review.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitBusTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedListing(null);
    if (Object.keys(busValidation).length > 0) {
      setError(Object.values(busValidation)[0]);
      return;
    }
    if (!busEvidenceFile && busEvidencePath.trim().length < 3) {
      setError("Attach a Private PNR Evidence file or enter a sealed storage reference path.");
      return;
    }
    setSubmitting(true);
    try {
      const computedTitle =
        busTitle.trim() ||
        `${busOperator} ${busOrigin} → ${busDestination} · Seat ${busSeatNumber}`;
      let res: { listing: Listing };
      if (busEvidenceFile) {
        const fd = new FormData();
        fd.append("category", "bus_ticket");
        fd.append("title", computedTitle);
        fd.append("description", busDesc.trim());
        fd.append("location_id", locationId);
        fd.append("original_price_minor", String(bdtToMinor(busOriginalBdt)));
        fd.append("sale_price_minor", String(bdtToMinor(busSaleBdt)));
        fd.append("sales_cutoff_at", new Date(busSalesCutoff).toISOString());
        fd.append("operator_name", busOperator.trim());
        fd.append("coach_number", busCoachNumber.trim());
        fd.append("origin_city", busOrigin.trim());
        fd.append("destination_city", busDestination.trim());
        fd.append("boarding_point", busBoardingPoint.trim());
        fd.append("departure_at", new Date(busDepartureAt).toISOString());
        fd.append("coach_class", busCoachClass);
        fd.append("seat_number", busSeatNumber.trim());
        fd.append("transfer_deadline_at", new Date(busTransferDeadline).toISOString());
        fd.append("permitted_handover_method", busHandoverMethod.trim());
        fd.append("canonical_reference", busCanonicalPnr.trim());
        fd.append("evidence_type", "bus_pnr_booking_proof");
        fd.append("evidence_storage_path", busEvidencePath.trim() || `entitlements/${busEvidenceFile.name}`);
        if (busEvidenceNote.trim()) fd.append("evidence_summary_note", busEvidenceNote.trim());
        fd.append("evidence_file", busEvidenceFile);
        res = await apiFetch<{ listing: Listing }>("/api/listings", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await apiFetch<{ listing: Listing }>("/api/listings", {
          method: "POST",
          json: {
            category: "bus_ticket",
            title: computedTitle,
            description: busDesc.trim() || null,
            location_id: Number(locationId),
            original_price_minor: bdtToMinor(busOriginalBdt),
            sale_price_minor: bdtToMinor(busSaleBdt),
            sales_cutoff_at: new Date(busSalesCutoff).toISOString(),
            operator_name: busOperator.trim(),
            coach_number: busCoachNumber.trim(),
            origin_city: busOrigin.trim(),
            destination_city: busDestination.trim(),
            boarding_point: busBoardingPoint.trim(),
            departure_at: new Date(busDepartureAt).toISOString(),
            coach_class: busCoachClass,
            seat_number: busSeatNumber.trim(),
            transfer_deadline_at: new Date(busTransferDeadline).toISOString(),
            permitted_handover_method: busHandoverMethod.trim(),
            canonical_reference: busCanonicalPnr.trim(),
            evidence_type: "bus_pnr_booking_proof",
            evidence_storage_path: busEvidencePath.trim(),
            evidence_summary_note: busEvidenceNote.trim() || null,
          },
        });
      }
      setCreatedListing(res.listing);
      setBusCanonicalPnr("");
      setBusEvidenceFile(null);
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit Bus Ticket for review.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitTrainDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedListing(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ listing: Listing }>("/api/listings", {
        method: "POST",
        json: {
          category: "train_ticket",
          title: trainTitle.trim(),
          description: trainDesc.trim() || null,
          location_id: Number(locationId),
          original_price_minor: bdtToMinor(trainOriginalBdt),
          sale_price_minor: bdtToMinor(trainSaleBdt),
          sales_cutoff_at: new Date(trainDepartureAt).toISOString(),
          listing_status: "draft",
          payload_json: {
            train_service: trainService.trim(),
            origin_station: trainOrigin.trim(),
            destination_station: trainDest.trim(),
            coach_and_seat: trainCoachClass.trim(),
            departure_at: new Date(trainDepartureAt).toISOString(),
            passenger_nid_restriction: "Bangladesh Railway Mandatory NID / Birth Registration Match",
          },
          compliance_note:
            "Blocked from live publication per Bangladesh Railway mandatory NID passenger verification (FR-LIST-03 / FR-TRANS-03).",
        },
      });
      setCreatedListing(res.listing);
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save Train Draft record.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitCouponVoucherDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedListing(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ listing: Listing }>("/api/listings", {
        method: "POST",
        json: {
          category: voucherKind,
          title: voucherTitle.trim(),
          description: voucherDesc.trim() || null,
          location_id: Number(locationId),
          original_price_minor: bdtToMinor(voucherOriginalBdt),
          sale_price_minor: bdtToMinor(voucherSaleBdt),
          sales_cutoff_at: new Date(voucherExpiry).toISOString(),
          listing_status: "draft",
          payload_json: {
            issuer_merchant: voucherIssuer.trim(),
            benefit_type: voucherBenefitType,
            minimum_spend_bdt: Number(voucherMinSpend || 0),
            usage_terms: voucherUsageType,
            evidenced_balance_or_uses: voucherBalanceOrUses.trim(),
            validity_end_at: new Date(voucherExpiry).toISOString(),
          },
          compliance_note:
            "Saved as Draft-Only merchant entitlement record (Could scope — FR-COUPON-01 / FR-VOUCHER-01; live publication disabled by FR-LIST-03).",
        },
      });
      setCreatedListing(res.listing);
      setVoucherTitle("");
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save Draft-Only entitlement.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SellerShell
      title="Multi-Category Listing Studio"
      subtitle="Publish live multi-unit Dhaka food rescue lots, submit Event & Intercity Bus tickets for Admin Eligibility Review, or save compliant Draft-Only records."
    >
      {/* Category Tab Bar matching Stitch 07 & Figma 06 */}
      <div className="rounded-2xl border border-[#E5E0D6] bg-white p-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">
              LIVE VERIFIED CATEGORIES
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("food")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "food"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#0B7A57]/35 bg-[#E9F7F1] text-[#0B7A57] hover:bg-[#D5F0E4]"
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Food Lot (Live Publish)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("event_ticket")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "event_ticket"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#C97A10]/40 bg-[#FEF6E6] text-[#8A5106] hover:bg-[#FDEBC8]"
              }`}
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Event Ticket (Admin Review)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("bus_ticket")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "bus_ticket"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#C97A10]/40 bg-[#FEF6E6] text-[#8A5106] hover:bg-[#FDEBC8]"
              }`}
            >
              <Bus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Intercity Bus (Admin Review)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E0D6] pt-3 xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0">
            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">
              DRAFT-ONLY
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("train_ticket")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "train_ticket"
                  ? "border-[#E6484D] bg-[#E6484D] text-white"
                  : "border-[#E6484D]/45 bg-[#FDECEC] text-[#B9282E] hover:bg-[#FBD8D8]"
              }`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Train Ticket (NID Lock)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("coupon_voucher")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "coupon_voucher"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-[#F2EFE9] text-[#4B5563] hover:bg-[#E5E0D6]"
              }`}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coupons &amp; Vouchers (Draft)</span>
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorBanner title="Submission Validation Issue" message={error} className="mt-5" />}
      {createdListing && (
        <SuccessToast
          title={
            createdListing.listing_status === "published"
              ? `Published Live — ${createdListing.title}`
              : createdListing.listing_status === "pending_review"
                ? `Submitted to Admin Eligibility Desk — ${createdListing.title}`
                : `Saved Draft-Only Record — ${createdListing.title}`
          }
          message={
            createdListing.listing_status === "published"
              ? `Multi-unit stock (${createdListing.total_units} units) is now live on the Dhaka marketplace.`
              : createdListing.listing_status === "pending_review"
                ? "Private evidence is sealed in the private-evidence bucket awaiting Admin Eligibility Review."
                : "Record stored privately in Draft state. Publication remains blocked per SRS FR-LIST-03."
          }
          code={`LISTING #${createdListing.id} · STATUS: ${createdListing.listing_status.toUpperCase()}`}
          onDismiss={() => setCreatedListing(null)}
          className="mt-5"
        />
      )}

      {/* Main 2-Column Workspace */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {/* ================= TAB 1: SURPLUS FOOD RESCUE ================= */}
          {activeTab === "food" && (
            <div className="rounded-2xl border border-[#E5E0D6] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E0D6] pb-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0B7A57]">
                    PUBLISH SURPLUS FOOD LOT · FR-FOOD-01..03 / FR-PRICE-01..03
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
                    New Multi-Unit Food Rescue Lot
                  </h2>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    All timestamps in Asia/Dhaka (+06:00). Independent sale_units lock atomically
                    per buyer hold.
                  </p>
                </div>
                <span className="rounded-full border border-[#0B7A57]/30 bg-[#E9F7F1] px-3 py-1 font-mono text-xs font-semibold text-[#0B7A57]">
                  Live Food
                </span>
              </div>

              {!canPublishFood && (
                <div className="mt-4 rounded-xl border border-[#C97A10]/45 bg-[#FEF6E6] p-4 text-sm text-[#713F12]">
                  <p className="font-semibold text-[#8A5106]">
                    Commercial Food Business KYC Required (FR-FOOD-01)
                  </p>
                  <p className="mt-1 text-xs">
                    Only verified <code className="font-mono">food_business</code> accounts may
                    publish surplus food lots. You can submit Event or Intercity Bus tickets on
                    the adjacent tabs or apply for Food Business KYC.
                  </p>
                  <Link
                    href="/seller-apply"
                    className="mt-2.5 inline-flex items-center rounded-lg bg-[#162040] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2954]"
                  >
                    Apply for Food Business KYC
                  </Link>
                </div>
              )}

              <div className="mt-5 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="food-title"
                      className="block text-sm font-semibold text-[#162040]"
                    >
                      Listing Title *
                    </label>
                    <input
                      id="food-title"
                      type="text"
                      required
                      value={foodTitle}
                      onChange={(e) => setFoodTitle(e.target.value)}
                      placeholder="e.g., Evening Artisan Pastry & Savory Box"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="food-cat"
                      className="block text-sm font-semibold text-[#162040]"
                    >
                      Food Sub-Category *
                    </label>
                    <select
                      id="food-cat"
                      value={foodCategory}
                      onChange={(e) => setFoodCategory(e.target.value as FoodCategory)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    >
                      <option value="meal">Hot Meal / Biryani</option>
                      <option value="bakery">Bakery &amp; Pastry</option>
                      <option value="beverage">Beverage / Juice</option>
                      <option value="snack">Savory Snack</option>
                      <option value="other">Other Surplus</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="food-desc"
                    className="block text-sm font-semibold text-[#162040]"
                  >
                    Lot Contents &amp; Freshness Note
                  </label>
                  <textarea
                    id="food-desc"
                    rows={2}
                    value={foodDesc}
                    onChange={(e) => setFoodDesc(e.target.value)}
                    placeholder="e.g., Freshly baked today at 4:00 PM. Includes 2 butter croissants, 1 beef puff, and 1 brioche bun per sealed box."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="food-loc"
                      className="block text-sm font-semibold text-[#162040]"
                    >
                      Dhaka / City Area *
                    </label>
                    <select
                      id="food-loc"
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.area}, {loc.city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="food-addr"
                      className="block text-sm font-semibold text-[#162040]"
                    >
                      Pickup Counter Address *
                    </label>
                    <input
                      id="food-addr"
                      type="text"
                      required
                      value={foodPickupAddress}
                      onChange={(e) => setFoodPickupAddress(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Pricing & Multi-Unit Stock */}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="food-orig"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Original Price (BDT) *
                    </label>
                    <input
                      id="food-orig"
                      type="number"
                      min={10}
                      step="1"
                      value={foodOriginalBdt}
                      onChange={(e) => setFoodOriginalBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                    <InlineFieldError message={foodValidation.original} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-sale"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Base Sale (BDT) *
                    </label>
                    <input
                      id="food-sale"
                      type="number"
                      min={1}
                      step="1"
                      value={foodSaleBdt}
                      onChange={(e) => setFoodSaleBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm font-semibold text-[#0B7A57] tabular-nums focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                    <InlineFieldError message={foodValidation.sale} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-units"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Independent Units (1–20) *
                    </label>
                    <input
                      id="food-units"
                      type="number"
                      min={1}
                      max={20}
                      value={foodUnitCount}
                      onChange={(e) => setFoodUnitCount(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="food-portions"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Portions / Unit *
                    </label>
                    <input
                      id="food-portions"
                      type="number"
                      min={1}
                      max={50}
                      value={foodPortions}
                      onChange={(e) => setFoodPortions(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Pickup & Suitability Windows (FR-FOOD-02) */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="food-start"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Pickup Start (+06:00) *
                    </label>
                    <input
                      id="food-start"
                      type="datetime-local"
                      value={foodPickupStart}
                      onChange={(e) => setFoodPickupStart(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="food-end"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Pickup End / Fulfilment Deadline (+06:00) *
                    </label>
                    <input
                      id="food-end"
                      type="datetime-local"
                      value={foodPickupEnd}
                      onChange={(e) => setFoodPickupEnd(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                    <InlineFieldError message={foodValidation.pickupEnd} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-cutoff"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Sales Cutoff (&lt;= Pickup End, FR-LIST-06) *
                    </label>
                    <input
                      id="food-cutoff"
                      type="datetime-local"
                      value={foodSalesCutoff}
                      onChange={(e) => setFoodSalesCutoff(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                    <InlineFieldError message={foodValidation.cutoff} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-suitability"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Food Suitability Limit (&gt;= Pickup End, FR-FOOD-02) *
                    </label>
                    <input
                      id="food-suitability"
                      type="datetime-local"
                      value={foodSuitability}
                      onChange={(e) => setFoodSuitability(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                    <InlineFieldError message={foodValidation.suitability} />
                  </div>
                </div>

                {/* Dynamic Time-Decay Discount Tiers Builder (FR-PRICE-01..03) */}
                <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#162040]" aria-hidden="true" />
                      <h3 className="text-sm font-bold text-[#162040]">
                        Dynamic Time-Decay Discount Tiers (FR-PRICE-01)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={addDiscountTier}
                      disabled={discountTiers.length >= 6}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E0D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Tier</span>
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#667085]">
                    Server automatically steps down the unit price as remaining minutes before
                    sales cutoff drop below each threshold; price freezes upon buyer hold
                    (FR-PRICE-03).
                  </p>

                  <div className="mt-3 space-y-2.5">
                    {discountTiers.map((tier, idx) => {
                      const origMinor = bdtToMinor(foodOriginalBdt);
                      const pct = Number(tier.discount_percent || 0);
                      const previewMinor = Math.max(
                        100,
                        Math.round(origMinor * (1 - pct / 100))
                      );
                      const dotColor =
                        idx === 0
                          ? "bg-[#0B7A57]"
                          : idx === 1
                            ? "bg-[#C97A10]"
                            : "bg-[#E6484D]";
                      return (
                        <div
                          key={tier.id}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2"
                        >
                          <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
                          <span className="text-xs font-medium text-[#4B5563]">At &lt;=</span>
                          <input
                            type="number"
                            min={1}
                            max={10080}
                            aria-label={`Tier ${idx + 1} threshold minutes`}
                            value={tier.threshold_minutes}
                            onChange={(e) =>
                              updateTier(tier.id, "threshold_minutes", e.target.value)
                            }
                            className="w-20 rounded border border-[#E5E0D6] bg-[#FAF8F5] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          <span className="text-xs text-[#4B5563]">min left →</span>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            step="0.5"
                            aria-label={`Tier ${idx + 1} discount percent`}
                            value={tier.discount_percent}
                            onChange={(e) =>
                              updateTier(tier.id, "discount_percent", e.target.value)
                            }
                            className="w-18 rounded border border-[#E5E0D6] bg-[#FAF8F5] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          <span className="text-xs text-[#4B5563]">% off</span>
                          <span className="ml-auto font-mono text-xs font-bold text-[#0B7A57] tabular-nums">
                            {formatBDT(previewMinor)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeTier(tier.id)}
                            aria-label="Remove discount tier"
                            className="rounded p-1 text-[#667085] hover:bg-[#FDECEC] hover:text-[#B9282E] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <InlineFieldError message={foodValidation.tiers} />
                </div>

                {/* Dietary Tags */}
                <div>
                  <span className="block text-xs font-semibold text-[#162040]">
                    Dietary &amp; Freshness Tags
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DIETARY_PRESETS.map((tag) => {
                      const active = foodDietaryTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleDietaryTag(tag)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? "border-[#162040] bg-[#162040] text-white"
                              : "border-[#E5E0D6] bg-[#FAF8F5] text-[#4B5563] hover:bg-[#F2EFE9]"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Photo Picker (Preset local OR upload to public-media) */}
                <div>
                  <span className="block text-sm font-semibold text-[#162040]">
                    Lot Photography (Preset Gallery or Upload to public-media)
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-7">
                    {PRESET_FOOD_IMAGES.map((img) => {
                      const selected = !foodImageFile && foodImagePreset === img.path;
                      return (
                        <button
                          key={img.path}
                          type="button"
                          onClick={() => {
                            setFoodImageFile(null);
                            setFoodImagePreset(img.path);
                          }}
                          className={`group overflow-hidden rounded-lg border text-left transition-all cursor-pointer ${
                            selected
                              ? "border-[#162040] ring-2 ring-[#162040]/25"
                              : "border-[#E5E0D6] hover:border-[#162040]/50"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.path}
                            alt={img.label}
                            className="h-14 w-full object-cover"
                          />
                          <p className="truncate bg-white px-1.5 py-1 text-[10px] font-medium text-[#162040]">
                            {img.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#E5E0D6] bg-[#FAF8F5] px-4 py-3">
                    <div className="flex items-center gap-2.5 text-xs text-[#4B5563]">
                      <ImageIcon className="h-4 w-4 text-[#162040]" aria-hidden="true" />
                      <span>
                        {foodImageFile
                          ? `Selected upload: ${foodImageFile.name}`
                          : `Using preset: ${foodImagePreset}`}
                      </span>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload Custom Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        onChange={(e) => setFoodImageFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {/* Submit CTAs */}
                <div className="flex flex-wrap items-center gap-3 border-t border-[#E5E0D6] pt-5">
                  <button
                    type="button"
                    disabled={submitting || !canPublishFood || !foodTitle.trim()}
                    onClick={() => void submitFoodListing("published")}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Publishing..." : "Publish Food Lot Live"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !canPublishFood || !foodTitle.trim()}
                    onClick={() => void submitFoodListing("draft")}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9] disabled:opacity-50 cursor-pointer"
                  >
                    <FileEdit className="h-4 w-4" aria-hidden="true" />
                    <span>Save as Draft</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: EVENT TICKET ================= */}
          {activeTab === "event_ticket" && (
            <form
              onSubmit={submitEventTicket}
              className="rounded-2xl border border-[#E5E0D6] bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E0D6] pb-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C97A10]">
                    EVENT TICKET ENTITLEMENT · FR-EVENT-01..03 / FR-LIST-09..10
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
                    Submit Event Ticket for Admin Eligibility Review
                  </h2>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    Creates 1 discrete sale_unit in Pending Review. Canonical ticket serial is
                    SHA-256 hashed server-side to block duplicates (FR-EVENT-03).
                  </p>
                </div>
                <StatusBadge status="pending_review" label="Requires Admin Review" />
              </div>

              <div className="mt-5 space-y-4">
                {/* Linked Event Selector */}
                <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="ev-select"
                      className="text-xs font-bold uppercase tracking-wider text-[#162040]"
                    >
                      Link to Registered Dhaka Event (Optional)
                    </label>
                    <Link
                      href="/seller/events/new"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B7A57] hover:underline"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Organizers: Create New Event</span>
                    </Link>
                  </div>
                  <select
                    id="ev-select"
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-sm text-[#162040]"
                  >
                    <option value="">— Custom / External Event Ticket —</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.event_name} · {ev.venue_name} ({formatDhakaTime(ev.event_start_at)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ev-title" className="block text-sm font-semibold text-[#162040]">
                      Listing Title *
                    </label>
                    <input
                      id="ev-title"
                      type="text"
                      required
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                      placeholder="e.g., Artcell ICCB Live — Zone A Pass"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-issuer" className="block text-sm font-semibold text-[#162040]">
                      Event Issuer / Organizer *
                    </label>
                    <input
                      id="ev-issuer"
                      type="text"
                      required
                      value={evIssuerName}
                      onChange={(e) => setEvIssuerName(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ev-name" className="block text-xs font-semibold text-[#162040]">
                      Event Name *
                    </label>
                    <input
                      id="ev-name"
                      type="text"
                      required
                      value={evEventName}
                      onChange={(e) => setEvEventName(e.target.value)}
                      placeholder="e.g., Dhaka Rock Fest 2026"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-venue" className="block text-xs font-semibold text-[#162040]">
                      Venue *
                    </label>
                    <input
                      id="ev-venue"
                      type="text"
                      required
                      value={evVenueName}
                      onChange={(e) => setEvVenueName(e.target.value)}
                      placeholder="e.g., ICCB Hall 4, Kuril"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-seat" className="block text-xs font-semibold text-[#162040]">
                      Section / Row / Seat *
                    </label>
                    <input
                      id="ev-seat"
                      type="text"
                      required
                      value={evSeatOrTier}
                      onChange={(e) => setEvSeatOrTier(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ev-loc" className="block text-xs font-semibold text-[#162040]">
                      Location *
                    </label>
                    <select
                      id="ev-loc"
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.area}, {loc.city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ev-orig" className="block text-xs font-semibold text-[#162040]">
                      Face Value (BDT) *
                    </label>
                    <input
                      id="ev-orig"
                      type="number"
                      min={50}
                      required
                      value={evOriginalBdt}
                      onChange={(e) => setEvOriginalBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-sale" className="block text-xs font-semibold text-[#162040]">
                      Sale Price (BDT) *
                    </label>
                    <input
                      id="ev-sale"
                      type="number"
                      min={1}
                      required
                      value={evSaleBdt}
                      onChange={(e) => setEvSaleBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm font-semibold text-[#0B7A57] tabular-nums"
                    />
                    <InlineFieldError message={eventValidation.sale} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ev-start" className="block text-xs font-semibold text-[#162040]">
                      Event Start (+06:00) *
                    </label>
                    <input
                      id="ev-start"
                      type="datetime-local"
                      required
                      value={evStartAt}
                      onChange={(e) => setEvStartAt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-td" className="block text-xs font-semibold text-[#162040]">
                      Transfer Deadline *
                    </label>
                    <input
                      id="ev-td"
                      type="datetime-local"
                      required
                      value={evTransferDeadline}
                      onChange={(e) => setEvTransferDeadline(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                    <InlineFieldError message={eventValidation.transfer} />
                  </div>
                  <div>
                    <label htmlFor="ev-cutoff" className="block text-xs font-semibold text-[#162040]">
                      Sales Cutoff *
                    </label>
                    <input
                      id="ev-cutoff"
                      type="datetime-local"
                      required
                      value={evSalesCutoff}
                      onChange={(e) => setEvSalesCutoff(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                    <InlineFieldError message={eventValidation.cutoff} />
                  </div>
                </div>

                <div>
                  <label htmlFor="ev-method" className="block text-xs font-semibold text-[#162040]">
                    Issuer-Permitted Handover Method *
                  </label>
                  <input
                    id="ev-method"
                    type="text"
                    required
                    value={evHandoverMethod}
                    onChange={(e) => setEvHandoverMethod(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2 text-sm"
                  />
                </div>

                {/* Private Evidence Vault Submission Box */}
                <div className="rounded-xl border border-[#162040]/25 bg-[#162040] p-4 text-white">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sealed Private Evidence Vault · NFR-PRIV-01 (Never Public)</span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="ev-ref" className="block text-xs font-semibold text-white/90">
                        Canonical Ticket Serial / Reference *
                      </label>
                      <input
                        id="ev-ref"
                        type="text"
                        required
                        value={evCanonicalRef}
                        onChange={(e) => setEvCanonicalRef(e.target.value)}
                        placeholder="e.g., ARTCELL-ICCB-2026-A0412"
                        className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/50 focus:border-white focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-white/70">
                        Normalized &amp; SHA-256 hashed for duplicate resale blocking (FR-EVENT-03).
                      </p>
                    </div>
                    <div>
                      <label htmlFor="ev-evpath" className="block text-xs font-semibold text-white/90">
                        Private Receipt / PDF Proof Path *
                      </label>
                      <input
                        id="ev-evpath"
                        type="text"
                        value={evEvidencePath}
                        onChange={(e) => setEvEvidencePath(e.target.value)}
                        placeholder="e.g., entitlements/event-receipt-0412.pdf"
                        className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/50 focus:border-white focus:outline-none"
                      />
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25">
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {evEvidenceFile
                            ? `File: ${evEvidenceFile.name}`
                            : "Upload Proof (PDF/JPG/PNG ≤ 10MB)"}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            setEvEvidenceFile(f);
                            if (f && !evEvidencePath) setEvEvidencePath(`entitlements/${f.name}`);
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label htmlFor="ev-evnote" className="block text-xs font-semibold text-white/90">
                      Reviewer Note (Transfer Policy Evidence)
                    </label>
                    <input
                      id="ev-evnote"
                      type="text"
                      value={evEvidenceNote}
                      onChange={(e) => setEvEvidenceNote(e.target.value)}
                      placeholder="e.g., Organizer portal allows name reassignment up to 2h prior to gates opening."
                      className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/50 focus:border-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Preset Event Cover */}
                <div>
                  <span className="block text-xs font-semibold text-[#162040]">
                    Event Cover Artwork
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {PRESET_EVENT_IMAGES.map((img) => (
                      <button
                        key={img.path}
                        type="button"
                        onClick={() => setEvImagePreset(img.path)}
                        className={`overflow-hidden rounded-lg border text-left cursor-pointer ${
                          evImagePreset === img.path
                            ? "border-[#162040] ring-2 ring-[#162040]/25"
                            : "border-[#E5E0D6]"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.path} alt={img.label} className="h-12 w-full object-cover" />
                        <p className="truncate bg-white px-1 py-0.5 text-[10px] font-medium text-[#162040]">
                          {img.label}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="ev-desc" className="block text-xs font-semibold text-[#162040]">
                    Public Listing Description (Do NOT include ticket codes here)
                  </label>
                  <textarea
                    id="ev-desc"
                    rows={2}
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                    placeholder="Share seat sightline or handover counter instructions without revealing private ticket codes."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end border-t border-[#E5E0D6] pt-4">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting ? "Submitting for Review..." : "Submit Event Ticket for Admin Review"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ================= TAB 3: INTERCITY BUS TICKET ================= */}
          {activeTab === "bus_ticket" && (
            <form
              onSubmit={submitBusTicket}
              className="rounded-2xl border border-[#E5E0D6] bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E0D6] pb-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C97A10]">
                    INTERCITY BUS ENTITLEMENT · FR-BUS-01..03 / FR-TRANS-01 / FR-LIST-10
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
                    Submit Intercity Bus Ticket for Admin Review
                  </h2>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    Verified Bangladesh intercity coach transfers via operator counter reassignment.
                    PNR is hashed privately for canonical duplicate protection (FR-BUS-02).
                  </p>
                </div>
                <StatusBadge status="pending_review" label="Requires Admin Review" />
              </div>

              {/* Route Quick-Fill Strip */}
              <div className="mt-4">
                <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  Quick-Fill Bangladesh Corridors
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {BUS_ROUTE_PRESETS.map((r) => (
                    <button
                      key={`${r.origin}-${r.destination}`}
                      type="button"
                      onClick={() => {
                        setBusOrigin(r.origin);
                        setBusDestination(r.destination);
                        setBusBoardingPoint(r.counter);
                      }}
                      className="rounded-full border border-[#C97A10]/35 bg-[#FEF6E6] px-3 py-1 font-mono text-xs font-semibold text-[#8A5106] hover:bg-[#FDEBC8] cursor-pointer"
                    >
                      {r.origin} → {r.destination}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bus-op" className="block text-sm font-semibold text-[#162040]">
                      Bus Operator *
                    </label>
                    <select
                      id="bus-op"
                      value={busOperator}
                      onChange={(e) => setBusOperator(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    >
                      {BUS_OPERATORS.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bus-title" className="block text-sm font-semibold text-[#162040]">
                      Listing Headline (Optional — auto-built if blank)
                    </label>
                    <input
                      id="bus-title"
                      type="text"
                      value={busTitle}
                      onChange={(e) => setBusTitle(e.target.value)}
                      placeholder={`${busOperator} ${busOrigin} → ${busDestination} · Seat ${busSeatNumber}`}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bus-orig-city" className="block text-xs font-semibold text-[#162040]">
                      Origin City *
                    </label>
                    <input
                      id="bus-orig-city"
                      type="text"
                      required
                      value={busOrigin}
                      onChange={(e) => setBusOrigin(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="bus-dest-city" className="block text-xs font-semibold text-[#162040]">
                      Destination City *
                    </label>
                    <input
                      id="bus-dest-city"
                      type="text"
                      required
                      value={busDestination}
                      onChange={(e) => setBusDestination(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                    <InlineFieldError message={busValidation.route} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="bus-coach" className="block text-xs font-semibold text-[#162040]">
                      Coach Code *
                    </label>
                    <input
                      id="bus-coach"
                      type="text"
                      required
                      value={busCoachNumber}
                      onChange={(e) => setBusCoachNumber(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="bus-class" className="block text-xs font-semibold text-[#162040]">
                      Coach Class *
                    </label>
                    <select
                      id="bus-class"
                      value={busCoachClass}
                      onChange={(e) => setBusCoachClass(e.target.value as CoachClass)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 text-xs"
                    >
                      <option value="AC Business">AC Business</option>
                      <option value="AC Sleeper">AC Sleeper</option>
                      <option value="AC Economy">AC Economy</option>
                      <option value="Non-AC Chair">Non-AC Chair</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bus-seat" className="block text-xs font-semibold text-[#162040]">
                      Seat Number *
                    </label>
                    <input
                      id="bus-seat"
                      type="text"
                      required
                      value={busSeatNumber}
                      onChange={(e) => setBusSeatNumber(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="bus-loc" className="block text-xs font-semibold text-[#162040]">
                      Listing Area *
                    </label>
                    <select
                      id="bus-loc"
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 text-xs"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.area}, {loc.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="bus-counter" className="block text-xs font-semibold text-[#162040]">
                      Boarding Counter *
                    </label>
                    <input
                      id="bus-counter"
                      type="text"
                      required
                      value={busBoardingPoint}
                      onChange={(e) => setBusBoardingPoint(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="bus-orig-p" className="block text-xs font-semibold text-[#162040]">
                      Original Fare (BDT) *
                    </label>
                    <input
                      id="bus-orig-p"
                      type="number"
                      min={100}
                      required
                      value={busOriginalBdt}
                      onChange={(e) => setBusOriginalBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="bus-sale-p" className="block text-xs font-semibold text-[#162040]">
                      Sale Price (BDT) *
                    </label>
                    <input
                      id="bus-sale-p"
                      type="number"
                      min={1}
                      required
                      value={busSaleBdt}
                      onChange={(e) => setBusSaleBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm font-semibold text-[#0B7A57] tabular-nums"
                    />
                    <InlineFieldError message={busValidation.sale} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="bus-dep" className="block text-xs font-semibold text-[#162040]">
                      Departure Time (+06:00) *
                    </label>
                    <input
                      id="bus-dep"
                      type="datetime-local"
                      required
                      value={busDepartureAt}
                      onChange={(e) => setBusDepartureAt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="bus-td" className="block text-xs font-semibold text-[#162040]">
                      Counter Transfer Cutoff *
                    </label>
                    <input
                      id="bus-td"
                      type="datetime-local"
                      required
                      value={busTransferDeadline}
                      onChange={(e) => setBusTransferDeadline(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                    <InlineFieldError message={busValidation.transfer} />
                  </div>
                  <div>
                    <label htmlFor="bus-cutoff" className="block text-xs font-semibold text-[#162040]">
                      Sales Cutoff *
                    </label>
                    <input
                      id="bus-cutoff"
                      type="datetime-local"
                      required
                      value={busSalesCutoff}
                      onChange={(e) => setBusSalesCutoff(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                    <InlineFieldError message={busValidation.cutoff} />
                  </div>
                </div>

                <div>
                  <label htmlFor="bus-method" className="block text-xs font-semibold text-[#162040]">
                    Counter Handover / Reassignment Method *
                  </label>
                  <input
                    id="bus-method"
                    type="text"
                    required
                    value={busHandoverMethod}
                    onChange={(e) => setBusHandoverMethod(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2 text-sm"
                  />
                </div>

                {/* Private PNR Vault */}
                <div className="rounded-xl border border-[#162040]/25 bg-[#162040] p-4 text-white">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Private PNR Evidence Vault · FR-BUS-02 / NFR-PRIV-01</span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="bus-pnr" className="block text-xs font-semibold text-white/90">
                        Canonical Operator PNR Reference *
                      </label>
                      <input
                        id="bus-pnr"
                        type="text"
                        required
                        value={busCanonicalPnr}
                        onChange={(e) => setBusCanonicalPnr(e.target.value)}
                        placeholder="e.g., GLP-88412-CXB"
                        className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/50 focus:border-white focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-white/70">
                        Duplicate PNR across active/held/sold seats is automatically blocked.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="bus-evpath" className="block text-xs font-semibold text-white/90">
                        Private Booking Slip / E-Ticket Path *
                      </label>
                      <input
                        id="bus-evpath"
                        type="text"
                        value={busEvidencePath}
                        onChange={(e) => setBusEvidencePath(e.target.value)}
                        placeholder="e.g., entitlements/greenline-pnr-88412.pdf"
                        className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/50 focus:border-white focus:outline-none"
                      />
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25">
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {busEvidenceFile
                            ? `File: ${busEvidenceFile.name}`
                            : "Upload PNR Proof (PDF/JPG/PNG)"}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            setBusEvidenceFile(f);
                            if (f && !busEvidencePath) setBusEvidencePath(`entitlements/${f.name}`);
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label htmlFor="bus-evnote" className="block text-xs font-semibold text-white/90">
                      Operator Policy Confirmation Note
                    </label>
                    <input
                      id="bus-evnote"
                      type="text"
                      value={busEvidenceNote}
                      onChange={(e) => setBusEvidenceNote(e.target.value)}
                      placeholder="e.g., Counter confirms passenger name reassignment permitted up to 90 min before departure."
                      className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/50 focus:border-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bus-desc" className="block text-xs font-semibold text-[#162040]">
                    Public Trip Notes (Keep PNR Private)
                  </label>
                  <textarea
                    id="bus-desc"
                    rows={2}
                    value={busDesc}
                    onChange={(e) => setBusDesc(e.target.value)}
                    placeholder="e.g., Scania double-decker AC Business window seat. Handover verified at Arambagh counter."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end border-t border-[#E5E0D6] pt-4">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <Bus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting ? "Submitting Bus Ticket..." : "Submit Bus Ticket for Admin Review"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ================= TAB 4: TRAIN TICKET (DRAFT-ONLY · NID LOCK) ================= */}
          {activeTab === "train_ticket" && (
            <form
              onSubmit={submitTrainDraft}
              className="rounded-2xl border border-[#E6484D]/45 bg-white p-6"
            >
              {/* Prominent Signal Coral Compliance Banner */}
              <div className="rounded-xl border border-[#E6484D] bg-[#FDECEC] p-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6484D] text-white">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#B9282E]">
                      BANGLADESH RAILWAY MANDATORY NID PASSENGER VERIFICATION · FR-LIST-03 / FR-TRANS-03
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                      Train Ticket Live Publication is Strictly Blocked
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D] sm:text-sm">
                      Bangladesh Railway e-tickets bind every seat to the travelling passenger&apos;s
                      NID or Birth Registration number with on-board identity verification and no
                      authorized reassignment API. Both PostgreSQL constraint{" "}
                      <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                        chk_listings_draft_only_categories
                      </code>{" "}
                      and the server API enforce <strong>Draft-Only</strong> storage for academic
                      demonstration (`FR-TRANS-02`).
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="tr-title" className="block text-sm font-semibold text-[#162040]">
                      Draft Record Title *
                    </label>
                    <input
                      id="tr-title"
                      type="text"
                      required
                      value={trainTitle}
                      onChange={(e) => setTrainTitle(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="tr-service" className="block text-sm font-semibold text-[#162040]">
                      Train Service &amp; Number *
                    </label>
                    <input
                      id="tr-service"
                      type="text"
                      required
                      value={trainService}
                      onChange={(e) => setTrainService(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="tr-orig" className="block text-xs font-semibold text-[#162040]">
                      Origin Station *
                    </label>
                    <input
                      id="tr-orig"
                      type="text"
                      required
                      value={trainOrigin}
                      onChange={(e) => setTrainOrigin(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="tr-dest" className="block text-xs font-semibold text-[#162040]">
                      Destination Station *
                    </label>
                    <input
                      id="tr-dest"
                      type="text"
                      required
                      value={trainDest}
                      onChange={(e) => setTrainDest(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="tr-class" className="block text-xs font-semibold text-[#162040]">
                      Coach &amp; Seat Class *
                    </label>
                    <input
                      id="tr-class"
                      type="text"
                      required
                      value={trainCoachClass}
                      onChange={(e) => setTrainCoachClass(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="tr-dep" className="block text-xs font-semibold text-[#162040]">
                      Scheduled Departure *
                    </label>
                    <input
                      id="tr-dep"
                      type="datetime-local"
                      required
                      value={trainDepartureAt}
                      onChange={(e) => setTrainDepartureAt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="tr-loc" className="block text-xs font-semibold text-[#162040]">
                      Location *
                    </label>
                    <select
                      id="tr-loc"
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.area}, {loc.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="tr-orig-p" className="block text-xs font-semibold text-[#162040]">
                      Face Fare (BDT) *
                    </label>
                    <input
                      id="tr-orig-p"
                      type="number"
                      min={50}
                      required
                      value={trainOriginalBdt}
                      onChange={(e) => setTrainOriginalBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="tr-sale-p" className="block text-xs font-semibold text-[#162040]">
                      Draft Price (BDT) *
                    </label>
                    <input
                      id="tr-sale-p"
                      type="number"
                      min={1}
                      required
                      value={trainSaleBdt}
                      onChange={(e) => setTrainSaleBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="tr-desc" className="block text-xs font-semibold text-[#162040]">
                    Academic Compliance Note
                  </label>
                  <textarea
                    id="tr-desc"
                    rows={2}
                    value={trainDesc}
                    onChange={(e) => setTrainDesc(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D6] pt-5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <TrainFront className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Saving Draft..." : "Save Draft-Only Train Record"}</span>
                  </button>

                  {/* Explicitly disabled Publish/Review button per SRS & Figma 06 */}
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    title="Blocked by Bangladesh Railway NID verification policy (FR-LIST-03 / FR-TRANS-03)"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E0D6] bg-[#F2EFE9] px-5 py-2.5 text-sm font-semibold text-[#667085] cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>Submit for Review / Publish Live (Blocked — NID)</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ================= TAB 5: COUPONS & GIFT VOUCHERS (DRAFT-ONLY) ================= */}
          {activeTab === "coupon_voucher" && (
            <form
              onSubmit={submitCouponVoucherDraft}
              className="rounded-2xl border border-[#E5E0D6] bg-white p-6"
            >
              <div className="rounded-xl border border-[#C97A10]/40 bg-[#FEF6E6] p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C97A10]" aria-hidden="true" />
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8A5106]">
                      DRAFT-ONLY MERCHANT ENTITLEMENT · FR-COUPON-01 / FR-VOUCHER-01 / FR-LIST-03
                    </p>
                    <p className="mt-1 text-xs text-[#713F12]">
                      Coupons and Gift Vouchers are saved in{" "}
                      <code className="font-mono">draft_entitlement_details</code> as Could-scope
                      records. Live publication remains blocked until merchant balance-check APIs
                      are approved.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setVoucherKind("coupon")}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                    voucherKind === "coupon"
                      ? "border-[#162040] bg-[#162040] text-white"
                      : "border-[#E5E0D6] bg-[#FAF8F5] text-[#162040]"
                  }`}
                >
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discount Coupon (Draft)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVoucherKind("voucher")}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                    voucherKind === "voucher"
                      ? "border-[#162040] bg-[#162040] text-white"
                      : "border-[#E5E0D6] bg-[#FAF8F5] text-[#162040]"
                  }`}
                >
                  <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gift Voucher (Draft)</span>
                </button>
              </div>

              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vc-title" className="block text-sm font-semibold text-[#162040]">
                      Entitlement Title *
                    </label>
                    <input
                      id="vc-title"
                      type="text"
                      required
                      value={voucherTitle}
                      onChange={(e) => setVoucherTitle(e.target.value)}
                      placeholder={
                        voucherKind === "coupon"
                          ? "e.g., Aarong ৳500 Festival Discount Coupon (Draft)"
                          : "e.g., Shwapno ৳1,000 Stored Gift Voucher (Draft)"
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="vc-issuer" className="block text-sm font-semibold text-[#162040]">
                      Merchant / Issuer *
                    </label>
                    <input
                      id="vc-issuer"
                      type="text"
                      required
                      value={voucherIssuer}
                      onChange={(e) => setVoucherIssuer(e.target.value)}
                      placeholder="e.g., Aarong / Shwapno / Pickaboo"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="vc-benefit" className="block text-xs font-semibold text-[#162040]">
                      Benefit Type *
                    </label>
                    <select
                      id="vc-benefit"
                      value={voucherBenefitType}
                      onChange={(e) => setVoucherBenefitType(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    >
                      <option value="fixed_bdt">Fixed BDT Discount</option>
                      <option value="percentage">Percentage Off</option>
                      <option value="stored_balance">Stored Gift Balance</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vc-usage" className="block text-xs font-semibold text-[#162040]">
                      Use Terms *
                    </label>
                    <select
                      id="vc-usage"
                      value={voucherUsageType}
                      onChange={(e) => setVoucherUsageType(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    >
                      <option value="single_use">Single-Use</option>
                      <option value="multi_use">Multi-Use (Tracked Balance)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vc-min" className="block text-xs font-semibold text-[#162040]">
                      Minimum Spend (BDT)
                    </label>
                    <input
                      id="vc-min"
                      type="number"
                      min={0}
                      value={voucherMinSpend}
                      onChange={(e) => setVoucherMinSpend(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="vc-orig" className="block text-xs font-semibold text-[#162040]">
                      Face Value (BDT) *
                    </label>
                    <input
                      id="vc-orig"
                      type="number"
                      min={50}
                      required
                      value={voucherOriginalBdt}
                      onChange={(e) => setVoucherOriginalBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="vc-sale" className="block text-xs font-semibold text-[#162040]">
                      Draft Price (BDT) *
                    </label>
                    <input
                      id="vc-sale"
                      type="number"
                      min={1}
                      required
                      value={voucherSaleBdt}
                      onChange={(e) => setVoucherSaleBdt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="vc-exp" className="block text-xs font-semibold text-[#162040]">
                      Validity Expiry *
                    </label>
                    <input
                      id="vc-exp"
                      type="datetime-local"
                      required
                      value={voucherExpiry}
                      onChange={(e) => setVoucherExpiry(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vc-bal" className="block text-xs font-semibold text-[#162040]">
                      Evidenced Balance / Remaining Uses *
                    </label>
                    <input
                      id="vc-bal"
                      type="text"
                      required
                      value={voucherBalanceOrUses}
                      onChange={(e) => setVoucherBalanceOrUses(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="vc-loc" className="block text-xs font-semibold text-[#162040]">
                      Location *
                    </label>
                    <select
                      id="vc-loc"
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.area}, {loc.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="vc-desc" className="block text-xs font-semibold text-[#162040]">
                    Eligibility &amp; Redemption Restrictions
                  </label>
                  <textarea
                    id="vc-desc"
                    rows={2}
                    value={voucherDesc}
                    onChange={(e) => setVoucherDesc(e.target.value)}
                    placeholder="Record merchant restrictions, applicable outlets, and draft audit notes."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D6] pt-5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <FileEdit className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting
                        ? "Saving Draft..."
                        : `Save Draft-Only ${voucherKind === "coupon" ? "Coupon" : "Gift Voucher"}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E0D6] bg-[#F2EFE9] px-5 py-2.5 text-sm font-semibold text-[#667085] cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>Live Publication Blocked (FR-LIST-03)</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Right Compliance Rail + My Recent Submissions matching Stitch 07 & Figma 06 */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Bangladesh Railway NID Callout Card */}
          <div className="rounded-2xl border border-[#E6484D]/40 bg-[#FDECEC]/65 p-5">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#B9282E]">
              <TrainFront className="h-4 w-4" aria-hidden="true" />
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>TRAIN TICKETS · DRAFT-ONLY COMPLIANCE</span>
            </div>
            <h3 className="mt-2 font-display text-base font-bold text-[#162040]">
              Bangladesh Railway NID Verification Restriction
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#7F1D1D]">
              Bangladesh Railway enforces mandatory NID / Birth Registration matching between ticket
              holder and boarding passenger. Live resale is blocked by platform policy (FR-LIST-03 /
              FR-TRANS-03). Train records remain Draft-Only for academic evaluation.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("train_ticket")}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg border border-[#E6484D]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#B9282E] hover:bg-[#FAF8F5] cursor-pointer"
            >
              <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Draft-Only Train Form</span>
            </button>
          </div>

          {/* My Recent Submissions Queue */}
          <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#162040]">
                My Recent Submissions
              </h3>
              <span className="font-mono text-xs text-[#667085] tabular-nums">
                {recentListings.length} items
              </span>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {recentListings.length === 0 ? (
                <p className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 text-xs text-[#667085]">
                  No listings submitted yet. Your new submissions will appear here immediately.
                </p>
              ) : (
                recentListings.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#162040]">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#667085]">
                        {item.category.replace("_", " ")} ·{" "}
                        <span className="font-mono tabular-nums">
                          {formatBDT(item.effective_price_minor)}
                        </span>
                      </p>
                    </div>
                    <StatusBadge
                      status={
                        item.category === "train_ticket" && item.listing_status === "draft"
                          ? "nid_draft_only"
                          : item.listing_status
                      }
                    />
                  </div>
                ))
              )}
            </div>
            <Link
              href="/seller/dashboard"
              className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9]"
            >
              Manage All in Seller Dashboard →
            </Link>
          </div>
        </aside>
      </div>
    </SellerShell>
  );
}

export default function NewSellerListingPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="h-96 animate-pulse rounded-2xl border border-[#E5E0D6] bg-white" />
        </div>
      }
    >
      <ListingStudioInner />
    </Suspense>
  );
}
