"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  MapPin,
  Ticket,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDhakaDateTime } from "@/lib/format";
import type { EventRecord, Location } from "@/lib/types";
import { SellerShell } from "../../_components/SellerShell";

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function CreateEventPage() {
  const { apiFetch } = useAuth();

  const [locations, setLocations] = useState<Location[]>([]);
  const [myEvents, setMyEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<EventRecord | null>(null);

  const [eventName, setEventName] = useState<string>("");
  const [venueName, setVenueName] = useState<string>("");
  const [locationId, setLocationId] = useState<string>("");
  const [eventStartAt, setEventStartAt] = useState<string>(() =>
    toLocalDateTimeInput(new Date(Date.now() + 72 * 3600 * 1000))
  );
  const [description, setDescription] = useState<string>("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [locRes, evRes] = await Promise.all([
        apiFetch<{ locations: Location[] }>("/api/locations"),
        apiFetch<{ events: EventRecord[] }>("/api/events?mine=true&upcoming=false"),
      ]);
      setLocations(locRes.locations ?? []);
      if (locRes.locations?.length && !locationId) {
        setLocationId(String(locRes.locations[0].id));
      }
      setMyEvents(evRes.events ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load organizer event metadata."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, locationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedDate = new Date(eventStartAt);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      setError("Event start date and time must be strictly in the future (FR-TCKT-01).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ event: EventRecord }>("/api/events", {
        method: "POST",
        json: {
          event_name: eventName.trim(),
          venue_name: venueName.trim(),
          location_id: Number(locationId),
          event_start_at: parsedDate.toISOString(),
          description: description.trim() || null,
        },
      });
      setSuccess(res.event);
      setEventName("");
      setVenueName("");
      setDescription("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create structured event."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SellerShell
      title="Create Structured Event"
      subtitle="Verified Event Organizers can register upcoming Dhaka & Bangladesh events to issue verified serialized tickets (FR-TCKT-01)."
      requireCommercialTypes={["event_organizer"]}
    >
      {error && <ErrorBanner message={error} className="mb-6" />}
      {success && (
        <SuccessToast
          title={`Event Created — ${success.event_name}`}
          message={`Venue: ${success.venue_name} · Starts ${formatDhakaDateTime(success.event_start_at)}`}
          code={`EVENT_ID #${success.id}`}
          onDismiss={() => setSuccess(null)}
          className="mb-6"
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-7"
        >
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C97A10]">
            EVENT ISSUANCE CONTRACT · FR-TCKT-01
          </p>
          <h2 className="mt-1 font-display text-xl font-bold text-[#162040]">
            New Upcoming Event
          </h2>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="event-name"
                className="block text-sm font-semibold text-[#162040]"
              >
                Event Name *
              </label>
              <input
                id="event-name"
                type="text"
                required
                minLength={2}
                maxLength={180}
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g., Artcell 25th Anniversary Live at ICCB"
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="event-venue"
                  className="block text-sm font-semibold text-[#162040]"
                >
                  Venue Name *
                </label>
                <input
                  id="event-venue"
                  type="text"
                  required
                  minLength={2}
                  maxLength={180}
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="e.g., ICCB Expo Zone, Kuril"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="event-location"
                  className="block text-sm font-semibold text-[#162040]"
                >
                  City / Area *
                </label>
                <select
                  id="event-location"
                  required
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040] focus:bg-white focus:outline-none"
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
              <label
                htmlFor="event-start"
                className="block text-sm font-semibold text-[#162040]"
              >
                Event Start Date &amp; Time (Asia/Dhaka +06:00) *
              </label>
              <input
                id="event-start"
                type="datetime-local"
                required
                value={eventStartAt}
                onChange={(e) => setEventStartAt(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 font-mono text-sm text-[#111827] focus:border-[#162040] focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-xs text-[#667085]">
                Tickets linked to this event must enforce transfer_deadline_at &lt;= event_start_at
                (FR-LIST-10).
              </p>
            </div>

            <div>
              <label
                htmlFor="event-desc"
                className="block text-sm font-semibold text-[#162040]"
              >
                Event Description &amp; Gate Transfer Notes
              </label>
              <textarea
                id="event-desc"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe gate entry hours, seating zones, and official organizer name-transfer policy..."
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#162040] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#E5E0D6] pt-5">
            <Link
              href="/seller/listings/new?tab=event_ticket"
              className="rounded-lg border border-[#E5E0D6] bg-white px-4 py-2.5 text-sm font-semibold text-[#162040] hover:bg-[#F2EFE9]"
            >
              Go to Ticket Studio
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#162040] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2954] disabled:opacity-60 cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? "Creating Event..." : "Create Event"}</span>
            </button>
          </div>
        </form>

        {/* Organizer's Existing Events */}
        <aside className="rounded-2xl border border-[#E5E0D6] bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#162040]">
              Your Organized Events
            </h2>
            <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#162040] tabular-nums">
              {myEvents.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#667085]">
            Select any upcoming event below to pre-fill the Event Ticket submission form.
          </p>

          <div className="mt-4 space-y-3">
            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-20 rounded-xl bg-[#F2EFE9]" />
                <div className="h-20 rounded-xl bg-[#F2EFE9]" />
              </div>
            ) : myEvents.length === 0 ? (
              <EmptyState
                title="No events registered yet"
                description="Create your first structured Dhaka event on the left to start issuing tickets."
                icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
              />
            ) : (
              myEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-[#E5E0D6] bg-[#FAF8F5] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#162040] truncate">
                        {ev.event_name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#4B5563]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C97A10]" aria-hidden="true" />
                        <span className="truncate">
                          {ev.venue_name}
                          {ev.area ? ` · ${ev.area}` : ""}
                        </span>
                      </p>
                    </div>
                    <StatusBadge
                      status={ev.event_status === "upcoming" ? "published" : ev.event_status}
                      label={ev.event_status}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E0D6] pt-2.5">
                    <span className="font-mono text-xs text-[#667085] tabular-nums">
                      {formatDhakaDateTime(ev.event_start_at)}
                    </span>
                    <Link
                      href={`/seller/listings/new?tab=event_ticket&eventId=${ev.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#162040] hover:text-[#0B7A57]"
                    >
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Issue Ticket</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </SellerShell>
  );
}
