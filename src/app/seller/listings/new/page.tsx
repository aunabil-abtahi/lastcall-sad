"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  bdtToMinor,
  computeActiveFoodPrice,
  dhakaInputToIso,
  formatBDT,
  formatDhakaTime,
  toDhakaInput,
} from "@/lib/format";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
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

const minutesFromNow = (minutes: number) => toDhakaInput(new Date(Date.now() + minutes * 60_000));
const toIso = (value: string) => dhakaInputToIso(value) ?? "";
const toMs = (value: string) => Date.parse(toIso(value));

/** Price and deadline checks shared by event and bus tickets. */
function ticketErrors(input: {
  originalBdt: string;
  saleBdt: string;
  startAt: string;
  transferDeadline: string;
  salesCutoff: string;
  startLabel: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const original = bdtToMinor(input.originalBdt);
  const sale = bdtToMinor(input.saleBdt);
  if (sale <= 0 || sale >= original) {
    errors.sale = "The sale price must be above ৳0 and below the original price.";
  }
  const start = toMs(input.startAt);
  const transfer = toMs(input.transferDeadline);
  const cutoff = toMs(input.salesCutoff);
  if (Number.isNaN(start) || start <= Date.now()) {
    errors.start = "Choose a time in the future.";
  }
  if (Number.isNaN(transfer) || transfer > start) {
    errors.transfer = `The handover must happen before ${input.startLabel}.`;
  }
  if (Number.isNaN(cutoff) || cutoff <= Date.now()) {
    errors.cutoff = "Choose a time in the future to stop selling.";
  } else if (cutoff > transfer) {
    errors.cutoff = "Stop selling at or before the handover deadline.";
  }
  return errors;
}

function draftErrors(originalBdt: string, saleBdt: string, endsAt: string): Record<string, string> {
  const errors: Record<string, string> = {};
  const sale = bdtToMinor(saleBdt);
  if (sale <= 0 || sale >= bdtToMinor(originalBdt)) {
    errors.sale = "The asking price must be above ৳0 and below the original price.";
  }
  if (!toIso(endsAt)) errors.date = "Choose a date and time.";
  return errors;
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

  // Until the seller picks a tab, follow the one that suits their account
  const [chosenTab, setActiveTab] = useState<StudioTab | null>(null);
  const activeTab = chosenTab ?? initialTab;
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
  const [foodPickupAddress, setFoodPickupAddress] = useState<string>("");
  const [foodOriginalBdt, setFoodOriginalBdt] = useState<string>("");
  const [foodSaleBdt, setFoodSaleBdt] = useState<string>("");
  const [foodUnitCount, setFoodUnitCount] = useState<string>("1");
  const [foodPortions, setFoodPortions] = useState<string>("1");
  const [foodPickupEnd, setFoodPickupEnd] = useState<string>(() => minutesFromNow(180));
  const [foodSalesCutoff, setFoodSalesCutoff] = useState<string>(() => minutesFromNow(165));
  const [foodSuitability, setFoodSuitability] = useState<string>(() => minutesFromNow(240));
  const [foodImagePreset, setFoodImagePreset] = useState<string>("/images/listings/biryani_box.jpg");
  const [foodImageFile, setFoodImageFile] = useState<File | null>(null);
  const [foodDietaryTags, setFoodDietaryTags] = useState<string[]>([]);
  const [discountTiers, setDiscountTiers] = useState<TierDraft[]>([]);

  // --- TAB 2: EVENT TICKET ---
  const [selectedEventId, setSelectedEventId] = useState<string>(searchParams.get("eventId") ?? "");
  const [evTitle, setEvTitle] = useState<string>("");
  const [evDesc, setEvDesc] = useState<string>("");
  const [evIssuerName, setEvIssuerName] = useState<string>("");
  const [evEventName, setEvEventName] = useState<string>("");
  const [evVenueName, setEvVenueName] = useState<string>("");
  const [evStartAt, setEvStartAt] = useState<string>(() => minutesFromNow(72 * 60));
  const [evTransferDeadline, setEvTransferDeadline] = useState<string>(() => minutesFromNow(68 * 60));
  const [evSalesCutoff, setEvSalesCutoff] = useState<string>(() => minutesFromNow(66 * 60));
  const [evSeatOrTier, setEvSeatOrTier] = useState<string>("");
  const [evHandoverMethod, setEvHandoverMethod] = useState<string>("");
  const [evOriginalBdt, setEvOriginalBdt] = useState<string>("");
  const [evSaleBdt, setEvSaleBdt] = useState<string>("");
  const [evCanonicalRef, setEvCanonicalRef] = useState<string>("");

  const [evEvidenceFile, setEvEvidenceFile] = useState<File | null>(null);
  const [evEvidenceNote, setEvEvidenceNote] = useState<string>("");
  const [evImagePreset, setEvImagePreset] = useState<string>("/images/listings/concert_ticket.jpg");

  // --- TAB 3: INTERCITY BUS TICKET ---
  const [busTitle, setBusTitle] = useState<string>("");
  const [busDesc, setBusDesc] = useState<string>("");
  const [busOperator, setBusOperator] = useState<string>("");
  const [busCoachNumber, setBusCoachNumber] = useState<string>("");
  const [busOrigin, setBusOrigin] = useState<string>("");
  const [busDestination, setBusDestination] = useState<string>("");
  const [busBoardingPoint, setBusBoardingPoint] = useState<string>("");
  const [busCoachClass, setBusCoachClass] = useState<CoachClass>("AC Business");
  const [busSeatNumber, setBusSeatNumber] = useState<string>("");
  const [busDepartureAt, setBusDepartureAt] = useState<string>(() => minutesFromNow(30 * 60));
  const [busTransferDeadline, setBusTransferDeadline] = useState<string>(() => minutesFromNow(28 * 60));
  const [busSalesCutoff, setBusSalesCutoff] = useState<string>(() => minutesFromNow(27 * 60));
  const [busHandoverMethod, setBusHandoverMethod] = useState<string>("");
  const [busOriginalBdt, setBusOriginalBdt] = useState<string>("");
  const [busSaleBdt, setBusSaleBdt] = useState<string>("");
  const [busCanonicalPnr, setBusCanonicalPnr] = useState<string>("");

  const [busEvidenceFile, setBusEvidenceFile] = useState<File | null>(null);
  const [busEvidenceNote, setBusEvidenceNote] = useState<string>("");

  // --- TAB 4: TRAIN TICKET (DRAFT-ONLY · BD RAILWAY NID LOCK) ---
  const [trainTitle, setTrainTitle] = useState<string>("");
  const [trainService, setTrainService] = useState<string>("");
  const [trainOrigin, setTrainOrigin] = useState<string>("");
  const [trainDest, setTrainDest] = useState<string>("");
  const [trainCoachClass, setTrainCoachClass] = useState<string>("");
  const [trainDepartureAt, setTrainDepartureAt] = useState<string>(() => minutesFromNow(48 * 60));
  const [trainOriginalBdt, setTrainOriginalBdt] = useState<string>("");
  const [trainSaleBdt, setTrainSaleBdt] = useState<string>("");
  const [trainDesc, setTrainDesc] = useState<string>("");

  // --- TAB 5: COUPONS & GIFT VOUCHERS (DRAFT-ONLY) ---
  const [voucherKind, setVoucherKind] = useState<"coupon" | "voucher">("coupon");
  const [voucherTitle, setVoucherTitle] = useState<string>("");
  const [voucherIssuer, setVoucherIssuer] = useState<string>("");
  const [voucherBenefitType, setVoucherBenefitType] = useState<string>("fixed_bdt");
  const [voucherMinSpend, setVoucherMinSpend] = useState<string>("");
  const [voucherUsageType, setVoucherUsageType] = useState<string>("single_use");
  const [voucherBalanceOrUses, setVoucherBalanceOrUses] = useState<string>("");
  const [voucherOriginalBdt, setVoucherOriginalBdt] = useState<string>("");
  const [voucherSaleBdt, setVoucherSaleBdt] = useState<string>("");
  const [voucherExpiry, setVoucherExpiry] = useState<string>(() => minutesFromNow(14 * 24 * 60));
  const [voucherDesc, setVoucherDesc] = useState<string>("");

  const loadMetadata = useCallback(async () => {
    const [locRes, evRes, myRes] = await Promise.allSettled([
      apiFetch<{ locations: Location[] }>("/api/locations"),
      apiFetch<{ events: EventRecord[] }>("/api/events?upcoming=true"),
      apiFetch<{ listings: Listing[] }>("/api/listings?mine=true"),
    ]);
    if (locRes.status === "fulfilled") {
      const list = locRes.value.locations ?? [];
      setLocations(list);
      if (list.length) setLocationId((prev) => prev || String(list[0].id));
    } else {
      setError("Could not load the list of areas. Refresh the page before you submit.");
    }
    if (evRes.status === "fulfilled") setEvents(evRes.value.events ?? []);
    if (myRes.status === "fulfilled") setRecentListings((myRes.value.listings ?? []).slice(0, 6));
  }, [apiFetch]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  // Fill in the event's details once per selection, so later edits are never overwritten
  const prefilledEventId = useRef<string>("");
  useEffect(() => {
    if (!selectedEventId) prefilledEventId.current = "";
    if (!selectedEventId || prefilledEventId.current === selectedEventId) return;
    const match = events.find((e) => String(e.id) === selectedEventId);
    if (!match) return;
    prefilledEventId.current = selectedEventId;
    setEvEventName(match.event_name);
    setEvVenueName(match.venue_name);
    if (match.organizer_name) setEvIssuerName(match.organizer_name);
    setLocationId(String(match.location_id));
    setEvTitle((prev) => prev || match.event_name);
    const startMs = new Date(match.event_start_at).getTime();
    if (!Number.isNaN(startMs) && startMs > Date.now() + 3600_000) {
      const fmt = (ms: number) => toDhakaInput(new Date(ms));
      setEvStartAt(fmt(startMs));
      setEvTransferDeadline(fmt(Math.max(Date.now() + 3600_000, startMs - 2 * 3600_000)));
      setEvSalesCutoff(fmt(Math.max(Date.now() + 3000_000, startMs - 3 * 3600_000)));
    }
  }, [selectedEventId, events]);

  const canSell = (tab: StudioTab): boolean => {
    if (!user) return false;
    if (user.role === "admin") return true;
    const approvedType =
      user.seller_profile?.verification_status === "approved"
        ? user.seller_profile.seller_type
        : null;
    if (tab === "food") return approvedType === "food_business";
    if (tab === "event_ticket" || tab === "bus_ticket") {
      return (
        user.can_sell_individual ||
        approvedType === "individual_ticket_seller" ||
        approvedType === (tab === "event_ticket" ? "event_organizer" : "bus_operator")
      );
    }
    return true;
  };
  const canSellHere = canSell(activeTab);

  // Every rule the server enforces is checked here first, so mistakes show up before submitting
  const foodValidation = useMemo(() => {
    const errors: Record<string, string> = {};
    const origMinor = bdtToMinor(foodOriginalBdt);
    const saleMinor = bdtToMinor(foodSaleBdt);
    if (foodTitle.trim().length < 3) errors.title = "Enter a title of at least 3 characters.";
    if (foodPickupAddress.trim().length < 3) errors.address = "Enter the pickup address.";
    if (origMinor <= 0) errors.original = "Enter the original price.";
    else if (saleMinor <= 0 || saleMinor >= origMinor) {
      errors.sale = "The sale price must be above ৳0 and below the original price.";
    }
    const units = Number(foodUnitCount);
    if (!Number.isInteger(units) || units < 1 || units > 20) {
      errors.units = "Enter a whole number from 1 to 20.";
    }
    const portions = Number(foodPortions);
    if (!Number.isInteger(portions) || portions < 1 || portions > 50) {
      errors.portions = "Enter a whole number from 1 to 50.";
    }
    const pickupEnd = toMs(foodPickupEnd);
    const cutoff = toMs(foodSalesCutoff);
    const suitability = toMs(foodSuitability);
    if (Number.isNaN(pickupEnd) || pickupEnd <= Date.now()) {
      errors.pickupEnd = "Choose a pickup deadline in the future.";
    }
    if (Number.isNaN(cutoff) || cutoff <= Date.now()) {
      errors.cutoff = "Choose a time in the future to stop selling.";
    } else if (cutoff > pickupEnd) {
      errors.cutoff = "Stop selling at or before the pickup deadline.";
    }
    if (Number.isNaN(suitability) || pickupEnd > suitability) {
      errors.suitability = "Food must still be safe to eat at the pickup deadline.";
    }
    const tiers = discountTiers
      .map((t) => ({ minutes: Number(t.threshold_minutes), percent: Number(t.discount_percent) }))
      .sort((a, b) => b.minutes - a.minutes);
    tiers.forEach((tier, i) => {
      if (errors.tiers) return;
      if (!Number.isInteger(tier.minutes) || tier.minutes < 1 || tier.minutes > 10080) {
        errors.tiers = "Each price drop needs a whole number of minutes, up to 7 days (10080).";
      } else if (!Number.isFinite(tier.percent) || tier.percent <= 0 || tier.percent >= 100) {
        errors.tiers = "Each discount must be between 1% and 99%.";
      } else if (!errors.sale && origMinor * (1 - tier.percent / 100) >= saleMinor) {
        errors.tiers = `${tier.percent}% off is not cheaper than your sale price.`;
      } else if (i > 0 && tier.minutes === tiers[i - 1].minutes) {
        errors.tiers = `Two price drops both start at ${tier.minutes} minutes.`;
      } else if (i > 0 && tier.percent <= tiers[i - 1].percent) {
        errors.tiers = `The discount at ${tier.minutes} minutes must be bigger than the one at ${tiers[i - 1].minutes} minutes.`;
      }
    });
    return errors;
  }, [
    foodTitle,
    foodPickupAddress,
    foodOriginalBdt,
    foodSaleBdt,
    foodUnitCount,
    foodPortions,
    foodPickupEnd,
    foodSalesCutoff,
    foodSuitability,
    discountTiers,
  ]);

  const eventValidation = useMemo(() => {
    const errors = ticketErrors({
      originalBdt: evOriginalBdt,
      saleBdt: evSaleBdt,
      startAt: evStartAt,
      transferDeadline: evTransferDeadline,
      salesCutoff: evSalesCutoff,
      startLabel: "the event starts",
    });
    if (!evEvidenceFile) errors.evidence = "Attach your ticket or receipt as proof.";
    return errors;
  }, [evOriginalBdt, evSaleBdt, evStartAt, evTransferDeadline, evSalesCutoff, evEvidenceFile]);

  const busValidation = useMemo(() => {
    const errors = ticketErrors({
      originalBdt: busOriginalBdt,
      saleBdt: busSaleBdt,
      startAt: busDepartureAt,
      transferDeadline: busTransferDeadline,
      salesCutoff: busSalesCutoff,
      startLabel: "the bus departs",
    });
    const origin = busOrigin.trim().toLowerCase();
    if (origin && origin === busDestination.trim().toLowerCase()) {
      errors.route = "Origin and destination must be different.";
    }
    if (!busEvidenceFile) errors.evidence = "Attach your ticket or booking slip as proof.";
    return errors;
  }, [
    busOriginalBdt,
    busSaleBdt,
    busOrigin,
    busDestination,
    busDepartureAt,
    busTransferDeadline,
    busSalesCutoff,
    busEvidenceFile,
  ]);

  const chooseFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    setFile: (file: File | null) => void
  ) => {
    const file = e.target.files?.[0];
    // Clearing the input lets the same file be picked again after a mistake
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`${file.name} is larger than 4 MB. Choose a smaller file.`);
      return;
    }
    setError(null);
    setFile(file);
  };

  const toggleDietaryTag = (tag: string) => {
    setFoodDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  // Suggests the next step down: half the time left and ten points more off
  const addDiscountTier = () => {
    const origMinor = bdtToMinor(foodOriginalBdt);
    const baseOff =
      origMinor > 0 ? Math.round((1 - bdtToMinor(foodSaleBdt) / origMinor) * 100) : 30;
    setDiscountTiers((prev) => {
      const minutes = prev.length
        ? Math.max(1, Math.floor(Math.min(...prev.map((t) => Number(t.threshold_minutes) || 120)) / 2))
        : 120;
      const percent = Math.min(
        95,
        Math.max(baseOff, ...prev.map((t) => Number(t.discount_percent) || 0)) + 10
      );
      return [
        ...prev,
        {
          id: `tier-${Date.now()}`,
          threshold_minutes: String(minutes),
          discount_percent: String(percent),
        },
      ];
    });
  };

  const updateTier = (id: string, field: "threshold_minutes" | "discount_percent", val: string) => {
    setDiscountTiers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  const removeTier = (id: string) => {
    setDiscountTiers((prev) => prev.filter((t) => t.id !== id));
  };

  const beginSubmit = (validation: Record<string, string>): boolean => {
    setError(null);
    setCreatedListing(null);
    const problem =
      Object.values(validation)[0] ?? (locationId ? null : "Choose the city and area first.");
    if (problem) setError(problem);
    return !problem;
  };

  const sendListing = async (fields: Record<string, string>, files: Record<string, File | null>) => {
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) {
      if (value) body.append(name, value);
    }
    for (const [name, file] of Object.entries(files)) {
      if (file) body.append(name, file);
    }
    const res = await apiFetch<{ listing: Listing }>("/api/listings", { method: "POST", body });
    setCreatedListing(res.listing);
  };

  const submitFoodListing = async (targetStatus: "published" | "draft") => {
    if (!beginSubmit(foodValidation)) return;
    setSubmitting(true);
    try {
      await sendListing(
        {
          category: "food",
          title: foodTitle.trim(),
          description: foodDesc.trim(),
          location_id: locationId,
          image_url: foodImageFile ? "" : foodImagePreset,
          original_price_minor: String(bdtToMinor(foodOriginalBdt)),
          sale_price_minor: String(bdtToMinor(foodSaleBdt)),
          sales_cutoff_at: toIso(foodSalesCutoff),
          listing_status: targetStatus,
          unit_count: foodUnitCount,
          food_category: foodCategory,
          portions_per_unit: foodPortions,
          pickup_end_at: toIso(foodPickupEnd),
          suitability_limit_at: toIso(foodSuitability),
          pickup_address: foodPickupAddress.trim(),
          dietary_tags: JSON.stringify(foodDietaryTags),
          discount_rules: JSON.stringify(
            discountTiers.map((t) => ({
              threshold_minutes: Number(t.threshold_minutes),
              discount_percent: Number(t.discount_percent),
            }))
          ),
        },
        { image_file: foodImageFile }
      );
      setFoodTitle("");
      setFoodDesc("");
      setFoodImageFile(null);
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this food listing.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitEventTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beginSubmit(eventValidation)) return;
    setSubmitting(true);
    try {
      await sendListing(
        {
          category: "event_ticket",
          title: evTitle.trim(),
          description: evDesc.trim(),
          location_id: locationId,
          image_url: evImagePreset,
          original_price_minor: String(bdtToMinor(evOriginalBdt)),
          sale_price_minor: String(bdtToMinor(evSaleBdt)),
          sales_cutoff_at: toIso(evSalesCutoff),
          event_id: selectedEventId,
          issuer_name: evIssuerName.trim(),
          event_name: evEventName.trim(),
          venue_name: evVenueName.trim(),
          event_start_at: toIso(evStartAt),
          seat_or_tier: evSeatOrTier.trim(),
          transfer_deadline_at: toIso(evTransferDeadline),
          permitted_handover_method: evHandoverMethod.trim(),
          canonical_reference: evCanonicalRef.trim(),
          evidence_type: "event_ticket_proof",
          evidence_summary_note: evEvidenceNote.trim(),
        },
        { evidence_file: evEvidenceFile }
      );
      setEvTitle("");
      setEvSeatOrTier("");
      setEvCanonicalRef("");
      setEvEvidenceFile(null);
      setEvEvidenceNote("");
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit this event ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitBusTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beginSubmit(busValidation)) return;
    setSubmitting(true);
    try {
      await sendListing(
        {
          category: "bus_ticket",
          title:
            busTitle.trim() ||
            `${busOperator.trim()} ${busOrigin.trim()} → ${busDestination.trim()} · Seat ${busSeatNumber.trim()}`,
          description: busDesc.trim(),
          location_id: locationId,
          original_price_minor: String(bdtToMinor(busOriginalBdt)),
          sale_price_minor: String(bdtToMinor(busSaleBdt)),
          sales_cutoff_at: toIso(busSalesCutoff),
          operator_name: busOperator.trim(),
          coach_number: busCoachNumber.trim(),
          origin_city: busOrigin.trim(),
          destination_city: busDestination.trim(),
          boarding_point: busBoardingPoint.trim(),
          departure_at: toIso(busDepartureAt),
          coach_class: busCoachClass,
          seat_number: busSeatNumber.trim(),
          transfer_deadline_at: toIso(busTransferDeadline),
          permitted_handover_method: busHandoverMethod.trim(),
          canonical_reference: busCanonicalPnr.trim(),
          evidence_type: "bus_pnr_booking_proof",
          evidence_summary_note: busEvidenceNote.trim(),
        },
        { evidence_file: busEvidenceFile }
      );
      setBusTitle("");
      setBusSeatNumber("");
      setBusCanonicalPnr("");
      setBusEvidenceFile(null);
      setBusEvidenceNote("");
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit this bus ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitTrainDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beginSubmit(draftErrors(trainOriginalBdt, trainSaleBdt, trainDepartureAt))) return;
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
          sales_cutoff_at: toIso(trainDepartureAt),
          listing_status: "draft",
          payload_json: {
            train_service: trainService.trim(),
            origin_station: trainOrigin.trim(),
            destination_station: trainDest.trim(),
            coach_and_seat: trainCoachClass.trim(),
            departure_at: toIso(trainDepartureAt),
            passenger_nid_restriction: "Bangladesh Railway Mandatory NID / Birth Registration Match",
          },
          compliance_note:
            "Blocked from live publication per Bangladesh Railway mandatory NID passenger verification.",
        },
      });
      setCreatedListing(res.listing);
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this draft.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitCouponVoucherDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beginSubmit(draftErrors(voucherOriginalBdt, voucherSaleBdt, voucherExpiry))) return;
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
          sales_cutoff_at: toIso(voucherExpiry),
          listing_status: "draft",
          payload_json: {
            issuer_merchant: voucherIssuer.trim(),
            benefit_type: voucherBenefitType,
            minimum_spend_bdt: Number(voucherMinSpend || 0),
            usage_terms: voucherUsageType,
            evidenced_balance_or_uses: voucherBalanceOrUses.trim(),
            validity_end_at: toIso(voucherExpiry),
          },
          compliance_note:
            "Saved as Draft-Only merchant entitlement record; live publication is disabled.",
        },
      });
      setCreatedListing(res.listing);
      setVoucherTitle("");
      setVoucherDesc("");
      await loadMetadata();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this draft.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SellerShell
      title="New listing"
      subtitle="Food goes live as soon as you publish. Event and bus tickets are checked by an administrator first. All times are Bangladesh time."
    >
      {/* Category Tab Bar matching Stitch 07 & Figma 06 */}
      <div className="rounded-2xl border border-[#E5E0D6] bg-white p-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">
              Sell
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("food")}
              aria-pressed={activeTab === "food"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "food"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#0B7A57]/35 bg-[#E9F7F1] text-[#0B7A57] hover:bg-[#D5F0E4]"
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Food</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("event_ticket")}
              aria-pressed={activeTab === "event_ticket"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "event_ticket"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#C97A10]/40 bg-[#FEF6E6] text-[#8A5106] hover:bg-[#FDEBC8]"
              }`}
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Event ticket</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("bus_ticket")}
              aria-pressed={activeTab === "bus_ticket"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "bus_ticket"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#C97A10]/40 bg-[#FEF6E6] text-[#8A5106] hover:bg-[#FDEBC8]"
              }`}
            >
              <Bus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bus ticket</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E0D6] pt-3 xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0">
            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">
              Save as draft only
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("train_ticket")}
              aria-pressed={activeTab === "train_ticket"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "train_ticket"
                  ? "border-[#DC2626] bg-[#DC2626] text-white"
                  : "border-[#DC2626]/45 bg-[#FDECEC] text-[#B91C1C] hover:bg-[#FBD8D8]"
              }`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Train ticket</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("coupon_voucher")}
              aria-pressed={activeTab === "coupon_voucher"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === "coupon_voucher"
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-[#F2EFE9] text-[#4B5563] hover:bg-[#E5E0D6]"
              }`}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coupon or voucher</span>
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorBanner title="Please check your listing" message={error} className="mt-5" />}
      {!canSellHere && (
        <div className="mt-5 rounded-xl border border-[#C97A10]/45 bg-[#FEF6E6] p-4 text-sm text-[#713F12]">
          <p className="font-semibold text-[#8A5106]">Your account cannot list this type yet</p>
          <p className="mt-1 text-xs">
            {activeTab === "food"
              ? "Only verified food businesses can sell surplus food."
              : "Turn on ticket reselling or complete business verification to sell tickets."}
          </p>
          <Link
            href="/seller-apply"
            className="mt-3 inline-flex items-center rounded-lg bg-[#162040] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E2954]"
          >
            Apply now
          </Link>
        </div>
      )}
      {createdListing && (
        <SuccessToast
          title={
            createdListing.listing_status === "published"
              ? `${createdListing.title} is live`
              : createdListing.listing_status === "pending_review"
                ? `${createdListing.title} was sent for review`
                : `${createdListing.title} was saved as a draft`
          }
          message={
            createdListing.listing_status === "published"
              ? `Buyers can now reserve ${createdListing.total_units} unit${createdListing.total_units === 1 ? "" : "s"}.`
              : createdListing.listing_status === "pending_review"
                ? "An administrator will check your proof. You will get a notification with the result."
                : createdListing.category === "food"
                  ? "You can publish it from your dashboard when you are ready."
                  : "Only you can see it. This type of ticket cannot go on sale."
          }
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
                    Surplus food
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
                    What are you selling?
                  </h2>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    Each unit is sold separately, so several buyers can share one listing.
                  </p>
                </div>

              </div>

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
                      Type of food *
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
                    What is included?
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
                      City and area *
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
                      Pickup address *
                    </label>
                    <input
                      id="food-addr"
                      type="text"
                      required
                      placeholder="e.g., House 12, Road 27, Dhanmondi"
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
                    <InlineFieldError message={foodOriginalBdt && foodValidation.original} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-sale"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Sale price (BDT) *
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
                    <InlineFieldError message={foodSaleBdt && foodValidation.sale} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-units"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Units for sale (1–20) *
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
                    <InlineFieldError message={foodValidation.units} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-portions"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Portions per unit *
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
                    <InlineFieldError message={foodValidation.portions} />
                  </div>
                </div>

                {/* Pickup & Suitability Deadlines */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="food-end"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Pickup deadline *
                    </label>
                    <input
                      id="food-end"
                      type="datetime-local"
                      value={foodPickupEnd}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFoodPickupEnd(val);
                        if (toMs(val) > toMs(foodSuitability)) {
                          setFoodSuitability(val);
                        }
                      }}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 font-mono text-xs focus:border-[#162040] focus:bg-white focus:outline-none"
                    />
                    <InlineFieldError message={foodValidation.pickupEnd} />
                  </div>
                  <div>
                    <label
                      htmlFor="food-cutoff"
                      className="block text-xs font-semibold text-[#162040]"
                    >
                      Stop selling at *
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
                      Safe to eat until *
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
                        Automatic price drops (optional)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={addDiscountTier}
                      disabled={discountTiers.length >= 6}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E0D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add price drop</span>
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#667085]">
                    Lower the price as the time to stop selling gets closer. A buyer keeps the price
                    they reserved at.
                  </p>

                  <div className="mt-3 space-y-2.5">
                    {discountTiers.map((tier, idx) => {
                      // Same calculation the server uses, at the moment this drop is active
                      const previewMinor = computeActiveFoodPrice(
                        bdtToMinor(foodSaleBdt),
                        bdtToMinor(foodOriginalBdt),
                        [
                          {
                            threshold_minutes: 1,
                            discount_percent: Number(tier.discount_percent || 0),
                          },
                        ],
                        new Date(0),
                        0
                      ).effective_price_minor;
                      const hasPrices = bdtToMinor(foodSaleBdt) > 0 && !foodValidation.sale;
                      const dotColor =
                        idx === 0
                          ? "bg-[#0B7A57]"
                          : idx === 1
                            ? "bg-[#C97A10]"
                            : "bg-[#DC2626]";
                      return (
                        <div
                          key={tier.id}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2"
                        >
                          <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
                          <span className="text-xs font-medium text-[#4B5563]">In the last</span>
                          <input
                            type="number"
                            min={1}
                            max={10080}
                            aria-label={`Price drop ${idx + 1}: minutes before sales stop`}
                            value={tier.threshold_minutes}
                            onChange={(e) =>
                              updateTier(tier.id, "threshold_minutes", e.target.value)
                            }
                            className="w-20 rounded border border-[#E5E0D6] bg-[#FAF8F5] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          <span className="text-xs text-[#4B5563]">minutes:</span>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            step="0.5"
                            aria-label={`Price drop ${idx + 1}: percent off the original price`}
                            value={tier.discount_percent}
                            onChange={(e) =>
                              updateTier(tier.id, "discount_percent", e.target.value)
                            }
                            className="w-18 rounded border border-[#E5E0D6] bg-[#FAF8F5] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          <span className="text-xs text-[#4B5563]">% off</span>
                          <span className="ml-auto font-mono text-xs font-bold text-[#0B7A57] tabular-nums">
                            {hasPrices ? formatBDT(previewMinor) : "—"}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeTier(tier.id)}
                            aria-label={`Remove price drop ${idx + 1}`}
                            className="rounded p-1 text-[#667085] hover:bg-[#FDECEC] hover:text-[#B91C1C] cursor-pointer"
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
                    Food tags
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DIETARY_PRESETS.map((tag) => {
                      const active = foodDietaryTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleDietaryTag(tag)}
                          aria-pressed={active}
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
                    Photo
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
                          aria-pressed={selected}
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
                          ? `Your photo: ${foodImageFile.name}`
                          : "Using the sample photo selected above. A real photo sells better."}
                      </span>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] focus-within:ring-2 focus-within:ring-[#162040]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload a photo (up to 4 MB)</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        onChange={(e) => chooseFile(e, setFoodImageFile)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {/* Submit CTAs */}
                <div className="flex flex-wrap items-center gap-3 border-t border-[#E5E0D6] pt-5">
                  <button
                    type="button"
                    disabled={submitting || !canSellHere}
                    onClick={() => void submitFoodListing("published")}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Publishing..." : "Publish"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !canSellHere}
                    onClick={() => void submitFoodListing("draft")}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E0D6] bg-white px-5 py-2.5 text-sm font-semibold text-[#162040] transition-colors hover:bg-[#F2EFE9] disabled:opacity-50 cursor-pointer"
                  >
                    <FileEdit className="h-4 w-4" aria-hidden="true" />
                    <span>Save as draft</span>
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
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8A5106]">
                    Event ticket
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
                    Tell us about the ticket
                  </h2>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    An administrator checks your proof before the ticket goes on sale.
                  </p>
                </div>
                <StatusBadge status="pending_review" label="Needs review" />
              </div>

              <div className="mt-5 space-y-4">
                {/* Linked Event Selector */}
                <div className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="ev-select"
                      className="text-xs font-bold uppercase tracking-wider text-[#162040]"
                    >
                      Choose an event (optional)
                    </label>
                    <Link
                      href="/seller/events/new"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B7A57] hover:underline"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Organizers: add an event</span>
                    </Link>
                  </div>
                  <select
                    id="ev-select"
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-sm text-[#162040]"
                  >
                    <option value="">Not in this list</option>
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
                      Organizer or ticket issuer *
                    </label>
                    <input
                      id="ev-issuer"
                      type="text"
                      required
                      placeholder="Name printed on the ticket"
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
                      placeholder="e.g., Zone A, Row 4, Seat 12"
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
                    <InlineFieldError message={evSaleBdt && eventValidation.sale} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="ev-start" className="block text-xs font-semibold text-[#162040]">
                      Event starts *
                    </label>
                    <input
                      id="ev-start"
                      type="datetime-local"
                      required
                      value={evStartAt}
                      onChange={(e) => setEvStartAt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                    <InlineFieldError message={eventValidation.start} />
                  </div>
                  <div>
                    <label htmlFor="ev-td" className="block text-xs font-semibold text-[#162040]">
                      Hand over by *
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
                      Stop selling at *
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
                    How will the ticket be handed over? *
                  </label>
                  <input
                    id="ev-method"
                    type="text"
                    required
                    placeholder="e.g., Organizer changes the name at the gate desk"
                    value={evHandoverMethod}
                    onChange={(e) => setEvHandoverMethod(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2 text-sm"
                  />
                </div>

                {/* Private Evidence Vault Submission Box */}
                <div className="rounded-xl border border-[#162040]/25 bg-[#162040] p-4 text-white">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Private proof, seen only by administrators</span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="ev-ref" className="block text-xs font-semibold text-white/90">
                        Ticket serial or reference *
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
                        Used to stop the same ticket being sold twice.
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white/90">
                        Ticket or receipt (PDF, JPG, PNG or WebP, up to 4 MB) *
                      </p>
                      <label className="mt-1 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] focus-within:ring-2 focus-within:ring-[#FDE68A]">
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        <span className="truncate">
                          {evEvidenceFile ? evEvidenceFile.name : "Choose file"}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => chooseFile(e, setEvEvidenceFile)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label htmlFor="ev-evnote" className="block text-xs font-semibold text-white/90">
                      Note for the reviewer (optional)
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
                    Cover picture
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {PRESET_EVENT_IMAGES.map((img) => (
                      <button
                        key={img.path}
                        type="button"
                        onClick={() => setEvImagePreset(img.path)}
                        aria-pressed={evImagePreset === img.path}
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
                    Description buyers will see (do not include the ticket code)
                  </label>
                  <textarea
                    id="ev-desc"
                    rows={2}
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                    placeholder="e.g., Good view of the stage, seated section."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end border-t border-[#E5E0D6] pt-4">
                  <button
                    type="submit"
                    disabled={submitting || !canSellHere}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting ? "Sending..." : "Send for review"}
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
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8A5106]">
                    Bus ticket
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold text-[#162040]">
                    Tell us about the trip
                  </h2>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    An administrator checks your proof before the seat goes on sale.
                  </p>
                </div>
                <StatusBadge status="pending_review" label="Needs review" />
              </div>

              {/* Route Quick-Fill Strip */}
              <div className="mt-4">
                <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  Popular routes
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
                    <input
                      id="bus-op"
                      type="text"
                      required
                      minLength={2}
                      list="bus-operators"
                      value={busOperator}
                      onChange={(e) => setBusOperator(e.target.value)}
                      placeholder="e.g., Green Line Paribahan"
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                    />
                    <datalist id="bus-operators">
                      {BUS_OPERATORS.map((op) => (
                        <option key={op} value={op} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="bus-title" className="block text-sm font-semibold text-[#162040]">
                      Title (optional)
                    </label>
                    <input
                      id="bus-title"
                      type="text"
                      value={busTitle}
                      onChange={(e) => setBusTitle(e.target.value)}
                      placeholder="Made from the trip details if left blank"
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
                      placeholder="e.g., GL-408"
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
                      placeholder="e.g., B-4"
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
                    <InlineFieldError message={busSaleBdt && busValidation.sale} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="bus-dep" className="block text-xs font-semibold text-[#162040]">
                      Departs *
                    </label>
                    <input
                      id="bus-dep"
                      type="datetime-local"
                      required
                      value={busDepartureAt}
                      onChange={(e) => setBusDepartureAt(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-2.5 py-2 font-mono text-xs"
                    />
                    <InlineFieldError message={busValidation.start} />
                  </div>
                  <div>
                    <label htmlFor="bus-td" className="block text-xs font-semibold text-[#162040]">
                      Hand over by *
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
                      Stop selling at *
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
                    How will the seat be handed over? *
                  </label>
                  <input
                    id="bus-method"
                    type="text"
                    required
                    placeholder="e.g., Passenger name changed at the operator's counter"
                    value={busHandoverMethod}
                    onChange={(e) => setBusHandoverMethod(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2 text-sm"
                  />
                </div>

                {/* Private PNR Vault */}
                <div className="rounded-xl border border-[#162040]/25 bg-[#162040] p-4 text-white">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FDE68A]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Private proof, seen only by administrators</span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="bus-pnr" className="block text-xs font-semibold text-white/90">
                        Booking reference (PNR) *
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
                        Used to stop the same seat being sold twice.
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white/90">
                        Ticket or booking slip (PDF, JPG, PNG or WebP, up to 4 MB) *
                      </p>
                      <label className="mt-1 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] focus-within:ring-2 focus-within:ring-[#FDE68A]">
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        <span className="truncate">
                          {busEvidenceFile ? busEvidenceFile.name : "Choose file"}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => chooseFile(e, setBusEvidenceFile)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label htmlFor="bus-evnote" className="block text-xs font-semibold text-white/90">
                      Note for the reviewer (optional)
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
                    Notes buyers will see (do not include the PNR)
                  </label>
                  <textarea
                    id="bus-desc"
                    rows={2}
                    value={busDesc}
                    onChange={(e) => setBusDesc(e.target.value)}
                    placeholder="e.g., Window seat on a Scania AC coach."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end border-t border-[#E5E0D6] pt-4">
                  <button
                    type="submit"
                    disabled={submitting || !canSellHere}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <Bus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting ? "Sending..." : "Send for review"}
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
              className="rounded-2xl border border-[#DC2626]/45 bg-white p-6"
            >
              {/* Prominent Signal Coral Compliance Banner */}
              <div className="rounded-xl border border-[#DC2626] bg-[#FDECEC] p-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DC2626] text-white">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
                      Bangladesh Railway rule
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-[#162040]">
                      Train tickets cannot be resold
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D] sm:text-sm">
                      Every train ticket is tied to the passenger&apos;s NID or birth registration and
                      checked on board. You can save the details as a draft, but it will never go on
                      sale.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="tr-title" className="block text-sm font-semibold text-[#162040]">
                      Title *
                    </label>
                    <input
                      id="tr-title"
                      type="text"
                      required
                      placeholder="e.g., Dhaka to Chattogram, Suborna Express"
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
                      placeholder="e.g., Suborna Express (702)"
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
                      placeholder="e.g., Snigdha, Coach KA, Seat 24"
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
                    Notes (optional)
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
                    disabled={submitting || !canSellHere}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <TrainFront className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? "Saving..." : "Save draft"}</span>
                  </button>

                  {/* Explicitly disabled Publish/Review button per SRS & Figma 06 */}
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E0D6] bg-[#F2EFE9] px-5 py-2.5 text-sm font-semibold text-[#667085] cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>Publishing is not allowed</span>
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
                      Saved as a draft only
                    </p>
                    <p className="mt-1 text-xs text-[#713F12]">
                      Coupons and vouchers cannot be sold yet, because we cannot check their balance
                      with the shop.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setVoucherKind("coupon")}
                  aria-pressed={voucherKind === "coupon"}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                    voucherKind === "coupon"
                      ? "border-[#162040] bg-[#162040] text-white"
                      : "border-[#E5E0D6] bg-[#FAF8F5] text-[#162040]"
                  }`}
                >
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discount coupon</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVoucherKind("voucher")}
                  aria-pressed={voucherKind === "voucher"}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${
                    voucherKind === "voucher"
                      ? "border-[#162040] bg-[#162040] text-white"
                      : "border-[#E5E0D6] bg-[#FAF8F5] text-[#162040]"
                  }`}
                >
                  <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gift voucher</span>
                </button>
              </div>

              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="vc-title" className="block text-sm font-semibold text-[#162040]">
                      Title *
                    </label>
                    <input
                      id="vc-title"
                      type="text"
                      required
                      value={voucherTitle}
                      onChange={(e) => setVoucherTitle(e.target.value)}
                      placeholder={
                        voucherKind === "coupon"
                          ? "e.g., Aarong ৳500 festival coupon"
                          : "e.g., Shwapno ৳1,000 gift voucher"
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
                      Balance or uses left *
                    </label>
                    <input
                      id="vc-bal"
                      type="text"
                      required
                      placeholder="e.g., ৳500 left, 1 use"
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
                    Conditions (optional)
                  </label>
                  <textarea
                    id="vc-desc"
                    rows={2}
                    value={voucherDesc}
                    onChange={(e) => setVoucherDesc(e.target.value)}
                    placeholder="e.g., Valid at Gulshan and Dhanmondi outlets only."
                    className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D6] pt-5">
                  <button
                    type="submit"
                    disabled={submitting || !canSellHere}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
                  >
                    <FileEdit className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {submitting
                        ? "Saving..."
                        : "Save draft"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E0D6] bg-[#F2EFE9] px-5 py-2.5 text-sm font-semibold text-[#667085] cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>Publishing is not available</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Right Compliance Rail + My Recent Submissions matching Stitch 07 & Figma 06 */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Bangladesh Railway NID Callout Card */}
          <div className="rounded-2xl border border-[#DC2626]/40 bg-[#FDECEC]/65 p-5">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
              <TrainFront className="h-4 w-4" aria-hidden="true" />
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Train tickets</span>
            </div>
            <h3 className="mt-2 font-display text-base font-bold text-[#162040]">
              Why can&apos;t I sell a train ticket?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#7F1D1D]">
              Bangladesh Railway checks that the NID or birth registration on the ticket matches the
              passenger, so a train ticket cannot be passed to someone else.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("train_ticket")}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FAF8F5] cursor-pointer"
            >
              <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save a train ticket draft</span>
            </button>
          </div>

          {/* My Recent Submissions Queue */}
          <div className="rounded-2xl border border-[#E5E0D6] bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#162040]">
                Your recent listings
              </h3>
              <span className="font-mono text-xs text-[#667085] tabular-nums">
                {recentListings.length} shown
              </span>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {recentListings.length === 0 ? (
                <p className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4 text-xs text-[#667085]">
                  Nothing yet. New listings will appear here.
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
              Manage all listings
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
