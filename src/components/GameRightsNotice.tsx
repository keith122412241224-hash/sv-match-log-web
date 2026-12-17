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
    </div>
  );
}
