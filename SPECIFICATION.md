# TULIPS システム全体仕様書 ＆ デザインコード（SPECIFICATION.md）

> **位置づけ**: 本書は「TULIPS（高校生向け学習記録・管理システム）」における **業務ワークフロー・システム設計・データモデル・UI/UXデザインコード** の単一の正本（Single Source of Truth）である。
> **仕様書先行ルール（Spec-First Policy）**: 今後の機能追加・ドメイン変更・UI修正・API追加は、必ず本書の該当箇所を更新した上で実装を行い、第6章のチェックリストおよびビルド・型検査を通過させること。

---

## 1. システムアーキテクチャ & 技術スタック

### 1.1 ランタイム・技術構成
- **フロントエンド**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4（`@tailwindcss/vite` + `@custom-variant dark (&:where(.dark, .dark *));`）+ PWA（`vite-plugin-pwa`）
- **バックエンド**: Node.js + Express（`server.ts`, ポート `3000` 固定）
  - 開発時: Express 上に `vite.middlewares` を統合起動（`tsx server.ts`）
  - 本番時: `npm run build` 出力（`dist/`）をキャッシュ制御付きで静的配信
- **認証・データ永続化・同期**:
  1. **Firebase Authentication & Cookieセッション**: Firebase Auth（`signInWithPopup` / GoogleAuthProvider）によるパスワード不要のGoogle連携ログイン、およびExpressサーバー発行のCookie（`tulips_session`）によるログイン状態維持。
  2. **Firebase Firestore**: ユーザープロファイル（`users/{uid}`）の同期およびSecurity Rulesによる権限保護。
  3. **ConoHa Express JSON DB + SSE**: `data/conoha_tulips_db.json` へのファイル永続化および `/api/events`（Server-Sent Events）による全端末即時更新通知。
  4. **Supabase (PostgreSQL & Realtime)**: `study_records` / `regular_test_tasks` / `student_tasks` / `users` テーブルを `useSupabaseRealtime` フックで自動購読。
  5. **オフラインフォールバック**: 通信断・オフライン時はブラウザの `localStorage` を参照・保持。

### 1.2 DDD レイヤー構造
- **ドメイン層** (`src/domain/models/index.ts`, `src/domain/repositories/index.ts`):
  - エンティティ定義、教材種別判定（`getMaterialCategory`, `isPracticeMaterial`）、日割りノルマ計算（`calculateTaskPace`）、リポジトリインターフェース
- **インフラ層** (`src/infrastructure/`):
  - `ServiceContainer.ts` が `Supabase*Repository` を注入（API通信 + Supabase同期 + LocalStorageフォールバック）
  - `seedData.ts` が初期教科・初期教材構造・既定ユーザーを提供
  - `taskScopeResolver.ts`（定期テスト範囲解決・引き算項目マージ）、`materialStructureUtils.ts`（章・節の双方向ロスレス変換・ID継承・テンプレート生成・プレビュー変換）
- **アプリケーション状態層** (`src/context/AppContext.tsx`):
  - `currentUser`, `activeTab`, `theme`, `accentColor`, `accentForeground`, `stats`, `tasks`, `subjects`, `materials`, `studentTasks`, `allStudentTasks`
  - 画面間連携状態: `taskEditorIntent`, `materialEditorIntent`, `pendingRecordContext`, `lastRecordedSubjectId`, `globalTimer`
  - 同期機構: SSE (`/api/events`) + Supabase Realtime + 5秒バックアップポーリング + ウィンドウフォーカス復帰時再取得
- **プレゼンテーション層** (`src/components/`):
  - `layout/` (`Header`, `Sidebar`, `BottomNav`)
  - `auth/` (`LoginModal`, `AccountCreateModal`)
  - `student/` (`HomeView`, `RecordView`, `StatisticsView`, `PlannedView`, `TaskScopeEditor`, `SettingsView`)
  - `teacher/` (`TeacherDashboardView`, `TeacherTasksView`, `TeacherMaterialStructureEditor`)
  - `system/` (`UserManagementView`, `SystemPortalView`)

---

## 2. ロール権限・画面マップ

### 2.1 ロール別アクセス権限（`App.tsx` 権限ガード）
| ロール (`UserRole`) | アクセス可能タブ (`NavTab`) | 既定初期タブ |
|---|---|---|
| `student`（生徒） | `home`, `record`, `stats`, `schedule`, `settings` | `home` |
| `teacher`（教員） | `teacher_stats`, `teacher_tasks`, `teacher_materials`, `settings` | `teacher_stats` |
| `system`（管理者） | 上記すべて + `system_users`, `system_portal` | `system_users` |

### 2.2 ナビゲーションシェル
- **デスクトップ (`md:` 以上)**: 左側固定 `Sidebar`（展開時 `w-64` / 収納時 `w-20`）+ 上部 `Header` + スクロール可能メイン領域 `main#main-scroll-container`（`max-w-6xl`）
- **モバイル (`md:` 未満)**: 上部 `Header` + 固定下部 `BottomNav`（Safe Area 下部余白 `env(safe-area-inset-bottom)` 対応）
  - 生徒モバイル中央CTA: `記録する` (`record`)
  - 教員モバイル中央CTA: `課題配信` (`teacher_tasks`)
  - 管理者モバイル: `ユーザー管理` / `同期保守` / `教員画面` / `生徒画面` / `設定`

---

## 3. システム全体の業務ワークフロー

### 3.1 認証・アカウントライフサイクル
1. **シングルGoogleログイン画面（`LoginModal`）**:
   - 未ログイン時は既存見出しを維持した `LoginModal` を表示する。新規登録専用画面およびロール選択ボタン（先生・システム）は設けず、生徒向けの Google アカウント連携ボタン（`signInWithPopup`）のみを配置し、メールアドレス・パスワードの手入力を不要とする。
2. **ログイン状態維持（Cookie セッション + Firebase Auth）**:
   - Google 認証完了時に `POST /api/auth/session` へ認証結果を送信し、Cookie（`tulips_session`）を発行する。
   - 再読込・再訪問時は `GET /api/auth/me` が Cookie 内のユーザーIDおよび認証状態を参照して本人アカウントのみを復元し、未指定時の `student-001` 誤上書きを防止する。ログアウト時は `POST /api/auth/logout` で Cookie を破棄し、Firebase `signOut` を実行する。
3. **固定システムアカウント & ロール解決ルール**:
   - 指定された固定メールアドレス（`3es.tsn@gmail.com`）で Google ログインしたアカウントは常に `system` ロールに固定され、従来通り「生徒画面」「教員画面」「システム管理画面」の3種類すべてを切り替え閲覧できる。
   - 既存登録ユーザーはシステム管理者が設定したロール（`student` / `teacher` / `system`）・表示名・メールアドレスを UID（および初回照合時のみ `authEmail`）基準で引き継ぎ、再ログインで管理者の変更内容が上書きされないようにする。
   - 初回ログインの個人生徒アカウントは A案として「表示名・学年・クラス・出席番号」の軽量初期確認（`profileInitialized`）を経て利用開始できる。
4. **システム管理者によるアカウント編集（`UserManagementView`）**:
   - システム管理アカウントはアカウント管理画面から、生徒・教員アカウントの「ロール」「メールアドレス」「表示名」「学年・クラス・出席番号・担当分掌」を編集でき、即時反映される。
   - デモ用サンプル生徒（`student-002`〜`006`）や未記入ダミー行は名簿から除外し、複数の個人 Google アカウントが並存しても ID 統合誤爆が起きないよう保護する。

### 3.2 日常の学習記録・統計ワークフロー（生徒）
1. **記録開始 (`RecordView`)**:
   - 初期教科は「直前に記録した教科（`lastRecordedSubjectId`）」を復元し、特定教科への固定を防ぐ。
   - タスク管理画面から遷移した場合は `pendingRecordContext` により教科・教材・メモが自動入力される。
   - 既存の教材選択に加え、「新しい教材を追加」から演習教材を即時登録できる。
2. **計測・入力方式**:
   - **手動入力**: 日付・学習時間（`hh` / `mm` の2欄分割入力、クイック選択含む）・メモを指定して保存。
   - **タイマー計測**: グローバルタイマー（`globalTimer`）により他画面へ遷移してもバックグラウンドで計測継続。`countup`（経過計測）と `countdown`（目標時間カウントダウン、プリセット選択時に残り時間へ即時反映）に対応し、両モードおよび計測中のカード高さを統一して画面ガタつきを防止する。
3. **保存と集計反映**:
   - 保存時に `lastRecordedSubjectId` を更新し、`studyRecordRepository.addRecord` で永続化。
   - 統計計算ユーティリティ（`statisticsCalculator.ts`）が「今日・今週（月〜日）・今月・今年度（4/1〜3/31）・累計・連続記録日数・教科別構成比」を再計算し、`HomeView`（週間目標円グラフ・教科別積み上げ棒グラフ・本日の記録）および `StatisticsView`（期間別詳細・記録一覧・削除）に即時反映される。

### 3.3 定期テスト課題・学習タスクの一気通貫ワークフロー（教員 ⇔ 生徒）
本システムの中核となる課題管理ドメインは以下の6ステップで連動する。

1. **ステップ1: 教材種別と章・節構造の登録（`TeacherMaterialStructureEditor`）**
   - **統合スプリットワークスペース構成（低ノイズ・高視認性）**:
     - 上部ヘッダーは「タイトル・種別サマリー（総数/演習/教科書/構造済）・課題配信復帰導線・新規教材登録」の1行構成に集約し、過度なカード段積みや二重囲いを排する。
     - デスクトップでは単一枠の統合ワークスペース内で「左レール：検索・教科・種別・未構造化フィルタ付きのヘアライン教材インデックス」「右メインキャンバス：教材ヘッダー＋3タブ（`章・節の構成` / `基本設定・採番ルール` / `生徒・課題プレビュー`）」を配置する。モバイルでは一覧と詳細を切り替える。
   - **アウトラインテーブル型の章・節編集**:
     - `章・節の構成` タブでは一括展開/折りたたみ、テンプレート適用、章ヘッダー（章タイトルのインライン編集・上下移動・削除）配下に、節ごとの「節タイトル・開始番号・終了番号・展開範囲プレビュー・並替/削除」を1行の整列テーブル行として表示する。
   - **教材種別と採番ルールの明確化（`基本設定・採番ルール` タブ）**:
     - `MaterialCategory`（`'workbook'` = 演習教材 / `'textbook'` = 教科書）および `itemTypeDefault`（`'page'` = ページ範囲 `p.○〜p.○` / `'numbered'` = 問題連番 `例題`・`No.`・`問` 等）・`prefixDefault`・`suffixDefault` を設定でき、既存の連番型教材を再保存してもページ型へ破壊的変換されない構造を維持する。
   - **連続範囲入力・テンプレート・ID継承・未保存ガード**: 各節の次節追加時は前節終了番号+1を自動提案し、テンプレート一括生成、保存前プレビュー、既存 `materialItemId` 継承、未保存変更ガードを備える。
2. **ステップ2: 定期テスト課題の作成・編集・配信（`TeacherTasksView`）**
   - 教員は対象学年・クラス・テスト名称・提出期日・注意事項を設定する。
   - **演習教材の範囲指定**: 登録済み演習教材から開始〜終了番号（または章ボタン）を追加し、構造化範囲 `targetScopes: RegularTestTargetScope[]` と `materialIds` を生成する。対象教材が「未構造化」の場合は「この教材の構造を登録する」ショートカットから `materialEditorIntent` 経由で `TeacherMaterialStructureEditor` を直接起動し、保存後に課題配信画面へ戻れる。
   - **教科書範囲の追記**: 教科書は「案内専用」ビルダーから `scope` テキストに追記する（`targetScopes` / `materialIds` には含めない）。
   - 既存課題の「編集」ボタンから同一フォームで範囲や期日を更新でき、即時生徒画面へ反映される。
3. **ステップ3: 生徒への配信表示とタスク作成起動（`HomeView` / `PlannedView`）**
   - 生徒のホーム画面「定期テスト課題の範囲」および計画画面「先生から配信された定期テスト課題」に配信課題が表示される。
   - 既にタスク化済みの場合は進捗サマリーと「学習タスクの範囲を編集・確認する」ボタンを表示し、未作成の場合は「この範囲から学習タスクを作成する」ボタンを表示する。
4. **ステップ4: 引き算式スコープ編集・タスク確定（`TaskScopeEditor`）**
   - `TaskScopeEditor` は「テスト範囲からの新規作成（`create_from_regular`）」「自由新規作成（`create_custom`）」「既存タスクの編集（`edit`）」を単一コンポーネントで担う。
   - テスト課題からの起動時、`resolvePracticeMaterialsForRegularTask` が演習教材のみを抽出し、`buildDefaultSelectedItemsForMaterial` が指定範囲（`targetScopes` 優先 → `scope` テキスト解析 → 構造全体）をデフォルト選択状態にする。
   - 生徒は章・節・問題単位のクリック、または数値範囲の「範囲を除外」により、すでに解ける問題や不要な問題を**引き算**で取り除き、完了期日と予備日数を調整して保存する。
   - 既存タスクの編集時は `mergeStudentTaskItemsWithCompletion` により、残存項目の完了フラグ（`isCompleted` / `completedAt`）を安全に保持する。
5. **ステップ5: 日割りノルマ計算と計画チェック（`calculateTaskPace` / `PlannedView` / `HomeView`）**
   - 残り日数 `daysRemaining`（当日含む）と予備日 `bufferDays` から実質学習可能日数 `effectiveStudyDays` を算出し、1日の推奨ノルマ `dailyQuota = Math.ceil(remainingItems / effectiveStudyDays)` と本日推奨項目 `todayItems` を計算する。
   - `HomeView`（本日のクイックチェック）および `PlannedView`（すべて / 本日の推奨分 / 未完了 / 完了済みフィルタ）からワンクリックで完了状態を永続化できる。
6. **ステップ6: タスク ⇔ 学習記録の相互導線 & 教員側の進捗把握**
   - **生徒の相互導線**: `HomeView` / `PlannedView` の「学習を記録する」「この教材で学習を記録」から `navigateToRecordFromTask` を呼び出し、`RecordView` へ教科・教材・メモを自動セットして遷移。記録保存後は完了バナーの「タスクの完了チェックへ進む」から `PlannedView` へ戻れる。
   - **教員の進捗把握**: `TeacherTasksView` に各課題の「タスク化人数 / 対象生徒数」「平均消化率」「生徒別進捗リスト（未着手・完了数・%）」を集計表示し、`TeacherDashboardView` の生徒一覧および生徒詳細カルテにも各生徒のタスク進捗を表示する。

### 3.4 システム管理・保守ワークフロー（管理者）
- **アカウント管理 (`UserManagementView`)**: 全ユーザーの検索・ロール絞り込み・新規追加・ロール/所属編集・削除（ログイン中の自分自身は削除不可、削除前にインライン確認）。
- **同期・サーバー保守 (`SystemPortalView`)**: Supabase 接続テスト、Realtime テーブルイベント監視、ConoHa サーバーヘルス表示、全データリセット（2段階インライン確認後に `/api/admin/reset-db` 実行）。

---

## 4. データモデル & API 仕様

### 4.1 主要ドメインモデル（`src/domain/models/index.ts`）
| モデル名 | 主な役割・主要フィールド |
|---|---|
| `User` | `id`, `name`, `email`, `authEmail`, `role` (`student`/`teacher`/`system`), `grade`, `classRoom`, `studentNumber`, `avatarUrl`, `isGoogleAccount`, `profileInitialized`, `weeklyGoalMinutes`, `focusSubjectId` |
| `Subject` | `id`, `name`, `category`, `color` |
| `Material` | `id`, `subjectId`, `name`, `materialCategory` (`workbook`/`textbook`), `structure?: MaterialStructure` |
| `StudyRecord` | `id`, `userId`, `subjectId`, `materialId`, `materialName`, `date` (`YYYY-MM-DD`), `durationMinutes`, `notes`, `method` (`manual`/`timer_countup`/`timer_countdown`) |
| `RegularTestTask` | `id`, `teacherId`, `teacherName`, `title`, `subjectId`, `targetGrade`, `targetClass`, `scope`, `deadline`, `notes`, `materialIds`, `targetScopes?: RegularTestTargetScope[]` |
| `StudentTask` | `id`, `userId`, `title`, `subjectId`, `materialId`, `materialName`, `regularTestTaskId`, `deadline`, `bufferDays`, `items: StudentTaskItem[]` |
| `TaskPaceInfo` | `totalItems`, `completedItems`, `remainingItems`, `daysRemaining`, `bufferDays`, `effectiveStudyDays`, `dailyQuota`, `isCompleted`, `isInBufferPeriod`, `isOverdue`, `todayItems` |

### 4.2 バックエンド API エンドポイント（`server.ts`）
- **同期・監視**: `GET /api/events` (SSE), `GET /api/health`, `GET /api/firebase-status`, `GET|POST /api/config`, `POST /api/admin/reset-db`
- **マスタ・教材**: `GET /api/subjects`, `GET|POST /api/materials`, `PUT|DELETE /api/materials/:id`
- **定期テスト課題**: `GET|POST /api/tasks`, `PUT|DELETE /api/tasks/:id`
- **生徒学習タスク**: `GET|POST /api/student-tasks`, `PUT|DELETE /api/student-tasks/:id`, `PATCH /api/student-tasks/:taskId/items/:itemId`
- **学習記録**: `GET|POST /api/records`, `DELETE /api/records/:id`
- **ユーザー・認証**: `POST /api/auth/session`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/users/sync`, `GET|POST /api/students`, `GET /api/users`, `PUT|DELETE /api/users/:id`

---

## 5. TULIPS デザインコード（UI/UX Design Code）

今後のすべての画面実装・修正は、以下のデザインコードに厳密に準拠しなければならない。

### 5.1 カラーシステム（60-30-10 配分 & デュアルテーマ）
- **デュアルテーマ基盤**: Tailwind v4 の `@custom-variant dark (&:where(.dark, .dark *));` を前提とし、すべての背景・文字・境界線クラスにライト/ダークのペアを指定する（`!important` による強制反転は禁止）。
- **60% ニュートラルキャンバス**:
  - Light: `bg-zinc-50` / Dark: `bg-zinc-950`
- **30% 構造サーフェス & 1px境界**:
  - カード・フォーム面: `bg-white dark:bg-zinc-900`
  - セカンダリ面・テーブルヘッダ: `bg-zinc-50 dark:bg-zinc-800/50`
  - 境界線: `border border-zinc-200 dark:border-zinc-800`
  - 文字色: 見出し `text-zinc-900 dark:text-zinc-100`、本文 `text-zinc-700 dark:text-zinc-300`、補助 `text-zinc-500 dark:text-zinc-400`
- **10% アクセントカラー**:
  - CSS変数 `--accent-color`（Light既定 `#219134`, Dark既定 `#e3fff2`）と、YIQ輝度判定により自動算出される `--accent-foreground`（`#ffffff` または `#09090b`）を `useApp()` から参照する。
  - **ハードコードされた青色 CTA（`bg-blue-600` 等）を主要ボタンや選択中チップに使用しない**。主要CTA・アクティブ状態・選択中項目には `accentColor` / `accentForeground`、またはニュートラル反転色（`bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900`）を用いる。
- **セマンティックカラー規約（必ずテキストラベルまたはアイコンと併用）**:
  - 完了・達成・演習対象・生徒ロール: `emerald`（`emerald-600` / `emerald-50` / `emerald-950/40`）
  - 注意・予備日・教員ロール・テスト範囲導線: `amber`（`amber-600` / `amber-50` / `amber-950/40`）
  - 提出期限・超過・削除・エラー: `rose`（`rose-600` / `rose-50` / `rose-950/40`）
  - システム管理者機能: `indigo`（`indigo-600` / `indigo-50` / `indigo-950/40`）

### 5.2 角丸・エレベーション・レイアウト数学
- **角丸スケール（統一基準）**:
  - 標準カード・セクションパネル・テーブルコンテナ: `rounded-xl`
  - モーダルダイアログ・ログインカード・主要ステップパネル: `rounded-2xl`（`rounded-3xl` の乱用を避け、`rounded-2xl` に統一する）
  - コンパクトボタン・インライン入力・タブ: `rounded-lg`
  - フォーム主要入力欄・フル幅CTA・メニュー項目: `rounded-xl`
  - プログレスバーのトラックおよび円形アバターアイコンのみ `rounded-full` を許可
- **単一エレベーション原則**:
  - 標準カードは `1px` ボーダー + `shadow-xs`（またはフラット）に留め、カードの中に影付きカードを何重にも入れ子にしない。
  - モーダルのみ `shadow-2xl` + `bg-black/60 backdrop-blur-xs` を使用し、背景は固定・必要時のみ内側をスクロール可能にする。
- **余白とボタン比率**:
  - コンテナ外側パディングは子要素間隔以上に保つ（カード `p-4`〜`p-5`、ギャップ `gap-3`〜`gap-4`）。
  - ボタンパディングは横 ≒ 縦の2倍（例: `px-3 py-1.5` または `px-4 py-2`）、ラベルは原則1行（`whitespace-nowrap`）で折り返し崩れを防ぐ。

### 5.3 タイポグラフィ・表記統一・数値整列
- **日本語表記の統一**:
  - 画面見出し・ラベル・ボタンはすべて自然な日本語で記述する。英語のみの技術見出しや英語ボタン（`EDIT BOOK STRUCTURE`, `BOOK TITLE`, `SAVE`, `CANCEL` 等）を混在させない。
- **文字サイズ階層**:
  - ページ見出し: `text-lg sm:text-xl font-bold`（キッカー補足は `text-[11px] font-semibold text-zinc-500 dark:text-zinc-400`）
  - カード / セクション見出し: `text-sm font-bold`
  - 本文・入力項目: `text-xs sm:text-sm`
  - テーブル・補足テキスト: `text-xs` / `text-[11px]` / `text-[10px]`
- **数値の等幅整列（`tabular-nums` 必須）**:
  - 学習時間、割合（%）、問題数、日付、期日、残り日数、学年・出席番号、稼働時間など、すべての数値を含む要素に `tabular-nums` を適用する。タイマー表示やコード値（Hex・メールアドレス等）には `font-mono tabular-nums` を使用する。

### 5.4 Zero-Pill 規約 ＆ Anti-Slop 禁止ルール
1. **静的メタデータへのピル装飾禁止（Zero-Pill Discipline）**:
   - カテゴリ、入力方法（手動入力/タイマー）、配信元（教員配信）、ロール表示、有効ステータスなどの静的メタデータを `rounded-full` のカプセルバッジで囲わない。
   - 静的メタデータは素のテキストや中黒区切り（例: `数学 · 教員配信`、`手動入力`、`有効`）として簡潔に表現する。
   - インタラクティブな切替・フィルタボタン（`<button>`）のみアクティブ状態背景を許可する。
2. **装飾用・点滅ドット禁止**:
   - 見出し・ステータス・一覧行の横に `animate-pulse` や装飾目的の丸ドット（`w-2 h-2 rounded-full animate-pulse`）を置かない。アニメーションは実通信・保存待機中のスピナー（`animate-spin`）のみに限定する。
3. **太い左アクセント線禁止**:
   - サイドバーやコールアウトに `border-l-4` の太い色帯を使用しない。アクティブ表現は `accentColor` の淡い背景ハイライト＋アイコン/文字色で行う。
4. **ネイティブブラウザダイアログ禁止**:
   - `window.alert()` / `window.confirm()` / `window.open()` は iframe 環境で動作不安定となるため使用禁止。確認操作はインライン2段階ボタン（例:「削除確定」「取消」）またはモーダル内確認パネル、通知は画面内の状態バナーで行う。
5. **モバイル & PWA 拘束ルール**:
   - 全体ルートは `100dvh` 固定＋メイン領域のみスクロール（`overscroll-contain`）。
   - `input` / `textarea` 以外の誤選択防止（`user-select: none`）とズーム防止（`touch-action: manipulation`）を維持する。

---

## 6. 変更時検証チェックリスト

コード変更後、完了とする前に以下をすべて確認すること。

1. [ ] 仕様変更が本書（`SPECIFICATION.md`）のワークフロー・モデル・デザインコード記述と一致している。
2. [ ] 教科書（`textbook`）が誤って `StudentTask` 登録候補に混入していない。
3. [ ] 既存の学習タスク編集時に `isCompleted` / `completedAt` が失われていない。
4. [ ] 新規・修正コンポーネントにハードコード英語見出し・`bg-blue-600` プライマリCTA・静的 `rounded-full` メタデータピル・`animate-pulse`・`border-l-4` が残っていない。
5. [ ] すべての数値表示に `tabular-nums` が付与され、ライト/ダーク両テーマのコントラストが保たれている。
6. [ ] `window.alert` / `window.confirm` / `window.open` を使用していない。
7. [ ] `npm run lint`（`tsc --noEmit`）および `npm run build`（`compile_applet` + `lint_applet`）がエラーゼロで完了している。
