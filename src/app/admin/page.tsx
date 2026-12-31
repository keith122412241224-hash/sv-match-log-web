import Link from "next/link";
import { AdminPageLayout } from "@/components/AppHeader";
import { redirect } from "next/navigation";
import { AdminEnvironmentTable } from "@/components/admin/AdminEnvironmentTable";
import { AdminArchetypeTable } from "@/components/admin/AdminArchetypeTable";
import { CreateEnvironmentForm } from "@/components/admin/CreateEnvironmentForm";
import { CreateArchetypeForm } from "@/components/admin/CreateArchetypeForm";
import { SuggestionsPanel } from "@/components/admin/SuggestionsPanel";
import { ChartColumn, ChevronDown, Plus } from "lucide-react";
import { AdminHome } from "@/components/admin/AdminHome";
import { AdminDeckSearch } from "@/components/admin/AdminDeckSearch";
import { getAdminNavigation } from "@/lib/admin-navigation";
import { suggestionWritesEnabled } from "@/lib/suggestion-decision";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";
import { getAdminArchetypes, getDeckSuggestionsForAdmin, getEnvironments, getIsAdmin } from "@/lib/data";

export const metadata = { title: "管理画面", robots: { index: false, follow: false } };

const noticeMessages: Record<string, string> = {
  create_failed: "標準デッキを追加できませんでした。",
  environment_create_failed: "環境を追加できませんでした。",
  batch_update_failed: "標準デッキを一括更新できませんでした。",
  environments_update_failed: "環境を一括更新できませんでした。",
  created: "標準デッキを追加しました。",
  updated: "標準デッキを更新しました。",
  batch_updated: "標準デッキを一括更新しました。",
  environment_created: "環境を追加しました。",
  environments_updated: "環境を一括更新しました。",
  environment_deleted: "環境を削除しました。",
  environment_delete_failed: "この環境は戦績で使用されているため削除できません。",
  deactivated: "標準デッキを無効化しました。",
  suggestion_updated: "候補の状態を更新しました。",
  suggestion_approved: "候補を標準デッキとして採用しました。"
};

const errorNoticeKeys = new Set([
  "create_failed",
  "update_failed",
  "batch_update_failed",
  "deactivate_failed",
  "environment_create_failed",
  "environments_update_failed",
  "environment_delete_failed",
  "suggestion_update_failed",
  "suggestion_approve_failed",
  "suggestion_status_after_approve_failed"
]);

export default async function AdminPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const isAdmin = await getIsAdmin();

  if (!isAdmin) {
    redirect("/");
  }

  const raw = await searchParams;
  const read = (key: string) => typeof raw[key] === "string" ? raw[key] : undefined;
  const params = { section: read("section"), deckSection: read("deckSection"), notice: read("notice"),
    error: read("error"), q: read("q"), class: read("class"), active: read("active") };
  const { section, deckSection } = getAdminNavigation(params);
  const [archetypes, suggestions, environments] = await Promise.all([
    section === "tools" || (section === "decks" && deckSection === "list") ? getAdminArchetypes() : [],
    section === "tools" || (section === "decks" && deckSection === "suggestions") ? getDeckSuggestionsForAdmin() : [],
    section === "decks" ? [] : getEnvironments()
  ]);
  const now = Date.now();
  const query = (params.q ?? "").trim().normalize("NFKC").toLowerCase();
  const classFilter = SHADOWVERSE_CLASSES.find(name => name === params.class) ?? "";
  const activeFilter = params.active === "active" || params.active === "inactive" ? params.active : "";
  const noticeKey = params.notice ?? "";
  const isErrorNotice = errorNoticeKeys.has(noticeKey);
  const notice = Object.hasOwn(noticeMessages, noticeKey) ? noticeMessages[noticeKey] : isErrorNotice ? "処理に失敗しました。" : null;
  const filtered = archetypes.filter(deck =>
    (!query || deck.name.normalize("NFKC").toLowerCase().includes(query)) &&
    (!classFilter || deck.class_name === classFilter) &&
    (!activeFilter || deck.is_active === (activeFilter === "active"))
  );
  const tab = "inline-flex min-h-11 items-center justify-center rounded-md px-1.5 text-center text-xs font-semibold text-muted hover:bg-slate-100 aria-[current=page]:bg-ink aria-[current=page]:text-white sm:px-5 sm:text-sm";

  return (
    <AdminPageLayout className="min-h-screen bg-surface px-3 py-4 text-ink sm:px-5 sm:py-6">
      <div className="mx-auto grid max-w-6xl gap-4">
        <header className="grid items-center gap-3 sm:flex sm:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-bold sm:text-2xl">管理画面</h1>
            <Link href="/admin/usage" prefetch={false}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-emerald-800 hover:bg-emerald-50">
              <ChartColumn size={18} aria-hidden="true" />利用状況
            </Link>
          </div>
          <nav aria-label="管理機能" className="grid grid-cols-[1fr_1fr_1.3fr] gap-1 rounded-lg border border-slate-200 bg-white p-1 sm:flex">
            {([["tools", "管理ホーム"], ["environments", "環境管理"], ["decks", "標準デッキ管理"]] as const).map(([value, label]) =>
              <Link key={value} href={`/admin?section=${value}`} prefetch={false} aria-current={section === value ? "page" : undefined} className={tab}>{label}</Link>)}
          </nav>
        </header>
        {notice && <div role={isErrorNotice ? "alert" : "status"} className={"rounded-lg border p-3 text-sm font-semibold [overflow-wrap:anywhere] " + (isErrorNotice
          ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900")}>
          {notice}
          {isErrorNotice && params.error && <span className="mt-1 block text-sm font-medium">{params.error}</span>}
        </div>}

        {section === "tools" && <AdminHome environments={environments} now={now} active={archetypes.filter(d => d.is_active).length}
          total={archetypes.length} pending={suggestions.filter(s => s.status === "pending").length} />}

        {section === "environments" && <section className="grid gap-3">
          <details open={noticeKey === "environment_create_failed"} className="group rounded-lg border border-slate-200 bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm font-bold text-emerald-800">
              <Plus size={18} aria-hidden="true" />環境を追加する
              <ChevronDown className="ml-auto group-open:rotate-180" size={18} aria-hidden="true" />
            </summary>
            <div className="border-t border-slate-200 p-4"><CreateEnvironmentForm /></div>
          </details>
          <h2 className="font-bold">環境一覧 <span className="ml-1 text-sm font-medium text-muted">全{environments.length}件</span></h2>
          <AdminEnvironmentTable environments={environments} serverNow={now} />
        </section>}

        {section === "decks" && <>
          <nav aria-label="標準デッキ管理" className="grid grid-cols-3 gap-1 border-b border-slate-200 sm:flex">
            {([["list", "一覧・更新"], ["create", "新規追加"], ["suggestions", "候補承認"]] as const).map(([value, label]) =>
              <Link key={value} href={`/admin?section=decks&deckSection=${value}`} prefetch={false} aria-current={deckSection === value ? "page" : undefined}
                className="inline-flex min-h-11 items-center justify-center border-b-2 border-transparent px-1 text-sm font-semibold text-muted hover:bg-slate-100 aria-[current=page]:border-emerald-700 aria-[current=page]:text-emerald-800 sm:px-5">{label}</Link>)}
          </nav>
          {deckSection === "create" && <section>
            <h2 className="mb-3 font-bold">標準デッキの追加</h2>
            <CreateArchetypeForm />
          </section>}
          {deckSection === "suggestions" && <SuggestionsPanel suggestions={suggestions} paused={!suggestionWritesEnabled()} />}
          {deckSection === "list" && <>
            <AdminDeckSearch key={JSON.stringify([params.q, classFilter, activeFilter])} query={params.q ?? ""} classFilter={classFilter}
              active={activeFilter} count={filtered.length} total={archetypes.length} />
            <AdminArchetypeTable key={JSON.stringify([query, classFilter, activeFilter])} archetypes={filtered} />
          </>}
        </>}
      </div>
    </AdminPageLayout>
  );
}
