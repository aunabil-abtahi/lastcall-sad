"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, SlidersHorizontal, Sparkles } from "lucide-react";
import type { Location, UserPreference } from "@/lib/types";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  DetailSkeleton,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";

export default function PreferencesPage() {
  const router = useRouter();
  const { authenticated, loading: authLoading, apiFetch } = useAuth();

  const [locations, setLocations] = useState<Location[]>([]);
  const [preferredCategory, setPreferredCategory] = useState("");
  const [preferredCity, setPreferredCity] = useState("");
  const [preferredArea, setPreferredArea] = useState("");

  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [prefRes, locRes] = await Promise.all([
        apiFetch<{ preference: UserPreference | null }>("/api/preferences"),
        apiFetch<{ locations: Location[] }>("/api/locations"),
      ]);
      setLocations(locRes.locations ?? []);
      if (prefRes.preference) {
        setPreferredCategory(prefRes.preference.preferred_category ?? "");
        setPreferredCity(prefRes.preference.preferred_city ?? "");
        setPreferredArea(prefRes.preference.preferred_area ?? "");
      }
      setLoaded(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load your preferences.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      router.push("/login?next=/preferences");
      return;
    }
    setLoading(true);
    void loadData();
  }, [authLoading, authenticated, loadData, router]);

  const cities = useMemo(() => {
    const s = new Set<string>();
    locations.forEach((l) => s.add(l.city));
    return Array.from(s);
  }, [locations]);

  const areas = useMemo(() => {
    const filtered = preferredCity
      ? locations.filter((l) => l.city === preferredCity)
      : locations;
    const s = new Set<string>();
    filtered.forEach((l) => s.add(l.area));
    return Array.from(s);
  }, [locations, preferredCity]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await apiFetch("/api/preferences", {
        method: "PUT",
        json: {
          preferred_category: preferredCategory || null,
          preferred_city: preferredCity || null,
          preferred_area: preferredArea || null,
        },
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <DetailSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold tracking-wider text-[#667085] uppercase">
          For You
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#162040]">
          Your Preferences
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Pick a category and area you like. Matching offers show first on your For You page.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadData()} />}
      {saved && (
        <SuccessToast
          title="Preferences saved"
          message="Your For You page now shows matching offers first."
          onDismiss={() => setSaved(false)}
        />
      )}

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#E5E0D6] bg-white p-6 space-y-5"
      >
        <div className="flex items-center gap-2 border-b border-[#E5E0D6] pb-3">
          <SlidersHorizontal className="h-4 w-4 text-[#162040]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#162040]">
            What to show first
          </h2>
        </div>

        <div>
          <label
            htmlFor="pref-category"
            className="block text-sm font-semibold text-[#162040]"
          >
            Preferred Category
          </label>
          <select
            id="pref-category"
            value={preferredCategory}
            onChange={(e) => setPreferredCategory(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2.5 text-sm text-[#162040] focus:border-[#162040]"
          >
            <option value="">All Live Categories</option>
            <option value="food">Surplus Food Rescue</option>
            <option value="event_ticket">Verified Event Tickets</option>
            <option value="bus_ticket">Intercity Bus Tickets</option>
            {!["", "food", "event_ticket", "bus_ticket"].includes(preferredCategory) && (
              <option value={preferredCategory}>{preferredCategory.replace(/_/g, " ")}</option>
            )}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-city" className="block text-sm font-semibold text-[#162040]">
              Preferred City
            </label>
            <select
              id="pref-city"
              value={preferredCity}
              onChange={(e) => {
                setPreferredCity(e.target.value);
                setPreferredArea("");
              }}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2.5 text-sm text-[#162040] focus:border-[#162040]"
            >
              <option value="">Any City</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pref-area" className="block text-sm font-semibold text-[#162040]">
              Preferred Area / Hub
            </label>
            <select
              id="pref-area"
              value={preferredArea}
              onChange={(e) => setPreferredArea(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-white px-3 py-2.5 text-sm text-[#162040] focus:border-[#162040]"
            >
              <option value="">Any Neighborhood</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D6] pt-4">
          <Link
            href="/recommendations"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B7A57] hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View For You →</span>
          </Link>

          <button
            type="submit"
            disabled={saving || !loaded}
            className="inline-flex items-center gap-2 rounded-xl bg-[#162040] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Saving..." : "Save Preferences"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
