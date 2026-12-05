# 最新Tier表・最新環境データの公開手順

対象ブランチは `feat/public-environment-seo`、開発開始時の main は `ebc0e64cdeec22cff2b66ac7a76ecf3d0c792d7c`。以下の本番操作はそれぞれ承認後に行う。

## 掲載内容と更新

| URL | 公開項目 | 更新契機 |
| --- | --- | --- |
| `/` | 既存の遭遇率TOP3、Tier表。最新データと戦績管理へのリンク | 従来の公開RPC・入力可能環境の選択・キャッシュ |
| `/tier` | 公開版の対象環境、Tier 1〜5、デッキ名とクラス、集計期間、公開日時。Tierの読み方と評価の限界 | トップと同じTierテーブル・引数なしRPC。会員公開・差し替え・停止を次のリクエストに反映 |
| `/meta` | 対象環境、遭遇率と勝率の各上位5件までのデッキ名・割合、総対戦数、集計期間、更新日時、掲載条件 | 引数なしの専用RPC。環境と有効な開始・終了時刻を確認し、同じ期間は5分間キャッシュ |

勝率の掲載基準はデッキが登場した登録戦績10戦以上。ミラーは掲載条件で1戦、勝率では両視点で1勝1敗となる。遭遇率の分母には未分類の相手も含む。両ランキングとも共通デッキIDで集計し、勝率同率時は登録戦績数、さらに並ぶ場合はIDで決める。遭遇率同率時はID順。全ランクを対象に、進行中は30分単位の締めから168時間、終了済みは環境全期間とし、環境開始との共通部分だけを使う。終了時刻は含めない。

一般公開の追加条件には先行の環境統計で使用していた登録者3人の基準を採用した。期間全体が3人未満なら環境名だけを返す。各表は会員画面の順位を決めてから、3人未満の順位以降を伏せる。このため5件未満になることがある。キャッシュにも公開用の値だけを保存する。既存TOP3には従来の掲載条件が適用される。両RPCの5分キャッシュは独立しているため、期間内の追加・修正直後はそれぞれの更新日時を確認する。

新しいRPCの応答にはID、登録者数、個別戦績、対面表、下書き、評価理由を含めない。会員集計RPCの署名・権限と既存テーブルのRLSは従来通り。Tier表・両ランキングはサーバーが取得してHTMLに描画する。

## 変更ファイル

| 範囲 | ファイル |
| --- | --- |
| トップ・SEO | `src/app/page.tsx`、`src/app/layout.tsx`、`src/app/sitemap.ts`、`src/lib/public-page-metadata.ts` |
| 公開ページ・共通UI | `src/app/tier/page.tsx`、`src/app/meta/page.tsx`、`src/components/environment/PublicEnvironmentPage.tsx`、`src/components/environment/PublicTierCard.tsx` |
| 公開集計・管理者の確認文 | `src/lib/public-meta.ts`、`supabase/migrations/20261205051143_public_meta_rankings.sql`、`src/components/environment-review/MemberReleaseControls.tsx` |
| 結果・操作手順 | `docs/public-environment-seo-release.md` |
| 集計・SEO・マイグレーション試験 | `tests/public-encounters.integration.cjs`、`tests/public-seo.test.cjs`、`tests/baseline-layout.test.cjs` |
| 既存機能の履歴比較 | `tests/analysis-summary.test.cjs`、`tests/theme-projection.test.cjs`、`tests/theme-source.cjs`、`tests/public-seo-scope.cjs`、`tests/fixtures/public-seo-hashes.json` |

既存の `src/app/robots.ts` は両公開ページをクロール可能とし、管理・APIの禁止設定も満たすため、HTTP応答を検証した。ルートレイアウトからトップ専用canonicalを取り除き、ガイド、プライバシー、規約の自己参照canonicalと、ログインへのトップcanonical継承解消を実際のHTMLで確認した。

## ローカルでの照合結果

WindowsのEdgeとWSL2の専用PostgreSQL・GoTrue・PostgRESTを使った。34件のマイグレーションとローカルAPIの応答をE-03で照合した。本番データは使用していない。

| 順位 | 遭遇率 | 勝率 |
| --- | --- | --- |
| 1 | 守護ビショップ 29.3% | ミッドレンジロイヤル 68.4% |
| 2 | コンボエルフ 27.6% | 進化ナイトメア 64.9% |
| 3 | スペルウィッチ 27.6% | ランプドラゴン 64.1% |
| 4 | ミッドレンジロイヤル 5.2% | 守護ビショップ 42.5% |
| 5 | ランプドラゴン 5.2% | スペルウィッチ 42.3% |

表は3人・174戦の合成結果。遭遇率の先頭3件は従来RPCのデッキ名・返却数値と完全一致。両TOP5は、会員v4応答を実際の画面用関数に渡した結果と、全10枠の順序・小数1桁の表示値が一致した。PostgreSQLのJSON数値表現とJavaScriptでの再計算には小数末尾で1兆分の1ポイント未満の差がある。別のPGlite fixtureでは全17ランク、ミラー、未分類、同率、開始時刻の直前・ちょうど、締め時刻ちょうど、別環境、取得失敗、キャッシュ期限を照合した。

専用の実DBでは、3人が登録したミラー9戦で勝率非掲載、10戦で50%の掲載に切り替わった。環境を閉じると元の入力可能環境に戻ることと、キャッシュ失効直後の同時12要求が同じ更新日時・内容を返すことを確認した。

公開トップ・Tier・環境データ・会員環境画面について、幅1365px／390px、ライト／ダークの16画面をEdgeで確認した。横方向のはみ出しと未捕捉のJavaScriptエラーは0件。未ログイン・ゲスト・合成一般会員・管理者で公開ページ、会員API、管理画面のアクセスを確認した。匿名セッションJWTに対する会員RPCの拒否もSQL試験に含む。公開版を差し替えると両方のTier表に反映され、停止するとどちらも準備中になった。RPCの503時に直前の順位が表示されないことも確認した。

### 試験件数と未検証事項

| 試験 | 結果 |
| --- | --- |
| E-03標準、WSL2 Node 24 | 124ファイル・656/656合格 |
| E-03統合、PGlite 0.5.8 | 32ファイル・91/91合格 |
| E-03統合、ネイティブPostgreSQL／Supabase | 4ファイル・5/5合格。現行34件・旧版5件／6件／7件のマイグレーションを試験ごとに復元 |
| E-03安全性 | 19/19合格 |
| TypeScript・全体Lint・本番用ビルド | すべて終了コード0。Lintのエラー・警告0 |
| Edge画面 | 4画面 × 2幅 × 2テーマの16/16。アクセス4区分と公開変更・失敗応答も確認 |

最終の標準・統合は失敗・スキップ・中断・TODOがすべて0件。Windowsの最初のCRLFチェックアウトでは既存の履歴ハッシュ比較が49件失敗し、LF専用コピーで当時の標準654件がすべて合格した。追加したSEOテスト2件を含む最終件数は上表のWSL2結果。最初の統合では簡略fixtureから会員側に必要なスキーマ権限まで除いていたため、fixtureを修正して全件再実行した。

既定の開発・統合ポートが使用中だったため、画面試験にはAPI 59421の専用スタック、統合には専用コピーでAPI 60421／61421／62421と各直後のDBポートを使った。統合用コピーの変更はローカル接続先の定数だけで、テスト条件、履歴・所有確認、loopback制限を維持した。自身の試験スタックは終了し、手順書に従って名前付きボリュームを保持した。

スマホの確認はEdgeの390px幅。本番環境、スマホ実機、Googleによる実クロール・インデックス登録・検索流入、AdSenseやAnalyticsへの実送信は未検証。所有権確認とAdSenseはローカルHTMLのタグ、Analyticsは既存設定と回帰試験で確認した。

### 表示時間とDB呼び出し

同じWindows端末、同じ174戦、ローカルの本番用ビルド、ウォームアップ後各15リクエスト。計測区間はHTTPリクエスト開始からHTML本文の受信完了まで。呼び出し回数はサーバーとPostgREST間で計数した。

| ページ | DB API呼び出し／表示 | HTML中央値 | 95パーセンタイル |
| --- | ---: | ---: | ---: |
| 変更前トップ | 3 | 23.8 ms | 29.4 ms |
| 変更後トップ | 3 | 29.3 ms | 35.7 ms |
| 最新Tier表 | 1 | 13.9 ms | 16.8 ms |
| 最新環境データ | 1 | 14.9 ms | 23.0 ms |

トップの呼び出し先は環境一覧・既存Tier・既存TOP3で同一。新設ページはそれぞれ1回のRPCで描画する。専用DBでキャッシュを失効させてからの読み取りと、その直後のヒットを各10回測定した。PostgreSQLの実行時間の小さい順の6番目はTOP3が4.22／2.56 ms、TOP5が5.52／2.70 ms。環境・日時の抽出には既存の `(environment_id, played_at)` インデックスを利用できる。ローカルの小標本による計測であり、本番のデータ量・同時負荷・回線・Core Web Vitalsは未測定。

## 承認後の反映

1. レビュー済みのPRのhead、最新main、本番のリンク先プロジェクト、既存の復旧点を照合する。2026年12月5日のDraft PR準備時に `sv-match-log-web.vercel.app` が指していたのは Production / READY の `dpl_EwzicPs9RVyEAuDTEMKrDCA4XfsR`、main の `ebc0e64cdeec22cff2b66ac7a76ecf3d0c792d7c`。適用直前にもドメイン割当と直前正常版を記録する。
2. 本番用プロジェクトにリンク済みのレビュー済みチェックアウトで、固定版 Supabase CLI 2.118.0 を使い、下記の順に確認する。WindowsのCLIの場所は `scripts/cloud-tools/node_modules/.bin/supabase.cmd`。本番を対象としたdry-runは今回のローカル検証には含まない。

   ```sh
   supabase --version
   supabase migration list --linked
   supabase db push --linked --dry-run
   ```

   既存の33件はローカル・リモートで一致し、直前は `20261202070254`。未適用の表示が `20261205051143_public_meta_rankings.sql` だけであることを確認する。候補SQLのSHA-256は `72960bc3c696bbb18a37e3d04d529819031f38dd67d6a0d9e32d87176a0e521f`。履歴の相違や別の候補があれば適用を止め、対象と履歴を照合する。dry-runは適用候補の列挙で、SQLの実行検証はローカルDBで行った。
3. 本番DBへの適用と匿名集計の公開が承認されたら、同じチェックアウトから `supabase db push --linked` を実行する。成功後、`supabase migration list --linked` の34件一致を確認する。SQLは1トランザクションで、このコミットからData APIの新しい集計を読める。公開レスポンスの項目、権限、従来トップのTier・TOP3を確認してアプリ反映へ進む。既存アプリは追加済みDBでも動作し、新アプリでRPCが取得できない場合は環境データを非表示にする。
4. マージと本番デプロイの両方が承認されたら、Draftをレビュー可能にしてレビュー完了後にmainへマージする。Git連携によるProductionビルドを1回追跡し、本番ドメイン、READY、マージ後mainの完全SHAを照合する。未ログインでトップ、Tier、環境データ、robots、sitemapを確認し、会員の戦績ホームを確認する。データ不足・未公開時は該当画面の案内を確認する。
5. サイトマップはトップ、Tier表、環境データ、ガイド、プライバシー、規約の6件。Tierの `lastmod` は取得できた公開日時。ガイド・規約類は実際の重要な改訂日。トップと環境データでは集計読み取り時刻を更新日の代わりに使わない。

## 切り戻し

新しい集計の公開を緊急停止する場合は承認後に次のSQLを適用する。Data API側でも新規読み取りが拒否されることを確認する。

```sql
begin;
revoke execute on function public.get_current_public_meta(), private.current_public_meta()
  from public, anon, authenticated;
commit;
```

アプリは、反映直前に記録した正常版へ承認後にVercelのInstant Rollbackで戻し、ドメインとSHAを再照合する。ビルド失敗時に直前正常版が配信中なら、その割当を維持する。アプリだけを戻した場合、新RPCの実行権限はDBに残る。GitHubではアプリの打ち消しPRをレビューし、本番に適用済みのSQLファイル・履歴を保持する。緊急停止の権限変更は追跡用マイグレーションに記録し、恒久撤去や再付与は別途承認を得る。ロールバック後に修正版を公開する際はドメイン割当を確認し、必要に応じて承認済みdeploymentをPromoteする。Tier表の公開停止には既存の管理者操作を使用する。[既存のTier公開手順](public-environment-tiers-release.md)

## 本番反映後のSearch Console

1. 本番URLの `/robots.txt` と `/sitemap.xml` を開く。サイトマップのホスト・6件のURL・更新日、クロール対象2ページのHTTP 200を確認する。
2. 対象ドメインの所有権を持つプロパティで「サイトマップ」を開き、本番の `sitemap.xml` を再送信する。次回読み込み日時と成功ステータスを確認する。[Googleのサイトマップレポート](https://support.google.com/webmasters/answer/7451001)
3. 本番の `/`、`/tier`、`/meta` を1件ずつ「URL検査」し、「公開URLをテスト」で取得・クロール許可・HTMLの見出しや公開データ・自己参照canonicalを確認する。問題がなければ「インデックス登録をリクエスト」を選ぶ。[GoogleのURL検査](https://support.google.com/webmasters/answer/9012289)
4. 後日「ページのインデックス登録」と各URLの検査結果で、登録状態、最終クロール、Googleが選択した正規URLを記録する。公開URLテストと実際の登録結果は別に記録する。検索流入は検索パフォーマンスをページ・クエリで絞って推移を確認する。
