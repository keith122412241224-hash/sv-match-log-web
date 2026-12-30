"use client";

import { GuestApp, type GuestTab } from "@/components/guest/GuestApp";
import { useScheduledEnvironments } from "@/components/matches/useScheduledEnvironments";
import type { DeckArchetype, Environment } from "@/types/database";

export function ScheduledGuestApp({ archetypes, environments, serverNow, initialTab }: {
  archetypes: DeckArchetype[];
  environments: Environment[];
  serverNow: number;
  initialTab?: GuestTab;
}) {
  const enabled = useScheduledEnvironments(environments, serverNow);
  return <GuestApp initialTab={initialTab} archetypes={archetypes} environments={enabled} allEnvironments={environments}
    matrixDate={new Date(serverNow).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })} />;
}
