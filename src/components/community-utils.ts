import type { CommunityTopic } from "@/lib/types";

export function topicBadgeStyle(topic: CommunityTopic): { label: string; classes: string } {
  switch (topic) {
    case "food":
      return { label: "Food Rescue", classes: "bg-[#E9F7F1] text-[#0B7A57]" };
    case "bus":
      return { label: "Intercity Bus", classes: "bg-[#FEF6E6] text-[#8A5106]" };
    case "events":
      return { label: "Event Passes", classes: "bg-[#162040]/10 text-[#162040]" };
    case "feedback":
      return { label: "Policy & Reviews", classes: "bg-[#FEF6E6] text-[#8A5106]" };
    default:
      return { label: "General", classes: "bg-[#F2EFE9] text-[#4B5563]" };
  }
}
