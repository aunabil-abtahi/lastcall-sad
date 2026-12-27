import React from "react";
import {
  Bus,
  Gift,
  Layers,
  Lock,
  Tag,
  Ticket,
  TrainFront,
  UtensilsCrossed,
} from "lucide-react";
import type { ListingCategory } from "@/lib/types";

export type CategoryFilterKey = ListingCategory | "all";

export interface CategoryPillProps {
  category: CategoryFilterKey;
  active?: boolean;
  count?: number;
  onClick?: () => void;
  size?: "sm" | "md";
  className?: string;
}

interface CategoryMeta {
  label: string;
  shortLabel: string;
  badgeClasses: string;
  dotClass: string;
  Icon: React.ComponentType<{ className?: string }>;
  draftOnly?: boolean;
}

const CATEGORY_META: Record<CategoryFilterKey, CategoryMeta> = {
  all: {
    label: "All Live",
    shortLabel: "All",
    badgeClasses: "bg-[#F2EFE9] text-[#162040] border-[#E5E0D6]",
    dotClass: "bg-[#162040]",
    Icon: Layers,
  },
  food: {
    label: "Food Rescue",
    shortLabel: "Food",
    badgeClasses: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    dotClass: "bg-[#0B7A57]",
    Icon: UtensilsCrossed,
  },
  event_ticket: {
    label: "Event Tickets",
    shortLabel: "Events",
    badgeClasses: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/35",
    dotClass: "bg-[#C97A10]",
    Icon: Ticket,
  },
  bus_ticket: {
    label: "Intercity Bus",
    shortLabel: "Bus",
    badgeClasses: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/45",
    dotClass: "bg-[#C97A10]",
    Icon: Bus,
  },
  train_ticket: {
    label: "Train · NID Draft-Only",
    shortLabel: "Train · Draft",
    badgeClasses: "bg-[#FEF6E6]/80 text-[#8A5106] border-[#C97A10]/50",
    dotClass: "bg-[#C97A10]",
    Icon: TrainFront,
    draftOnly: true,
  },
  coupon: {
    label: "Coupon · Draft-Only",
    shortLabel: "Coupon",
    badgeClasses: "bg-[#F2EFE9] text-[#4B5563] border-[#E5E0D6]",
    dotClass: "bg-[#667085]",
    Icon: Tag,
    draftOnly: true,
  },
  voucher: {
    label: "Voucher · Draft-Only",
    shortLabel: "Voucher",
    badgeClasses: "bg-[#F2EFE9] text-[#4B5563] border-[#E5E0D6]",
    dotClass: "bg-[#667085]",
    Icon: Gift,
    draftOnly: true,
  },
};

export function getCategoryLabel(category: CategoryFilterKey): string {
  return CATEGORY_META[category]?.label ?? category;
}

export function CategoryPill({
  category,
  active = false,
  count,
  onClick,
  size = "md",
  className = "",
}: CategoryPillProps) {
  const meta = CATEGORY_META[category] ?? CATEGORY_META.all;
  const Icon = meta.draftOnly ? Lock : meta.Icon;

  if (onClick) {
    const activeClasses = active
      ? "bg-[#162040] text-white border-[#162040] shadow-xs"
      : meta.draftOnly
        ? "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/50 hover:bg-[#FCECC9]"
        : "bg-white text-[#162040] border-[#E5E0D6] hover:bg-[#F2EFE9]";

    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`inline-flex shrink-0 items-center gap-2 rounded-full border font-medium transition-colors whitespace-nowrap cursor-pointer ${
          size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
        } ${activeClasses} ${className}`}
      >
        {!active && !meta.draftOnly && category !== "all" ? (
          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
        ) : (
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{meta.label}</span>
        {typeof count === "number" && (
          <span
            className={`font-mono text-xs tabular-nums ${
              active ? "text-white/80" : "text-[#667085]"
            }`}
          >
            ({count})
          </span>
        )}
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
      } ${meta.badgeClasses} ${className}`}
    >
      <Icon className={size === "sm" ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export default CategoryPill;
