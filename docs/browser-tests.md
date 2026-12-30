# ブラウザテストの選び方

現行の会員ホーム、環境との勝率比較、分析、制作と OBS の合成データ試験は [現行画面のブラウザ試験](browser-current.md) を参照。以下の個別試験一覧には過去の画面向けの記録も含む。

## まず実行する試験

対象SHAと作業ツリーを運用手順書 §1 で照合する。クラウドの代表試験は、履歴付きの**専用の新規チェックアウト**で実行する。未コミットの変更を試す場合はレビュー対象のファイルだけを同じ相対パスに反映し、差分を照合する。日常開発DB・以前のセッション・ビルド出力を引き継がない。[E-03 復元手順](codex-cloud-runbook.md)

1. そのチェックアウトで `python3 -B scripts/cloud_local.py check`、続いて `python3 -B scripts/cloud_local.py serve`。マイグレーション・API照合と Next.js の Ready を待ち、実行中の端末を残す。
2. 同じディレクトリの別端末で `node tests/cloud-browser-smoke.cjs`。開発ツールとして Node が解決できる Playwright と対応する Chromium が必要。別ディレクトリの Playwright は `PLAYWRIGHT_MODULE` にモジュールの絶対パス、システムの Chromium は `CHROME_EXECUTABLE` に実行ファイルの絶対パスを指定できる。Linux の例は `CHROME_EXECUTABLE=/usr/bin/chromium node tests/cloud-browser-smoke.cjs`。アプリの依存関係は追加しない。
3. 試験は Docker の所有記録・コンテナ実体・loopback ポート・開発ロックを照合する。チェックアウトの一時的な公開ファイルを取得して Next.js の配信元も照合する。空の専用DBに合成会員1件、環境1件、標準デッキ2件、戦績1件を作る。認証・戦績保存／編集／削除後の再読込・更新中と通信失敗時の操作・分析・自分の相性表・環境TOP5を検査する。開発サーバーは 3100、Auth/REST は 55321、DB は 55322。ブラウザのHTTP通信は最初の2つの loopback origin に限定する。資格情報はテストプロセス内で生成し、デバッグログ・トレース・セッションファイルを保存しない。
4. 成否は終了コードで確認する。所有不一致、既存会員・戦績・カタログ、ポート競合、Chromium のサンドボックス起動失敗は停止条件。登録後の再試験には新しいチェックアウトを使う。Next.js を Ctrl+C で終了し、同じディレクトリで `python3 -B scripts/cloud_local.py stop`。合成データは専用の名前付きボリュームに残る。所有記録も保持する。

### Windows のブラウザで同じ会員試験を実行する

WSL2 の Linux ファイルシステムに専用チェックアウトを作り、上記と同じ E-03 の `serve` を起動する。Windows PowerShell からは、そのチェックアウトのテストを UNC パスで Windows 版 Node に渡す。例のディストリビューション名、チェックアウトと Playwright のパスは実在するものに置き換える。

```powershell
$env:PLAYWRIGHT_MODULE = 'C:\test-tools\node_modules\playwright'
$test = '\\wsl.localhost\Ubuntu\home\tester\svml\tests\cloud-browser-smoke.cjs'
node $test
```

Windows では Edge を自動検出する。対応する Chromium を選ぶ場合は `CHROME_EXECUTABLE` をWindows上の実行ファイルの絶対パスに設定する。WSL の Node が標準の PATH にない場合に限り、`SVML_WSL_NODE_BIN` に Linux 側の Node と npm が入ったディレクトリの絶対パスを設定する。Windows 版 Node は同じ UNC パスのディストリビューション・チェックアウトで Linux の fixture を実行する。Windows 側からも使い捨ての目印ファイルを読み、ブラウザ通信先のサーバーとチェックアウトが一致してからログインする。ブラウザ・端末の既存プロフィールは使わない。

登録画面を開いて合成会員を作り、確認メール案内・ログイン・戦績登録を検査する。戦績日時はサーバーが付与する。全期間集計の30分の締めをまたいでも同じ期待値になるよう、専用 fixture は登録直後の1勝の所有者、環境、使用・相手デッキ、先後、勝敗を照合し、その1件の日時だけを `2026-11-01T03:00:00Z` にそろえる。認証用の識別子・パスワードは実行ごとに新規生成する。

編集後、390px・1365pxで一覧の正常／503応答、分析1件、自分の相性表0勝／1戦と逆方向の未対戦、環境データ1件、ページ全体の横幅を確認する。削除後の再読込・分析0件・ログアウト後の会員画面の遷移と、ブラウザでの未捕捉JavaScriptエラー0件までが合格条件。別ブラウザで繰り返すときも新しい空のスタックを使う。

## 既存ファイルの棚卸し

基準 `814a3a0` の `tests/*.browser.cjs` は68本。下表はブラウザを起動する38本。各行のファイル名に `.browser.cjs` を付けて `tests/` から参照する。従来の起動は `node tests/<名前>.browser.cjs`。ほとんどが指定したローカルAPIとテスト用公開キーで作った Next.js ビルドを必要とする。Next.js の公開変数はビルド時に組み込まれる。出所・接続先が不明なビルドは使用しない。

「模擬HTTP」は合成セッションを使うローカルHTTP境界。「SQL併用」は合成の認証／通信とローカルSQL fixture を組み合わせる構成。「実Auth」は専用Supabase・専用の先行fixtureを要する。ポートは既定のWeb／HTTP。過去版・特定マイグレーション・固定ID・保存済みセッションを仮定する試験を E-03 の開発DBへ向けない。

| 起動ファイル | Web / HTTP | 接続と前提 |
|---|---|---|
| `admin-tools` | 3299 / 54339 | 模擬HTTP、Chromiumと導入済みEdge |
| `analysis-date` | 3395 / 54329 | 模擬HTTP、旧版比較、候補版はChromiumとEdge両方 |
| `analysis-matchups` | 3302 / 54339 | 模擬HTTP |
| `analysis-png` | 3218 / 54329 | 模擬HTTP |
| `analysis-rank` | 3240 / 54329 | 模擬HTTP |
| `analysis-rpc` | 3222 / 54329 | 模擬HTTP |
| `analysis-ux` | 3302 / 54339 | 模擬HTTP |
| `creator` | 3296 / 54339 | SQL併用、機能別フラグと各補助 |
| `deck-management-ux` | 3306 / 54339 | 模擬HTTP |
| `environment-dashboard-v3` | 3286 / 先行v3環境 | 実Auth、起動済み旧v3アプリと専用sessions.json |
| `environment-dashboard-v4` | 3298 / 54339 | SQL併用 |
| `environment-dashboard` | 3264 / 56321, 56329 | 実Auth、56322の専用DBと旧カタログ |
| `environment-deck-data` | 3297 / 54339 | 模擬HTTP |
| `environment-review` | 3297 / 54339 | SQL併用、評価専用fixture |
| `environment-route-loading` | 3271 / 54329 | 模擬HTTP、ストレージ／遷移補助 |
| `environment-schedule` | 3241 / 54329 | 模擬HTTP |
| `environment-selection` | 3261 / 54329 | 模擬HTTP |
| `environment-trends` | 3296 / 54339 | SQL併用 |
| `global-pending` | 3251 / 54329 | 模擬HTTP |
| `home-overflow` | 3391 / 54329, 54339 | 模擬HTTP、比較用ワークスペース |
| `match-entry-local` | 3262 / 54329, 57321 | 実Auth、57322の専用DB、LOCAL_SUPABASE_KEYS |
| `match-entry-ux` | 3261 / 54329 | 模擬HTTP |
| `match-mutations` | 3268 / 54329 | SQL併用、保存・編集・再送などの補助も呼ぶ |
| `matchup-rank` | 3241 / 54329 | 模擬HTTP |
| `matchup-rpc` | 3221 / 54329 | 模擬HTTP |
| `matrix-created-date` | 3288 / 54329 | 模擬HTTP、旧版／候補の比較モード |
| `matrix-multi-rank` | 3301 / 54339 | SQL併用 |
| `multi-rank` | 3274 / 57321, 57329 | 実Auth、e12の合成セッション／キー |
| `obs-environment` | 3292 / 54339 | 模擬HTTP、OBS表示と別途SQL照合 |
| `obs-trend-display` | 3299 / 54339 | 模擬HTTP |
| `period-report-environment` | 3255 / 54329 | SQL併用、旧版レポートとAI用のローカルfixture |
| `period-report-rank` | 3244 / 54329 | 模擬HTTP |
| `period-report-rpc` | 3223 / 54329 | 模擬HTTP |
| `priority-a` | 3219 / 54329 | 模擬HTTP |
| `rank-input` | 3235 / 54329 | 模擬HTTP |
| `report-png` | 3391 / 54329, 54339 | 模擬HTTP、画像比較用ワークスペース |
| `theme` | 3397 / 54339 | 模擬HTTP、基準・PNG・テーマ別モード |
| `ui-display` | 3266 / 54329 | 模擬HTTP、二つのビルド |

最新確認の main `6c1e3ca` でも上表の38本・下表の補助30本とファイル名は一致した。この命名規則の外にもブラウザを直接起動する既存スクリプトがある。

| ファイル | 実行に必要な条件 |
|---|---|
| `tests/browser-smoke.cjs` | 3217／54329用ビルドと模擬HTTP。既存の起動コードに Chromium サンドボックスの明示指定がなく、今回の実行対象外 |
| `tests/period-report-real-browser.cjs` | 3266用の過去ビルド、専用実Auth・DB、agent-browser と対応するソケット先 |
| `tests/environment-trends-local.cjs` | 名前・構成を照合できる専用スタック、ローカルCLI、16321／16330。固定コンテナを前提とする単独の試験 |

上表の38本では `admin-tools`、`analysis-date`、`creator`、`environment-review`、`environment-trends`、`theme` の起動が共通の `launchOptions` を使う。残り32本の旧起動コードはサンドボックス有効を確認できる構成で個別に検証する。今回の代表試験と旧試験は別に数え、ページ補助の直接読込は合格件数に含めない。

### 呼び出し元から実行する補助30本

ページや context、DB、障害注入用の関数などを引数に受け取る。直接 Node で読み込んだ際の終了コード0は試験の実行を証明しない。以下はコードから参照を確認した呼び出し元。機能フラグで選択される経路もある。

| 補助ファイル | 呼び出し元 |
|---|---|
| `analysis-deck-multi` | analysis-ux |
| `analysis-filter-ux` | analysis-deck-multi, analysis-matchups, analysis-ux, deck-select-analysis |
| `analysis-reset` | multi-rank, route-navigation |
| `correlation-display` | creator |
| `correlation` | creator |
| `creator-aspect` | creator-trim |
| `creator-board` | creator |
| `creator-independent` | creator |
| `creator-navigation-cleanup` | creator |
| `creator-performance` | creator |
| `creator-trim` | creator |
| `creator-upload` | creator, creator-trim |
| `creator-ux-extra` | creator |
| `deck-select-analysis` | analysis-ux |
| `deck-select-dialog` | cloud-browser-smoke, match-mutations |
| `guest-import` | match-mutations |
| `match-actions-refresh` | cloud-browser-smoke, match-mutations |
| `match-entry-storage` | environment-route-loading, match-entry-local |
| `match-input-clock` | match-mutations |
| `match-input-environment` | match-mutations |
| `match-save-status` | match-mutations |
| `matrix-deck-selector` | matrix-multi-rank |
| `matrix-density` | matrix-multi-rank |
| `matrix-mobile-png-share` | matrix-multi-rank |
| `mobile-png-share` | analysis-ux, matrix-mobile-png-share, matrix-multi-rank |
| `normal-match-request` | match-mutations |
| `obs-unified-old-web` | creator |
| `obs-unified` | creator |
| `route-navigation` | environment-route-loading |
| `toast-navigation` | environment-route-loading, match-entry-local |

### 重なる検証と個別実行の判断

戦績の入力とトーストは match-entry 系・match-mutations・遷移試験で重なる。分析の絞り込みは analysis-ux と analysis-matchups、PNG共有は分析と相性表が共通の補助を使う。dashboard v1・v3・v4は同じ画面領域の異なるSQL・認証境界を検証する。比較版と現行版、模擬認証と実Authの結果は個別に記録する。固定ポートの共有、古い build/ の比較対象、平文の合成セッションをファイルに作る実装があるため、クラウドで68本を一括起動する手順は設けていない。

Windows では従来の Edge、`npm.cmd`、`start-dev.ps1` を使用できる。PowerShell で実行ファイルを指定する例は `$env:EDGE_EXECUTABLE = (Get-Command msedge.exe).Source`（PATHにある場合）。旧ログ／fixture は UTF-8、UTF-8 BOM、UTF-16LE BOM を扱う。既存のEdge必須ケースは引き続きEdgeを必要とする。歴史比較用のビルド、専用DBと固定ポート、agent-browser CLI を使う経路は個別に準備する。ネイティブPostgresの単独試験 normal-match-request.postgres.cjs には OS に対応する initdb・postgres のディレクトリ（`POSTGRES_BIN`）、PostgREST（`POSTGREST_BIN`）、pg（`PG_MODULE`）が必要。固定ポート55519・55520と専用データディレクトリを使用する。この試験の実行は今回の検証範囲外。E-03 の Linux/Python/Docker 手順は Windows ネイティブとは別の実行環境で使う。

初回のLinux検証では E-03 で復元し、管理されたChromeでゲストの入力・編集・分析・相性表を確認した。合成会員でのREST保存・編集、Next.jsの会員向け戦績入力・分析・相性表・環境データのサーバー描画も照合した。PlaywrightからのChromium起動はシステムのサンドボックスヘルパーの所有者条件で停止した。会員シナリオのブラウザ完走、旧38エントリの一括稼働、Windows実機での動作は未検証。


最終レビューでは、管理Chromeで未ログインの `/environment` がログイン画面に戻ることを確認した。会員フローは新規の E-03 スタックで実Auth、本人の戦績のREST登録・編集・削除、認証付きのサーバー描画を照合した。1勝を1敗に編集した状態で、分析は登録1件、自分の相性表は0勝／1戦。削除後はホームと分析が0件になった。更新中に操作を抑止し、完了後に同じボタンから操作を再開できることは React DOM と模擬ルーターで確認した。管理Chromeの自動ログインと、実ブラウザでの更新中・通信失敗時の操作は未検証。

古い environment-trends 系の専用試験は Docker の実行コンテキストと固定コンテナ名を引き継ぐ。period-report-real は専用の過去版DBへローカルマイグレーションを適用する。これらの試験を動かす場合は、ローカルの Docker 接続先と使い捨て資源の所有を個別に照合する。上記の会員向け代表試験は E-03 の所有照合を使う。
