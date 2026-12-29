import type { Deck, DeckArchetype, Environment, Match } from "@/types/database";
import type { MemberDeckState } from "@/lib/member-decks";

export type MatchEditData = {
  memberDecks?: MemberDeckState;
  match: Match & { my_build_id?: string | null };
  decks: Deck[];
  archetypes: DeckArchetype[];
  environments: Environment[];
};

export type MatchMutationResult = { ok: boolean; message?: string };
