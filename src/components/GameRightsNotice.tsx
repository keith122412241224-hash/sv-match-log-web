import Link from "next/link";

export function GameRightsNotice() {
  return (
    <div className="mx-auto mt-4 max-w-4xl space-y-2 border-t border-slate-200 pt-4 text-left text-sm leading-6 text-slate-600 [overflow-wrap:anywhere]">
      <p>
        <span className="font-semibold text-ink">ゲーム・大会画像 © Cygames, Inc.</span>{" "}
        チームロゴは各チームに帰属します。『Shadowverse: Worlds Beyond』およびそのロゴはCygamesの商標です。
      </p>
      <p>
        本ウェブサイト/アプリケーションは、Cygamesと提携関係にあるものでも、Cygamesが推薦するものでも、スポンサーとなっているものでも、個別に承認したものでもありません。Cygamesは本サイト/アプリケーションの運営または内容について責任を負うものではありません。Cygamesの商標およびその他の知的財産の利用は、
        <a className="underline underline-offset-2 hover:text-ink" href="https://shadowverse-wb.com/ja/guideline/">Cygamesのファンキット利用規約</a>に従う必要があります。Cygamesについて詳しくは、同社ウェブサイト（
        <a className="underline underline-offset-2 hover:text-ink" href="https://www.cygames.co.jp/">https://www.cygames.co.jp/</a>）をご覧ください。
      </p>
      <p>
        <strong className="block text-ink">権利者・代理人の方へ</strong>
        掲載内容の削除・修正をご希望の場合は、対象ページのURL、該当箇所、ご希望の対応を
        <Link className="inline-block underline underline-offset-2 hover:text-ink" href="/privacy#contact">お問い合わせ窓口</Link>
        までお知らせください。SV Match Logの運営者が内容を確認し、必要に応じて速やかに削除・修正します。
      </p>
    </div>
  );
}
