import { MatchEnvironmentNotice } from "@/components/MatchEnvironmentNotice";
import { getMemberDeckState } from "@/lib/member-decks-server";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { ScheduledMatchForm } from "@/components/matches/ScheduledMatchForm";
import { getActiveArchetypes, getCurrentUser, getDecks, getEnvironments } from "@/lib/data";


export default async function MatchesPage({
  searchParams
}: {
  searchParams: Promise<{ saved?: string; error?: string; deck?: string }>;
}) {
  const [decks, archetypes, allEnvironments, params, user, memberDecks] = await Promise.all([
    getDecks(),
    getActiveArchetypes(),
    getEnvironments("strict"),
    searchParams,
    getCurrentUser(),
    getMemberDeckState(false)
  ]);
  if (!allEnvironments) {
    return <AppShell navigationPrefetch={false}><MatchEnvironmentNotice title="戦績入力" /></AppShell>;
  }
  const selectedDeck = archetypes.find(deck => deck.id === params.deck)?.id;
  const serverNow = Date.now();
  const hasDecks = decks.length > 0 || archetypes.length > 0;
  const hasEnvironments = allEnvironments.length > 0;

  return (
    <AppShell>
      <div className="grid gap-6">
        <section>
          <h1 className="text-2xl font-bold text-ink">戦績入力</h1>
        </section>

        {!hasDecks ? (
          <EmptyState
            title="標準デッキがまだありません"
            description="管理者が標準デッキを登録すると、戦績入力を始められます。一覧にないデッキはデッキ管理から候補申請してください。"
            href="/decks"
            action="デッキ管理へ"
          />
        ) : !hasEnvironments ? (
          <EmptyState
            title="環境がまだありません"
            description="戦績を正しく集計するため、環境なしでは入力できません。管理者が管理画面から環境を作成してください。"
            href="/admin"
            action="管理画面へ"
          />
        ) : (
          <ScheduledMatchForm
            key={user?.id + ":" + (selectedDeck ?? "")}
            defaultDeckId={selectedDeck}
            memberDecks={memberDecks}
            userId={user?.id}
            archetypes={archetypes}
            decks={decks}
            environments={allEnvironments}
            serverNow={serverNow}
            error={params.error}
            saved={params.saved === "1"}
          />
        )}
      </div>
    </AppShell>
  );
}
