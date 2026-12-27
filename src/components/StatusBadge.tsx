import React from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  FileEdit,
  Lock,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";

export interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

interface StatusStyle {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const STATUS_MAP: Record<string, StatusStyle> = {
  // Listing & SaleUnit statuses
  published: {
    label: "Live",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },
  available: {
    label: "Available",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },
  held: {
    label: "Held",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/35",
    Icon: Clock,
  },
  sold: {
    label: "Sold",
    classes: "bg-[#162040] text-white border-[#162040]",
    Icon: Lock,
  },
  unavailable: {
    label: "Unavailable",
    classes: "bg-[#F2EFE9] text-[#667085] border-[#E5E0D6]",
    Icon: Ban,
  },
  draft: {
    label: "Draft-Only",
    classes: "bg-[#F2EFE9] text-[#8A5106] border-[#C97A10]/45",
    Icon: FileEdit,
  },
  pending_review: {
    label: "Pending Review",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/40",
    Icon: Clock,
  },
  pending: {
    label: "Pending",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/40",
    Icon: Clock,
  },
  approved: {
    label: "Verified",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: ShieldCheck,
  },
  rejected: {
    label: "Rejected",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]/35",
    Icon: XCircle,
  },
  expired: {
    label: "Expired",
    classes: "bg-[#F2EFE9] text-[#667085] border-[#E5E0D6]",
    Icon: Clock,
  },
  withdrawn: {
    label: "Withdrawn",
    classes: "bg-[#F2EFE9] text-[#4B5563] border-[#E5E0D6]",
    Icon: Ban,
  },

  // Order statuses (SRS terminology: Payment Verified)
  confirmed: {
    label: "Payment Verified",
    classes: "bg-[#162040] text-white border-[#162040]",
    Icon: ShieldCheck,
  },
  fulfilled: {
    label: "Fulfilled",
    classes: "bg-[#0B7A57] text-white border-[#0B7A57]",
    Icon: CheckCircle2,
  },
  missed: {
    label: "Missed",
    classes: "bg-white text-[#B9282E] border-[#E6484D]",
    Icon: AlertTriangle,
  },
  declined: {
    label: "Declined",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]/40",
    Icon: XCircle,
  },
  voided: {
    label: "Voided",
    classes: "bg-[#F2EFE9] text-[#4B5563] border-[#E5E0D6]",
    Icon: Ban,
  },
  cancelled: {
    label: "Cancelled",
    classes: "bg-[#F2EFE9] text-[#667085] border-[#E5E0D6]",
    Icon: XCircle,
  },

  // Payment & Refund dispositions
  applied: {
    label: "Payment Applied",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },
  succeeded: {
    label: "Succeeded",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },
  failed: {
    label: "Failed",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]/35",
    Icon: XCircle,
  },
  refund_review: {
    label: "Refund Review",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/45",
    Icon: AlertTriangle,
  },
  ignored_replay: {
    label: "Idempotent Replay",
    classes: "bg-[#F2EFE9] text-[#162040] border-[#E5E0D6]",
    Icon: ShieldCheck,
  },
  resolved: {
    label: "Resolved",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },

  // Exception & Moderation statuses
  open_blocking: {
    label: "Blocking Exception",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]",
    Icon: ShieldAlert,
  },
  resolved_allow_fulfilment: {
    label: "Exception Cleared",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },
  resolved_cancelled: {
    label: "Exception Cancelled",
    classes: "bg-[#F2EFE9] text-[#4B5563] border-[#E5E0D6]",
    Icon: Ban,
  },
  open: {
    label: "Open",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]/35",
    Icon: AlertOctagon,
  },
  reviewing: {
    label: "In Review",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/40",
    Icon: Clock,
  },
  resolved_upheld: {
    label: "Upheld",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]/40",
    Icon: ShieldAlert,
  },
  dismissed: {
    label: "Dismissed",
    classes: "bg-[#F2EFE9] text-[#667085] border-[#E5E0D6]",
    Icon: XCircle,
  },

  // Custody & Special domain states
  pending_handover: {
    label: "Pending Handover",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/45",
    Icon: Clock,
  },
  sealed_fulfilled: {
    label: "Custody Sealed",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/30",
    Icon: ShieldCheck,
  },
  verified_transfer: {
    label: "Admin Verified Transfer",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: ShieldCheck,
  },
  nid_draft_only: {
    label: "Draft-Only · NID Blocked",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/45",
    Icon: Lock,
  },

  // Account statuses
  active: {
    label: "Active",
    classes: "bg-[#E9F7F1] text-[#0B7A57] border-[#0B7A57]/25",
    Icon: CheckCircle2,
  },
  suspended: {
    label: "Suspended",
    classes: "bg-[#FEF6E6] text-[#8A5106] border-[#C97A10]/45",
    Icon: AlertTriangle,
  },
  blocked: {
    label: "Blocked",
    classes: "bg-[#FDECEC] text-[#B9282E] border-[#E6484D]/40",
    Icon: Ban,
  },
};

export function StatusBadge({
  status,
  label,
  size = "sm",
  className = "",
}: StatusBadgeProps) {
  const key = status.toLowerCase();
  const config: StatusStyle = STATUS_MAP[key] ?? {
    label: status.replace(/_/g, " "),
    classes: "bg-[#F2EFE9] text-[#162040] border-[#E5E0D6]",
    Icon: Clock,
  };
  const { Icon } = config;
  const sizeClasses =
    size === "md"
      ? "px-3 py-1 text-xs gap-1.5"
      : "px-2.5 py-0.5 text-[11px] gap-1";
  const iconSize = size === "md" ? "h-3.5 w-3.5" : "h-3 w-3";

  return (
    <span
      className={`inline-flex items-center rounded-md border font-medium leading-tight tracking-tight whitespace-nowrap ${sizeClasses} ${config.classes} ${className}`}
    >
      <Icon className={`${iconSize} shrink-0`} />
      <span>{label ?? config.label}</span>
    </span>
  );
}

export default StatusBadge;
