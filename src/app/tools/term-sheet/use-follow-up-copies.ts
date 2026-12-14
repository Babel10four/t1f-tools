import { useRef } from "react";
import { trackFollowUp, type FollowUpType } from "@/lib/analytics/sales-engagement";

// The preview outlives changes of option and draft, but not a new generation.
export function useFollowUpCopies() {
  const copied = useRef(false);
  return (objective: FollowUpType) => {
    trackFollowUp(objective, !copied.current);
    copied.current = true;
  };
}
