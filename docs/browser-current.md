# 現行画面のブラウザ試験

2026-12-30 時点の画面と検証の対応をまとめます。実行記録には対象コミット、ブラウザの種類・版、実行した入口、終了コードを残します。

## 合成データでの表示・操作

専用チェックアウトにアプリの依存関係とカード画像のアーカイブを復元し、別途 Playwright と対応する Chromium を用意します。環境変数 `PLAYWRIGHT_MODULE` は Node から読み込める Playwright モジュールの絶対パス、`CHROME_EXECUTABLE` は Chromium 実行ファイルの絶対パスです。どちらも通常の解決で利用できれば省略できます。サンドボックス起動に失敗した場合は停止します。専用環境では外部接続用の dotenv や鍵を使いません。

```sh
node tests/browser-smoke.cjs --dev
```

このコマンドが Next.js 開発サーバー（127.0.0.1 の 3217 番）と模擬 HTTP（同 54329 番）を起動・終了します。両ポートを空け、同じチェックアウトでビルドや他の Next.js を同時に実行しないでください。アプリの本番用ビルドで実行する場合は以下の手順を使います。公開変数をビルド時に固定するため、他の接続先で作ったビルドは流用できません。

```sh
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_ANON_KEY=test-public-key NEXT_TELEMETRY_DISABLED=1 npm run build
node tests/browser-smoke.cjs
```

終了コード 0 と最終 PASS 行を確認します。画像とサーバーログは `build/browser-proof/` に残ります。実際にダウンロードした PNG はファイル名、形式、寸法、サイズを検査して削除します。合成データの作成は `current-browser-fixture.cjs`、制作画面の検証は `creator-live-browser.cjs` が担当します。いずれも単体の起動ファイルではありません。

| 対象 | 確認する動作 |
|---|---|
| ログイン後ホーム | 390px・1365px で今日 12勝/25戦、直近 9勝/20戦、全体 17勝/30戦、連勝、遭遇先、構築名、最近10戦を照合 |
| 自分と環境の比較 | 締め時刻の1戦を除外し、8勝11敗の有利対面を先攻・後攻に分けて確認。少数対面、取得失敗後の再試行、未公開、従来の個人分析への切り替えも確認 |
| 旧相性表 URL | ランクと環境を保ち、自分は戦績分析へ、全体は総合環境評価へ転送。マスを押すと実測値と件数が出ることを確認 |
| 管理者 | 全体集計と使用者側の切り替え、日時・デッキ・先後、期間レポートの集計 JSON、Tier 候補の調整とコピーを確認 |
| 制作・配信 | 確定版からの自動生成、デッキアイコン、強い矢印の絞り込み、孤立デッキ非表示、勝率と件数、両図の 1920×1080 PNG、OBS の固定 URL・透過、未確定時の出力禁止を確認 |

この実行範囲は合成 HTTP 応答を受け取ったアプリの操作です。認証・DB 権限・SQL の実行結果、OBS アプリへの組み込み、本番サイトの確認は別に記録します。

## 実 Auth と新規専用 DB

[専用 E-03 スタックの手順](browser-tests.md)に沿って `node tests/cloud-browser-smoke.cjs` を実行します。会員登録・戦績保存・編集・再読み込み・削除・ログアウトに加え、環境全体の1敗、評価未公開時の表示、旧 URL から個人対面表への移動、削除後の0件を検証します。専用 DB の所有確認は維持し、模擬 HTTP への切り替えは行いません。

## 過去版・条件付き試験の扱い

`tests/*.browser.cjs` は直接起動38本、補助32本の計70本です。[以前の一覧](browser-tests.md)の基準時点から、`match-mutations.browser.cjs` が呼ぶ `recent-match-decks.browser.cjs` と `saved-match-edit.browser.cjs` が増えました。上の2つの起動ファイルはこの命名規則の外です。

旧仕様の回帰記録は元の対象版・専用データ・起動条件と一緒に使います。個別機能の現行試験もこの一覧に含まれます。ファイル数、読み込み成功、構文検査をブラウザの合格件数に換算しません。

| 旧シナリオの例 | 現行画面で確認する場所 |
|---|---|
| `analysis-png`、`report-png`、`mobile-png-share` の保存ボタン・共有 | 分析・相性表・期間レポートでは保存ボタンなし。PNG は自動生成の Tier 表と相関図で検査 |
| `matrix-*` の独立画面 | 旧 URL の転送と、戦績分析・総合環境評価の各表 |
| `creator`、`creator-trim`、`creator-upload` 等の手動編集 | 確定版からの出力条件、OBS 固定 URL、旧画像管理 URL の転送 |
| `environment-dashboard-v3` 等の旧 API・固定セッション | 対応する過去ビルドと専用データを用意した場合に個別実行 |

### 対面表の旧試験と現行の検証先

- `matrix-deck-selector.browser.cjs` の `exercisePersonalSelector` は `browser-smoke.cjs` から呼び出します。390px・1365px でキーボードによる開閉、個別選択、クラス選択、全非表示の案内、全表示、両軸のデッキ名とセル数、追加集計なしを確認します。旧画面には PNG ボタンがあり、全非表示では無効でした。現行の個人表では表示状態にかかわらず PNG ボタンが存在しないことを確認します。
- 同ファイルの `exerciseSelector`・`exerciseDeckUpdates` と `matrix-multi-rank.browser.cjs`、`matrix-density.browser.cjs`、`matrix-created-date.browser.cjs` は独立画面と出力画像を照合する旧版試験として残します。旧版の SQL 前提や出力画像の比較は現行の合格数に含めません。
- `analysis-matchups.browser.cjs`・`analysis-ux.browser.cjs` の個人分析からは、表示切り替え、同一対面の件数・勝率、分析条件の操作を現行の `browser-smoke.cjs` で検査します。従来の ZIP・共有の再現が必要な場合は、旧版と当時のテストを組み合わせます。
- `mobile-png-share.browser.cjs`・`matrix-mobile-png-share.browser.cjs` は旧共有操作専用です。現行の PNG 検証は `creator-live-browser.cjs` に集約し、2種類の出力を実際にダウンロードします。X への投稿は行いません。
