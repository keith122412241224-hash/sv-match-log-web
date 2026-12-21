"use client";

import { GuestApp } from "@/components/guest/GuestApp";
import { useScheduledEnvironments } from "@/components/matches/useScheduledEnvironments";
import type { DeckArchetype, Environment } from "@/types/database";

export function ScheduledGuestApp({ archetypes, environments, serverNow, initialTab }: {
  archetypes: DeckArchetype[];
  environments: Environment[];
  serverNow: number;
  initialTab?: "home" | "input";
}) {
  const enabled = useScheduledEnvironments(environments, serverNow);
  return <GuestApp initialTab={initialTab} archetypes={archetypes} environments={enabled} allEnvironments={environments} />;
}
