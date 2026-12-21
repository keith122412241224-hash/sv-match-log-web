import { ScheduledGuestApp } from "@/components/guest/ScheduledGuestApp";
import { getActiveArchetypes, getEnvironments } from "@/lib/data";

export default async function GuestPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [archetypes, environments, params] = await Promise.all([getActiveArchetypes(), getEnvironments(), searchParams]);
  return <ScheduledGuestApp archetypes={archetypes} environments={environments} serverNow={Date.now()}
    initialTab={params.tab === "input" ? "input" : "home"} />;
}
