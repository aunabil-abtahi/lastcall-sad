"use client";

import React, { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { calcTimeRemaining, formatDhakaClock } from "@/lib/format";
import { useOptionalAuth } from "./AuthProvider";

export interface CountdownBadgeProps {
  deadline: string | Date | null | undefined;
  serverNow?: string | Date | number;
  variant?: "dark" | "coral" | "subtle" | "inline";
  prefix?: string;
  suffix?: string;
  compact?: boolean;
  showDot?: boolean;
  onExpire?: () => void;
  className?: string;
}

export function CountdownBadge({
  deadline,
  serverNow,
  variant = "dark",
  prefix,
  suffix,
  compact = false,
  showDot = true,
  onExpire,
  className = "",
}: CountdownBadgeProps) {
  const auth = useOptionalAuth();
  const baseOffsetRef = useRef<number>(0);
  const expiredFiredRef = useRef<boolean>(false);

  useEffect(() => {
    if (serverNow !== undefined) {
      const serverMs =
        typeof serverNow === "number"
          ? serverNow
          : serverNow instanceof Date
            ? serverNow.getTime()
            : Date.parse(serverNow);
      if (!Number.isNaN(serverMs)) {
        baseOffsetRef.current = serverMs - Date.now();
        return;
      }
    }
    baseOffsetRef.current = auth?.serverOffsetMs ?? 0;
  }, [serverNow, auth?.serverOffsetMs]);

  const [nowMs, setNowMs] = useState<number>(() => {
    if (serverNow !== undefined) {
      const parsed =
        typeof serverNow === "number"
          ? serverNow
          : serverNow instanceof Date
            ? serverNow.getTime()
            : Date.parse(serverNow);
      if (!Number.isNaN(parsed)) return parsed;
    }
    return Date.now();
  });

  useEffect(() => {
    expiredFiredRef.current = false;
    const tick = () => {
      setNowMs(Date.now() + baseOffsetRef.current);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const remaining = calcTimeRemaining(deadline, nowMs);
  // "Transfer closes in Expired" reads wrong, so the extra words go once time is up
  const before = prefix && !remaining.expired ? `${prefix} ` : "";
  const after = suffix && !remaining.expired ? ` ${suffix}` : "";

  useEffect(() => {
    if (remaining.expired && !expiredFiredRef.current && onExpire) {
      expiredFiredRef.current = true;
      onExpire();
    }
  }, [remaining.expired, onExpire]);

  const textValue = remaining.expired
    ? "Expired"
    : compact
      ? remaining.compact
      : remaining.label;

  const isUrgent = !remaining.expired && remaining.urgent;

  if (variant === "inline") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums ${
          remaining.expired
            ? "text-[#667085]"
            : isUrgent
              ? "text-[#B91C1C]"
              : "text-[#162040]"
        } ${className}`}
      >
        {showDot && (
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              remaining.expired
                ? "bg-[#667085]"
                : isUrgent
                  ? "bg-[#DC2626] animate-pulse"
                  : "bg-[#0B7A57]"
            }`}
          />
        )}
        {before}
        {textValue}
        {after}
      </span>
    );
  }

  const variantClasses: Record<"dark" | "coral" | "subtle", string> = {
    dark: "bg-[#162040]/92 text-white border border-white/15 backdrop-blur-sm",
    coral: remaining.expired
      ? "bg-[#F2EFE9] text-[#667085] border border-[#E5E0D6]"
      : "bg-[#DC2626] text-white border border-[#B91C1C]/30",
    subtle: remaining.expired
      ? "bg-[#F2EFE9] text-[#667085] border border-[#E5E0D6]"
      : isUrgent
        ? "bg-[#FDECEC] text-[#B91C1C] border border-[#DC2626]/35"
        : "bg-[#F2EFE9] text-[#162040] border border-[#E5E0D6]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-xs font-semibold leading-none tabular-nums ${variantClasses[variant]} ${className}`}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            remaining.expired
              ? "bg-[#667085]"
              : variant === "coral"
                ? "bg-white animate-pulse"
                : isUrgent
                  ? "bg-[#DC2626] animate-pulse"
                  : "bg-[#34D399]"
          }`}
        />
      )}
      <span>
        {before}
        {textValue}
        {after}
      </span>
    </span>
  );
}

export function DhakaClockChip({ className = "" }: { className?: string }) {
  const [clock, setClock] = useState<string>("--:-- BST");

  useEffect(() => {
    const update = () => setClock(formatDhakaClock(new Date()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-[#E5E0D6] bg-white px-3 py-1 font-mono text-xs font-medium text-[#162040] tabular-nums ${className}`}
      title="Authoritative Bangladesh Standard Time (Asia/Dhaka UTC+06:00)"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#0B7A57]" aria-hidden="true" />
      <Clock className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
      <span>{clock}</span>
      <span className="hidden text-[#667085] sm:inline">(+06:00)</span>
    </span>
  );
}

export default CountdownBadge;
