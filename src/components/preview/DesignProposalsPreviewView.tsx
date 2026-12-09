/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Flame,
  Home,
  Layers,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  Shield,
  Smartphone,
  Sun,
  Target,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

type ProposalId = 'A' | 'B' | 'C';
type PreviewScreenKey =
  | 'student_home'
  | 'student_record'
  | 'student_stats'
  | 'teacher_all'
  | 'system_all';

interface ProposalSpec {
  id: ProposalId;
  name: string;
  subtitle: string;
  summary: string;
  points: string[];
}

const PROPOSAL_SPECS: Record<ProposalId, ProposalSpec> = {
  A: {
    id: 'A',
    name: '案A：Studyplus風 ミニマル・ヘアライン',
    subtitle: '余白と極細ライン中心の軽やかな学習ノート型UI',
    summary:
      'カード枠線の乱立をなくし、白バンド＋1pxヘアライン区切りと十分な余白で構成。参考画面（記録一覧・入力）と最も統一感があります。',
    points: [
      'ヘッダーを高さ52pxにスリム化し、サイドバーとのロール・名称重複を撤去',
      'ホーム・統計の「二重カード」を全面白バンド＋細線区切りへ整理',
      'メタ情報は枠なしテキスト＋「·」区切りで静かに表現し視認性を向上',
    ],
  },
  B: {
    id: 'B',
    name: '案B：モダンSaaS モノクロ＋シャープアクセント',
    subtitle: '等幅数字と鋭角1pxボーダーによる高スキャン精密UI',
    summary:
      'シャドウを排し、高コントラストな無彩色＋シャープな角丸（10px）と等幅数値表示を徹底。統計表や教員・管理画面の一覧性を最大化します。',
    points: [
      '1pxシャープ枠線＋無彩色ベースに、アクセント色は主操作の10%のみ使用',
      'パンくず型ヘッダー＋洗練された左側レールで縦スペースを有効活用',
      'すべてのKPI・時間・テーブル行を等幅数字（tabular-nums）で垂直整列',
    ],
  },
  C: {
    id: 'C',
    name: '案C：やわらかい整理カード',
    subtitle: '現行の親しみやすさを保ちつつ入れ子と重複だけを整理',
    summary:
      '丸みのあるカード基調（16px）を残しながら、カード内の小枠線（二重カード）と重複ラベルだけを丁寧に間引いた高校生に馴染みやすい進化版です。',
    points: [
      'カード深度を1段階のみに制限し、内部区切りは細線と余白で処理',
      '高校生が使いやすい44px以上のタップ領域と柔らかい角丸を全画面統一',
      '教員・管理画面も同じニュートラル色調へ揃え、画面間の違和感を解消',
    ],
  },
};

export const DesignProposalsPreviewView: React.FC = () => {
  const { accentColor, accentForeground, theme, setTheme } = useApp();
  const [proposal, setProposal] = useState<ProposalId>('A');
  const [screen, setScreen] = useState<PreviewScreenKey>('student_home');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  const spec = PROPOSAL_SPECS[proposal];

  // 各案のスタイリング定義
  const canvasClass =
    proposal === 'A'
      ? 'bg-[#f6f7f9] dark:bg-zinc-950'
      : proposal === 'B'
      ? 'bg-white dark:bg-zinc-950'
      : 'bg-zinc-50 dark:bg-zinc-950';

  const surfaceClass =
    proposal === 'A'
      ? 'bg-white dark:bg-zinc-900 border-y sm:border border-zinc-200/70 dark:border-zinc-800 sm:rounded-xl'
      : proposal === 'B'
      ? 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg'
      : 'bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xs';

  const navTitle =
    screen === 'student_home'
      ? 'ホーム'
      : screen === 'student_record'
      ? '記録する'
      : screen === 'student_stats'
      ? '学習統計'
      : screen === 'teacher_all'
      ? '教員コンソール'
      : 'システム管理';

  const sidebarItems =
    screen === 'teacher_all'
      ? [
          { label: '生徒学習統計', icon: Users, active: true },
          { label: '課題配信', icon: ClipboardList, active: false },
          { label: '教材構造マスター', icon: Layers, active: false },
          { label: '設定', icon: Settings, active: false },
        ]
      : screen === 'system_all'
      ? [
          { label: 'アカウント管理', icon: Users, active: true },
          { label: 'システム保守', icon: Shield, active: false },
          { label: '教員画面', icon: ClipboardList, active: false },
          { label: '生徒画面', icon: Home, active: false },
        ]
      : [
          { label: 'ホーム', icon: Home, active: screen === 'student_home' },
          { label: '記録する', icon: Plus, active: screen === 'student_record' },
          { label: '統計', icon: BarChart3, active: screen === 'student_stats' },
          { label: '計画・タスク', icon: CalendarCheck, active: false },
          { label: '設定', icon: Settings, active: false },
        ];

  return (
    <div className="max-w-7xl mx-auto space-y-4 text-xs sm:text-sm pb-8">
      {/* 上部コントロールバー */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              一時プレビュー機能（全体に適用する案を選定するための比較スタジオ）
            </div>
            <h1 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
              UIデザイン改善案 A / B / C 比較プレビュー
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px]">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  viewport === 'desktop'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>PC幅</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  viewport === 'mobile'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>スマホ幅</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="min-h-[36px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{theme === 'light' ? 'ダーク表示で確認' : 'ライト表示で確認'}</span>
            </button>
          </div>
        </div>

        {/* 案A / 案B / 案C 切り替えタブ */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['A', 'B', 'C'] as ProposalId[]).map((id) => {
            const item = PROPOSAL_SPECS[id];
            const isSel = proposal === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setProposal(id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isSel
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800/80 shadow-2xs'
                    : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {item.name}
                  </span>
                  {isSel && (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                    />
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">
                  {item.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* 選択中案のポイント＋表示対象画面スイッチ */}
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">
              {spec.summary}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {spec.points.map((pt) => (
                <span key={pt}>· {pt}</span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[11px] shrink-0">
            {[
              { id: 'student_home' as const, label: '生徒：ホーム' },
              { id: 'student_record' as const, label: '生徒：記録する' },
              { id: 'student_stats' as const, label: '生徒：統計' },
              { id: 'teacher_all' as const, label: '教員画面' },
              { id: 'system_all' as const, label: '管理画面' },
            ].map((scr) => (
              <button
                key={scr.id}
                type="button"
                onClick={() => setScreen(scr.id)}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                  screen === scr.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {scr.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 実寸風プレビューフレーム */}
      <div
        className={`mx-auto transition-all border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-md ${
          viewport === 'mobile' ? 'max-w-[390px]' : 'w-full'
        } ${canvasClass}`}
      >
        <div className="flex min-h-[540px]">
          {/* プレビュー用サイドバー（PC表示時のみ） */}
          {viewport === 'desktop' && (
            <aside
              className={`w-56 shrink-0 border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-between p-3 ${
                proposal === 'B'
                  ? 'bg-zinc-50/70 dark:bg-zinc-900/80'
                  : 'bg-white dark:bg-zinc-900'
              }`}
            >
              <div className="space-y-4">
                {/* 簡潔なブランド行（重複ロール箱を撤去） */}
                <div className="px-2 py-1.5 flex items-center gap-2.5">
                  <div
                    className={`w-7 h-7 flex items-center justify-center shrink-0 ${
                      proposal === 'B' ? 'rounded-md' : 'rounded-lg'
                    }`}
                    style={{ backgroundColor: accentColor, color: accentForeground }}
                  >
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-sm tracking-tight text-zinc-900 dark:text-zinc-100">
                    TULIPS
                  </span>
                </div>

                {/* ナビ項目 */}
                <nav className="space-y-0.5">
                  {sidebarItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className={`px-3 py-2 flex items-center gap-2.5 text-xs font-medium ${
                          proposal === 'B' ? 'rounded-md' : 'rounded-xl'
                        } ${
                          item.active
                            ? 'font-bold text-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                        style={{
                          backgroundColor: item.active
                            ? proposal === 'B'
                              ? 'rgba(113,113,122,0.12)'
                              : `${accentColor}16`
                            : undefined,
                        }}
                      >
                        <Icon
                          className="w-4 h-4 shrink-0"
                          style={{ color: item.active ? accentColor : undefined }}
                        />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </nav>
              </div>

              {/* 控えめな下部ユーザー情報（1行要約） */}
              <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 px-2 flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: accentColor, color: accentForeground }}
                >
                  山
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    山田 太郎
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {screen === 'teacher_all'
                      ? '教員 · 数学科'
                      : screen === 'system_all'
                      ? '管理者アカウント'
                      : '生徒 · 2年1組'}
                  </div>
                </div>
              </div>
            </aside>
          )}

          {/* 右側コンテンツエリア */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* スリム化された52pxヘッダー（重複文字なし） */}
            <header className="h-13 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {viewport === 'mobile' && (
                  <span
                    className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                    style={{ backgroundColor: accentColor, color: accentForeground }}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                  </span>
                )}
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  {proposal === 'B' ? `TULIPS / ${navTitle}` : navTitle}
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="hidden sm:inline font-medium">
                  {screen === 'teacher_all'
                    ? '教員'
                    : screen === 'system_all'
                    ? '管理者'
                    : '生徒 · 山田 太郎'}
                </span>
                <Sun className="w-4 h-4" />
              </div>
            </header>

            {/* プレビュー画面本体 */}
            <div className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto">
              {screen === 'student_home' && (
                <div className="space-y-4">
                  {/* 重視する科目：枠なしテキスト行（案A）/ コンパクト行（案B・C） */}
                  <div
                    className={
                      proposal === 'A'
                        ? 'pb-3 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between'
                        : `${surfaceClass} px-4 py-2.5 flex items-center justify-between`
                    }
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <Bookmark className="w-3.5 h-3.5 text-zinc-400" />
                      <span className="text-zinc-500 dark:text-zinc-400">重視する科目</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">数学</span>
                    </div>
                    <span className="text-xs font-semibold cursor-pointer" style={{ color: accentColor }}>
                      変更
                    </span>
                  </div>

                  {/* 4指標：案Aは1枚の白バンド＋divide分割、案B/Cは1階層カード */}
                  {proposal === 'A' ? (
                    <div className={`${surfaceClass} grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/80 dark:divide-zinc-800 tabular-nums`}>
                      <div className="p-4">
                        <div className="text-xs text-zinc-500">今週の学習</div>
                        <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mt-1 font-mono">
                          10時間50分
                        </div>
                      </div>
                      <div className="p-4 flex items-center justify-between">
                        <div>
                          <div className="text-xs text-zinc-500">週間目標</div>
                          <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mt-1 font-mono">
                            15時間
                          </div>
                        </div>
                        <span className="text-xs font-bold font-mono" style={{ color: accentColor }}>
                          72%
                        </span>
                      </div>
                      <div className="p-4">
                        <div className="text-xs text-zinc-500">今日</div>
                        <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mt-1 font-mono">
                          1時間45分
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="text-xs text-zinc-500">連続日数</div>
                        <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mt-1 font-mono">
                          12日
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                      {[
                        { label: '今週の学習', value: '10h 50m', icon: Clock },
                        { label: '週間目標 (72%)', value: '15h 00m', icon: Target },
                        { label: '今日の学習', value: '01h 45m', icon: Calendar },
                        { label: '連続日数', value: '12 日', icon: Flame },
                      ].map((kpi) => {
                        const KIcon = kpi.icon;
                        return (
                          <div key={kpi.label} className={`${surfaceClass} p-3.5`}>
                            <div className="flex items-center justify-between text-[11px] text-zinc-500">
                              <span>{kpi.label}</span>
                              <KIcon className="w-3.5 h-3.5" style={{ color: accentColor }} />
                            </div>
                            <div
                              className={`text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1.5 ${
                                proposal === 'B' ? 'font-mono' : ''
                              }`}
                            >
                              {kpi.value}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 週間グラフ & タスク・記録の整理 */}
                  <div className={`${surfaceClass} p-4 space-y-3`}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        今週の学習時間推移
                      </span>
                      <span className="text-xs font-semibold flex items-center gap-0.5" style={{ color: accentColor }}>
                        統計詳細 <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="h-28 flex items-end justify-between gap-2 pt-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
                      {[45, 80, 30, 120, 65, 95, 50].map((val, idx) => (
                        <div key={idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                          <div
                            className={`w-full max-w-[26px] ${
                              proposal === 'B' ? 'rounded-t-xs' : 'rounded-t-md'
                            }`}
                            style={{
                              height: `${Math.round((val / 120) * 100)}%`,
                              backgroundColor: idx === 3 ? accentColor : '#3b82f6',
                            }}
                          />
                          <span className="text-[10px] text-zinc-500">
                            {['月', '火', '水', '木', '金', '土', '日'][idx]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 二重カード撤去したタスク行リスト */}
                  <div className={`${surfaceClass} divide-y divide-zinc-200/70 dark:divide-zinc-800`}>
                    <div className="px-4 py-3 flex items-center justify-between">
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        本日のタスク · 日割りノルマ
                      </span>
                      <span className="text-xs font-semibold" style={{ color: accentColor }}>
                        計画管理へ ›
                      </span>
                    </div>
                    {[
                      { name: 'チャート式 基礎からの数学II+B', quota: '本日 8問', remain: 'あと4日' },
                      { name: 'システム英単語 5訂版', quota: '本日 50語', remain: 'あと7日' },
                    ].map((row) => (
                      <div key={row.name} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {row.name}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            数学 · {row.remain}
                          </div>
                        </div>
                        <span
                          className="text-xs font-bold shrink-0 tabular-nums"
                          style={{ color: accentColor }}
                        >
                          {row.quota}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {screen === 'student_record' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bookmark className="w-4 h-4 fill-current" style={{ color: accentColor }} />
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        周回中
                      </span>
                      <span className="text-xs text-zinc-400 tabular-nums">2冊</span>
                    </div>
                    <span className="text-xs font-semibold" style={{ color: accentColor }}>
                      教材を編集
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {['チャート式 数学II+B', 'システム英単語'].map((title) => (
                      <div key={title} className={`${surfaceClass} p-3 space-y-2`}>
                        <div className="w-14 h-20 mx-auto rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-[10px] text-zinc-500 text-center px-1">
                          表紙
                        </div>
                        <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                          {title}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 記録シート（全案共通の洗練仕様） */}
                  <div className={`${surfaceClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
                    <div className="px-4 py-2.5 flex items-center justify-between text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      <span>× 記録の入力（全画面シートイメージ）</span>
                      <span style={{ color: accentColor }}>記録</span>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-3 text-xs">
                        <Calendar className="w-4 h-4 text-zinc-400" />
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                          2026年12月8日（火）
                        </span>
                      </div>
                      <span className="text-xs font-bold" style={{ color: accentColor }}>
                        今日
                      </span>
                    </div>
                    <div className="px-4 py-3 flex items-center gap-3 text-xs">
                      <Clock className="w-4 h-4 text-zinc-400" />
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        00 hh : 45 mm
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {screen === 'student_stats' && (
                <div className="space-y-4">
                  {/* 二重カードを廃止した期間別サマリー */}
                  <div className={`${surfaceClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
                    <div className="px-4 py-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      期間別 学習時間合計（入れ子枠なし）
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 tabular-nums">
                      {[
                        { label: '今日', val: '1時間45分', note: '本日分' },
                        { label: '今月', val: '24時間10分', note: '当月合計' },
                        { label: '今年度', val: '312時間20分', note: '4月〜現在' },
                        { label: '累計', val: '485時間00分', note: '利用開始以降' },
                      ].map((row) => (
                        <div key={row.label} className="p-4">
                          <div className="text-xs text-zinc-500">{row.label}</div>
                          <div
                            className={`text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1 ${
                              proposal === 'B' ? 'font-mono' : ''
                            }`}
                          >
                            {row.val}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">{row.note}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 履歴テーブル */}
                  <div className={`${surfaceClass} overflow-hidden`}>
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      学習記録一覧
                    </div>
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 tabular-nums">
                      {[
                        { date: '2026-12-08', book: 'チャート式 数学II+B', min: '45分', method: '手動' },
                        { date: '2026-12-07', book: 'システム英単語', min: '30分', method: 'タイマー' },
                      ].map((r, i) => (
                        <div key={i} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-zinc-500 shrink-0">{r.date}</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate flex-1">
                            {r.book}
                          </span>
                          <span className="font-bold text-zinc-900 dark:text-zinc-100 shrink-0">
                            {r.min}
                          </span>
                          <span className="text-[11px] text-zinc-400 shrink-0">{r.method}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {screen === 'teacher_all' && (
                <div className="space-y-4">
                  <div className={`${surfaceClass} p-3 flex flex-wrap items-center justify-between gap-2`}>
                    <div className="flex items-center gap-2 text-zinc-400 text-xs">
                      <Search className="w-4 h-4" />
                      <span>氏名・クラスで検索...</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-zinc-500">全クラス</span>
                      <span
                        className="px-3 py-1.5 rounded-lg font-bold"
                        style={{ backgroundColor: accentColor, color: accentForeground }}
                      >
                        + 課題を配信
                      </span>
                    </div>
                  </div>

                  <div className={`${surfaceClass} divide-y divide-zinc-200 dark:divide-zinc-800 tabular-nums`}>
                    <div className="px-4 py-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      生徒別 学習状況サマリー
                    </div>
                    {[
                      { name: '山田 太郎', cls: '2年1組', week: '10h 50m', taskPct: '78%' },
                      { name: '佐藤 花子', cls: '2年1組', week: '14h 20m', taskPct: '92%' },
                      { name: '鈴木 一郎', cls: '2年2組', week: '6h 15m', taskPct: '45%' },
                    ].map((st) => (
                      <div key={st.name} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-zinc-900 dark:text-zinc-100">{st.name}</div>
                          <div className="text-[11px] text-zinc-500">{st.cls}</div>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                          <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                            今週 {st.week}
                          </span>
                          <span className="font-mono font-bold" style={{ color: accentColor }}>
                            課題 {st.taskPct}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {screen === 'system_all' && (
                <div className="space-y-4">
                  {/* 他画面とトーンを統一したシステム管理ヘッダー（極端な紺色独立バナーを解消） */}
                  <div className={`${surfaceClass} p-4 flex flex-wrap items-center justify-between gap-3`}>
                    <div className="flex items-center gap-3">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${accentColor}1a`, color: accentColor }}
                      >
                        <Shield className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          システム管理・アカウント一覧
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          ライト／ダーク両方と馴染む統一サーフェス設計
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 同期正常
                    </span>
                  </div>

                  <div className={`${surfaceClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
                    {[
                      { name: '管理者ユーザー', role: 'システム管理者', meta: '全権限' },
                      { name: '田中 先生', role: '教員', meta: '2学年団 · 数学' },
                      { name: '山田 太郎', role: '生徒', meta: '2年1組 12番' },
                    ].map((u) => (
                      <div key={u.name} className="px-4 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-zinc-900 dark:text-zinc-100">{u.name}</div>
                          <div className="text-[11px] text-zinc-500">
                            {u.role} · {u.meta}
                          </div>
                        </div>
                        <span className="text-xs font-semibold" style={{ color: accentColor }}>
                          編集
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
