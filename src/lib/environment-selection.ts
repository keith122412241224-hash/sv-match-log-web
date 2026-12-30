import { timestampMicros } from "@/lib/postgres-timestamp";
import { isEnvironmentInputEnabled, nextEnvironmentInputBoundary } from "@/lib/environment-input";
import { getMostRecentlyCreatedId } from "@/lib/utils";
import type { Environment } from "@/types/database";

// Preserve explicit history views; only the default follows the input window.
export function selectInitialEnvironmentId(environments: Pick<Environment, "id" | "created_at" | "allow_match_input" | "match_input_start_at" | "match_input_end_at">[], requestedId?: string, now = Date.now()): string {
  if (requestedId && environments.some(environment => environment.id === requestedId)) return requestedId;

  const available = environments.filter(environment => isEnvironmentInputEnabled(environment, now));
  return getMostRecentlyCreatedId(available.length ? available : environments);
}

// Match current_public_environment_tiers. A live output can never default to
// history, even when all environments are closed or a new one has no edition.
export function selectLiveEnvironment(environments: Environment[], now = Date.now()) {
  const candidates = environments.filter(e => e.allow_match_input).sort((a, b) =>
    Date.parse(b.created_at) - Date.parse(a.created_at)
      || (a.created_at === b.created_at ? 0 : Number(timestampMicros(b.created_at) - timestampMicros(a.created_at)))
      || (b.start_date ?? "").localeCompare(a.start_date ?? "") || a.id.localeCompare(b.id));
  const index = candidates.findIndex(e => isEnvironmentInputEnabled(e, now));
  if (index < 0) return null;

  // Only the chosen environment's end or a higher-priority opening can replace it.
  return { id: candidates[index].id, expiresAt: nextEnvironmentInputBoundary(candidates.slice(0, index + 1), now) };
}
