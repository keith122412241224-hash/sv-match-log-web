import { ScheduledGuestApp } from "@/components/guest/ScheduledGuestApp";
import { getActiveArchetypes, getEnvironments } from "@/lib/data";

export default async function GuestPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const [archetypes, environments, params] = await Promise.all([getActiveArchetypes(), getEnvironments(), searchParams]);
  const { tab } = params;
  return <ScheduledGuestApp archetypes={archetypes} environments={environments} serverNow={Date.now()}
    initialTab={tab === "input" || tab === "analysis" || tab === "matrix" ? tab : "home"} />;
}
