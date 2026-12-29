import { ChevronDown, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DeckSuggestionForm } from "@/components/decks/DeckSuggestionForm";
import { MyDecks } from "@/components/decks/MyDecks";
import { getActiveArchetypes } from "@/lib/data";
import { getMemberDeckState } from "@/lib/member-decks-server";

export default async function DecksPage() {
  const [archetypes, initial] = await Promise.all([getActiveArchetypes(), getMemberDeckState()]);
  const decks = archetypes.map(({ id, name, class_name }) => ({ id, name, class_name }));
  return (
    <AppShell>
      <div className="grid gap-4">
        <h1 className="text-2xl font-bold text-ink">デッキ管理</h1>
        <MyDecks initial={initial} decks={decks}>
          <details className="group/suggestion rounded-lg border border-slate-200 bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-ink hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-700 [&::-webkit-details-marker]:hidden">
              <Plus size={18} className="shrink-0" aria-hidden="true" />
              <h2 className="min-w-0 flex-1 font-bold">デッキ候補を申請</h2>
              <ChevronDown size={18} className="shrink-0 group-open/suggestion:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-slate-200 p-3 sm:p-4">
              <p className="mb-3 text-sm text-muted">標準デッキにないデッキを提案できます。自分用の構築はデッキ名から登録してください。</p>
              <DeckSuggestionForm />
            </div>
          </details>
        </MyDecks>
      </div>
    </AppShell>
  );
}
