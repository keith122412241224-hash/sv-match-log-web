import { ExternalLink } from "lucide-react";

const handle = "yuki_swb";

export function ReportXLink() {
  return (
    <aside aria-label="レポートの感想・リクエスト"
      className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-5">
      <div>
        <p className="text-balance font-bold">次はどのデッキが気になりますか？</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          感想やリクエストは<span className="whitespace-nowrap">X（@{handle}）へ。</span>
        </p>
      </div>
      <a href={`https://x.com/${handle}`} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
        ゆっきーのXを見る
        <ExternalLink size={16} aria-hidden="true" />
        <span className="sr-only">（別タブで開く）</span>
      </a>
    </aside>
  );
}
