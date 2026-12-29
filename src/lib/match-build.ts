import type { MemberDeckState } from "@/lib/member-decks";
import type { MatchEditData } from "@/lib/match-edit";

export function matchBuildChoice(
  state: MemberDeckState,
  deckId: string,
  draft: string | undefined,
  original?: Pick<MatchEditData["match"], "my_archetype_id" | "my_build_id">
) {
  // Past matches never inherit today's choice. Their own archived build
  // stays selectable while edits to other fields are being made.
  const recorded = original?.my_archetype_id === deckId ? original.my_build_id : null;
  const options = state.builds.filter(row => row.archetype_id === deckId && (!row.archived || row.id === recorded));
  const requested = draft ?? (original ? recorded : state.active[deckId]);
  const selected = options.find(row => row.id === requested);
  return { options, value: selected?.id ?? "", missing: Boolean(recorded && !options.some(row => row.id === recorded)) };
}

export function matchBuildLabel(state: MemberDeckState | undefined, buildId: string | null) {
  if (!buildId) return "";
  return "（" + (state?.builds.find(row => row.id === buildId)?.name ?? "構築指定あり") + "）";
}
