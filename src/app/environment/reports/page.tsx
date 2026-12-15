import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { EnvironmentReports } from "@/components/environment/EnvironmentReports";
import { getCurrentUser } from "@/lib/data";
import { memberReportLinks, memberReportsPath } from "@/lib/member-reports";

export const metadata = { title: "環境レポート" };

export default async function MemberReportsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (user?.is_anonymous !== false) redirect("/reports");

  const { articleQuery, dashboard } = memberReportLinks(await searchParams);
  return (
    <AppShell activeHref={memberReportsPath} navigationPrefetch={false}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold">環境レポート</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            SV Match Logの実戦データをもとに、最新環境の傾向やおすすめデッキを解説します。
          </p>
        </div>
        <EnvironmentReports articleQuery={articleQuery} />
        {dashboard && <Link prefetch={false} href={dashboard} className="inline-flex min-h-11 items-center text-sm font-semibold underline">
          絞り込んだ条件で環境データに戻る
        </Link>}
      </div>
    </AppShell>
  );
}
