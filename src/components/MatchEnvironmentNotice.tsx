"use client";

export function MatchEnvironmentNotice({ title, empty = false, resource = "環境" }: {
  title: string;
  empty?: boolean;
  resource?: "環境" | "デッキ";
}) {
  return (
    <div className="grid justify-items-start gap-4">
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      {empty ? <p className="text-sm text-muted">環境がまだありません。管理者が環境を登録すると利用できます。</p> : (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {resource}一覧を取得できませんでした。時間をおいて再度お試しください。
        </p>
      )}
      <button type="button" className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-ink"
        onClick={() => window.location.reload()}>再読み込み</button>
    </div>
  );
}
