import { isOtherDeck } from "@/lib/other-decks";
import type { DisplayPublication } from "./publication";

// Two catalog IDs for the same display name coexist in the saved report.
// Hide only this known legacy row in the Tier table, without combining results.
const CURRENT_RALLY_SWORD_ID = "45ac59ea-037c-4b2f-8334-9bdd3839f4c3";
const LEGACY_RALLY_SWORD_ID = "5fa97cd2-2607-4d66-bfb2-d8db0cd85914";

type Payload = DisplayPublication["payload"];
export function displayTierRows(decks: Payload["evaluation"]["decks"], names: Map<string, Payload["snapshot"]["decks"][number]>) {
  const assessments = new Map(decks.map(d => [d.deckId, d]));
  const ranked = [...decks].filter(d => names.has(d.deckId) && !isOtherDeck(names.get(d.deckId)?.name)).sort((a, b) =>
    (a.tier ?? 6) - (b.tier ?? 6) ||
    (names.get(b.deckId)?.encounterRate ?? 0) - (names.get(a.deckId)?.encounterRate ?? 0));
  const currentRallySword = names.get(CURRENT_RALLY_SWORD_ID);
  const legacyRallySword = names.get(LEGACY_RALLY_SWORD_ID);
  const hideLegacyRallySword = currentRallySword !== undefined && legacyRallySword !== undefined &&
    currentRallySword.name === legacyRallySword.name && currentRallySword.className === legacyRallySword.className &&
    assessments.has(CURRENT_RALLY_SWORD_ID) && assessments.get(LEGACY_RALLY_SWORD_ID)?.tier === null;
  const tierRows = hideLegacyRallySword ? ranked.filter(d => d.deckId !== LEGACY_RALLY_SWORD_ID) : ranked;
  return { ranked, tierRows };
}
