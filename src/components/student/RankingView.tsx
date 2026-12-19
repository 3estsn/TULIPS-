/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, RefreshCw, Trophy, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  RANK_TIERS_DESC,
  RankTier,
  buildUserRankSummary,
  getFiscalYearRange,
  isSafeAvatarUrl,
  reassignRankingPositions,
} from '../../utils/rankCalculator.ts';
import { RankingSnapshot, loadRankingSnapshot } from '../../utils/rankingLoader.ts';
import { formatMinutes } from '../../utils/timeFormat.ts';

type GradeFilter = 'all' | '1' | '2' | '3';

const GRADE_OPTIONS: { value: GradeFilter; label: string }[] = [
  { value: 'all', label: '全学年' },
  { value: '1', label: '1年' },
  { value: '2', label: '2年' },
  { value: '3', label: '3年' },
];

function formatGradeClass(grade?: number, classRoom?: string): string {
  if (grade && classRoom) return `${grade}年${classRoom}`;
  if (grade) return `${grade}年`;
  if (classRoom) return classRoom;
  return '学年・クラス未設定';
}

export interface RankSquareBadgeProps {
  rank: RankTier;
  size: 'sm' | 'md' | 'lg';
  accentColor: string;
}

/**
 * 段位名を四角で囲んだアイコン。
 * 原点・初志・級位・段位・刻励位を落ち着いたモノクロの枠とコントラストで表現する。
 */
export const RankSquareBadge: React.FC<RankSquareBadgeProps> = ({ rank, size, accentColor }) => {
  const isThreeChars = rank.name.length >= 3;

  const sizeClasses =
    size === 'lg'
      ? 'w-20 h-20 sm:w-24 sm:h-24 rounded-md p-1'
      : size === 'md'
      ? 'w-11 h-11 rounded-sm p-0.5'
      : 'w-9 h-9 sm:w-10 sm:h-10 rounded-sm p-0.5';

  const groupClasses =
    rank.group === 'novice'
      ? 'bg-zinc-50 dark:bg-zinc-900 border-2 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
      : rank.group === 'kyu'
      ? 'bg-white dark:bg-zinc-950 border-2 border-zinc-500 dark:border-zinc-400 text-zinc-900 dark:text-zinc-100'
      : rank.group === 'dan'
      ? 'bg-zinc-900 dark:bg-zinc-100 border-2 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-950'
      : 'bg-zinc-950 dark:bg-zinc-50 border-2 text-white dark:text-zinc-950';

  const innerFrameClasses =
    rank.group === 'dan'
      ? 'border border-white/25 dark:border-zinc-950/25'
      : rank.group === 'master'
      ? 'border border-white/40 dark:border-zinc-950/40'
      : rank.group === 'kyu' && size === 'lg'
      ? 'border border-zinc-200 dark:border-zinc-700'
      : '';

  const nameClasses =
    size === 'lg'
      ? isThreeChars
        ? 'text-lg sm:text-xl font-extrabold tracking-tight leading-none whitespace-nowrap'
        : 'text-xl sm:text-2xl font-extrabold tracking-tight leading-none whitespace-nowrap'
      : size === 'md'
      ? isThreeChars
        ? 'text-[10px] font-extrabold leading-none whitespace-nowrap'
        : 'text-xs font-extrabold leading-none whitespace-nowrap'
      : isThreeChars
      ? 'text-[9px] sm:text-[10px] font-extrabold leading-none whitespace-nowrap'
      : 'text-[11px] sm:text-xs font-extrabold leading-none whitespace-nowrap';

  const masterBorderStyle = rank.group === 'master' ? { borderColor: accentColor } : undefined;

  return (
    <div
      className={`shrink-0 flex items-center justify-center select-none ${sizeClasses} ${groupClasses}`}
      style={masterBorderStyle}
      aria-label={`段位 ${rank.name} ボーナス${rank.bonus}倍`}
    >
      <div
        className={`w-full h-full flex flex-col items-center justify-center rounded-xs ${innerFrameClasses}`}
      >
        {size === 'lg' && (
          <span className="text-[10px] font-semibold tracking-widest opacity-60 mb-1 leading-none">
            段位
          </span>
        )}
        <span className={nameClasses}>{rank.name}</span>
        {size === 'lg' && (
          <span className="text-[11px] font-mono tabular-nums font-semibold opacity-75 mt-1 leading-none">
            ×{rank.bonus}
          </span>
        )}
      </div>
    </div>
  );
};

interface PositionIndicatorProps {
  position: number;
}

const PositionIndicator: React.FC<PositionIndicatorProps> = ({ position }) => {
  if (position === 1) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-mono tabular-nums text-xs font-extrabold">
        1
      </span>
    );
  }
  if (position === 2) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-sm border-2 border-zinc-500 dark:border-zinc-400 text-zinc-900 dark:text-zinc-100 font-mono tabular-nums text-xs font-extrabold">
        2
      </span>
    );
  }
  if (position === 3) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-sm border border-zinc-300 dark:border-zinc-600 text-zinc-700 dark:text-zinc-200 font-mono tabular-nums text-xs font-bold">
        3
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center min-w-[1.75rem] font-mono tabular-nums text-xs sm:text-sm font-semibold text-zinc-500 dark:text-zinc-400">
      {position}
    </span>
  );
};

export const RankingView: React.FC = () => {
  const { currentUser, currentJstDate, stats, accentColor } = useApp();

  const [snapshot, setSnapshot] = useState<RankingSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [isRuleModalOpen, setIsRuleModalOpen] = useState<boolean>(false);
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Set<string>>(() => new Set());

  const currentRange = useMemo(() => getFiscalYearRange(currentJstDate), [currentJstDate]);

  const fetchSnapshot = useCallback(
    async (manual = false) => {
      if (manual) {
        setIsRefreshing(true);
      }
      try {
        const next = await loadRankingSnapshot(currentUser, currentJstDate);
        setSnapshot(next);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [currentUser, currentJstDate]
  );

  useEffect(() => {
    let active = true;
    setIsLoading((prev) => (snapshot ? prev : true));
    loadRankingSnapshot(currentUser, currentJstDate)
      .then((next) => {
        if (active) {
          setSnapshot(next);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setIsLoading(false);
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.name, currentUser?.grade, currentUser?.classRoom, currentUser?.avatarUrl, currentJstDate, stats?.thisFiscalYear.totalMinutes, stats?.cumulative.totalMinutes]);

  useEffect(() => {
    const handleSync = () => {
      void fetchSnapshot(false);
    };
    window.addEventListener('tulips:record_added', handleSync);
    window.addEventListener('tulips:record_deleted', handleSync);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('tulips_sync');
      channel.onmessage = (event) => {
        const type = event.data?.type;
        if (type === 'record_added' || type === 'record_deleted') {
          handleSync();
        }
      };
    } catch {}

    return () => {
      window.removeEventListener('tulips:record_added', handleSync);
      window.removeEventListener('tulips:record_deleted', handleSync);
      if (channel) {
        try {
          channel.close();
        } catch {}
      }
    };
  }, [fetchSnapshot]);

  useEffect(() => {
    if (!isRuleModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsRuleModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRuleModalOpen]);

  const allEntries = snapshot?.entries ?? [];
  const activeRange = snapshot?.range ?? currentRange;
  const selfSummary = snapshot?.selfSummary ?? buildUserRankSummary(0, 0);
  const selfPosition = snapshot?.selfPosition ?? null;
  const isIncludedInLeaderboard = snapshot?.isIncludedInLeaderboard ?? currentUser?.role === 'student';

  const gradeFilteredEntries = useMemo(() => {
    if (gradeFilter === 'all') return allEntries;
    const targetGrade = Number(gradeFilter);
    return allEntries.filter((entry) => entry.grade === targetGrade);
  }, [allEntries, gradeFilter]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const entry of gradeFilteredEntries) {
      if (entry.classRoom) set.add(entry.classRoom);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
  }, [gradeFilteredEntries]);

  useEffect(() => {
    if (classFilter !== 'all' && !availableClasses.includes(classFilter)) {
      setClassFilter('all');
    }
  }, [availableClasses, classFilter]);

  const isFiltered = gradeFilter !== 'all' || classFilter !== 'all';

  const displayedRows = useMemo(() => {
    const narrowed =
      classFilter === 'all'
        ? gradeFilteredEntries
        : gradeFilteredEntries.filter((entry) => entry.classRoom === classFilter);
    const reranked = reassignRankingPositions(narrowed);
    return reranked.map((entry, idx) => ({
      entry,
      overallPosition: narrowed[idx].position,
    }));
  }, [gradeFilteredEntries, classFilter]);

  const handleAvatarError = useCallback((userId: string) => {
    setBrokenAvatarIds((prev) => {
      if (prev.has(userId)) return prev;
      const next = new Set(prev);
      next.add(userId);
      return next;
    });
  }, []);

  const hasMinimalVisibleProgress =
    !selfSummary.isMaxRank &&
    selfSummary.pointsIntoCurrentRank > 0 &&
    selfSummary.progressPercent === 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ページ見出し・期間・操作ボタン */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            ランキング
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
            {activeRange.fiscalYear}年度 · {activeRange.fiscalYear}/4/1〜{activeRange.fiscalYear + 1}/3/31
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsRuleModalOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-md text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Award className="w-4 h-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span>段位・倍率一覧</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchSnapshot(true)}
            disabled={isRefreshing}
            aria-label="ランキングを更新"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-md text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 text-zinc-500 dark:text-zinc-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">更新</span>
          </button>
        </div>
      </div>

      {/* 自分の現在の段位・ポイント サマリーカード */}
      <section
        aria-label="現在のあなたの段位とポイント"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-6"
      >
        <div className="flex items-start gap-4 sm:gap-5">
          <RankSquareBadge rank={selfSummary.rank} size="lg" accentColor={accentColor} />

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
                {currentUser?.name || 'ログイン中'}
                <span className="mx-1.5">·</span>
                {currentUser?.role === 'system'
                  ? '管理者プレビュー'
                  : formatGradeClass(currentUser?.grade, currentUser?.classRoom)}
              </div>

              <div className="text-xs font-semibold font-mono tabular-nums text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                {isIncludedInLeaderboard ? (
                  isLoading && !snapshot ? (
                    <span className="text-zinc-400 dark:text-zinc-500">集計中...</span>
                  ) : (
                    <>
                      全体{' '}
                      <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
                        {selfPosition ?? '-'}位
                      </span>
                      <span className="text-zinc-400 dark:text-zinc-500 font-normal">
                        {' '}
                        / {allEntries.length}名
                      </span>
                    </>
                  )
                ) : (
                  <span className="text-zinc-500 dark:text-zinc-400 font-sans font-normal">
                    生徒のみ順位集計
                  </span>
                )}
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex items-baseline">
                <span className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50">
                  {selfSummary.points.toLocaleString()}
                </span>
                <span className="text-sm font-bold text-zinc-500 dark:text-zinc-400 ml-1.5">
                  pt
                </span>
              </div>

              <div className="text-xs text-zinc-600 dark:text-zinc-300 font-mono tabular-nums">
                <span className="font-sans text-zinc-500 dark:text-zinc-400">段位ボーナス</span>{' '}
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  ×{selfSummary.rank.bonus}
                </span>
                <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
                <span className="font-sans text-zinc-500 dark:text-zinc-400">今年度</span>{' '}
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  {formatMinutes(selfSummary.fiscalYearMinutes)}
                </span>
              </div>
            </div>

            {/* 横向きポイント進捗バー */}
            <div className="mt-3.5 sm:mt-4">
              <div
                role="progressbar"
                aria-label="次の段位までのポイント進捗"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={selfSummary.progressPercent}
                className="w-full h-3 rounded-sm bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 overflow-hidden"
              >
                <div
                  className="h-full rounded-xs transition-[width] duration-300 ease-out"
                  style={{
                    width: hasMinimalVisibleProgress ? '2px' : `${selfSummary.progressPercent}%`,
                    backgroundColor: accentColor,
                  }}
                />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
                {selfSummary.isMaxRank || !selfSummary.nextRank ? (
                  <>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      最高段位到達 · {selfSummary.rank.name}（×{selfSummary.rank.bonus}）
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-zinc-700 dark:text-zinc-200">
                      100%
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-zinc-600 dark:text-zinc-300">
                      次の段位:{' '}
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {selfSummary.nextRank.name}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400 ml-1">
                        ×{selfSummary.nextRank.bonus}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                      あと {selfSummary.pointsToNextRank.toLocaleString()} pt（{selfSummary.progressPercent}%）
                    </span>
                  </>
                )}
              </div>

              {!selfSummary.isMaxRank && selfSummary.nextRank && (
                <div className="mt-0.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
                  <span>{selfSummary.rank.minPoints.toLocaleString()} pt</span>
                  <span>{selfSummary.nextRank.minPoints.toLocaleString()} pt</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <p className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          計算式: 勉強時間(分) × 段位ボーナス × 記録時刻倍率（0:00〜4:30 ×0.8 / 4:31〜8:30 ×1.3 / 端数切捨） · 毎年4月1日に段位とポイントをリセットします。
        </p>
      </section>

      {/* 学年・クラス絞り込みバー */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="学年フィルター"
            className="inline-flex items-center p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            {GRADE_OPTIONS.map((option) => {
              const active = gradeFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setGradeFilter(option.value)}
                  className={`min-h-[34px] px-3 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {availableClasses.length >= 2 && (
            <select
              aria-label="クラスフィルター"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-[38px] px-2.5 rounded-md text-xs font-semibold bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 cursor-pointer"
            >
              <option value="all">全クラス</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          )}
        </div>

        <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
          {displayedRows.length}名表示
        </span>
      </div>

      {/* ランキング一覧 */}
      <section
        aria-label="生徒ランキング一覧"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden"
      >
        <div className="hidden sm:grid sm:grid-cols-[3.5rem_minmax(0,1fr)_13.5rem_8rem] items-center px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900/80 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
          <div className="text-center">順位</div>
          <div>生徒</div>
          <div>段位・ポイント</div>
          <div className="text-right">今年度勉強時間</div>
        </div>

        {isLoading && !snapshot ? (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="flex items-center gap-3 px-4 py-3.5 animate-pulse">
                <div className="w-7 h-7 rounded-sm bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                <div className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="h-3.5 w-32 rounded bg-zinc-100 dark:bg-zinc-800" />
                  <div className="h-3 w-20 rounded bg-zinc-100 dark:bg-zinc-800" />
                </div>
                <div className="w-9 h-9 rounded-sm bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                <div className="w-16 h-4 rounded bg-zinc-100 dark:bg-zinc-800 shrink-0" />
              </div>
            ))}
          </div>
        ) : displayedRows.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-2">
            <Trophy className="w-6 h-6 mx-auto text-zinc-300 dark:text-zinc-600" />
            <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              {isFiltered ? '条件に一致する生徒がいません' : '表示できるランキングデータがありません'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {isFiltered
                ? '学年やクラスの絞り込みを変更してお試しください。'
                : '学習時間を記録すると今年度のポイントと段位が集計されます。'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {displayedRows.map(({ entry, overallPosition }) => {
              const isSelf = currentUser?.id === entry.userId;
              const showAvatar = isSafeAvatarUrl(entry.avatarUrl) && !brokenAvatarIds.has(entry.userId);
              const gradeClassLabel = formatGradeClass(entry.grade, entry.classRoom);
              const studyTimeLabel = formatMinutes(entry.fiscalYearMinutes);

              return (
                <li
                  key={entry.userId}
                  className={
                    isSelf
                      ? 'bg-zinc-100/75 dark:bg-zinc-800/55'
                      : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/25 transition-colors'
                  }
                >
                  {/* デスクトップ行レイアウト */}
                  <div className="hidden sm:grid sm:grid-cols-[3.5rem_minmax(0,1fr)_13.5rem_8rem] items-center px-4 py-3 gap-2">
                    <div className="flex flex-col items-center justify-center">
                      <PositionIndicator position={entry.position} />
                      {isFiltered && (
                        <span className="text-[10px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 mt-0.5 whitespace-nowrap">
                          全体{overallPosition}位
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      {showAvatar ? (
                        <img
                          src={entry.avatarUrl}
                          alt={entry.name}
                          referrerPolicy="no-referrer"
                          onError={() => handleAvatarError(entry.userId)}
                          className="w-9 h-9 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center font-bold text-xs shrink-0">
                          {entry.name.charAt(0)}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {entry.name}
                          </span>
                          {isSelf && (
                            <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                              · あなた
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {gradeClassLabel}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 min-w-0">
                      <RankSquareBadge rank={entry.rank} size="sm" accentColor={accentColor} />
                      <div className="min-w-0">
                        <div className="flex items-baseline">
                          <span className="text-base font-extrabold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 leading-tight">
                            {entry.points.toLocaleString()}
                          </span>
                          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 ml-0.5">
                            pt
                          </span>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5">
                          {entry.rank.name} · ×{entry.rank.bonus}
                        </div>
                      </div>
                    </div>

                    <div className="text-right text-sm font-semibold font-mono tabular-nums text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                      {studyTimeLabel}
                    </div>
                  </div>

                  {/* モバイル行レイアウト（375px幅対応） */}
                  <div className="flex sm:hidden items-center gap-2.5 px-3 py-3">
                    <div className="w-7 flex flex-col items-center justify-center shrink-0">
                      <PositionIndicator position={entry.position} />
                    </div>

                    {showAvatar ? (
                      <img
                        src={entry.avatarUrl}
                        alt={entry.name}
                        referrerPolicy="no-referrer"
                        onError={() => handleAvatarError(entry.userId)}
                        className="w-9 h-9 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center font-bold text-xs shrink-0">
                        {entry.name.charAt(0)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1 min-w-0">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {entry.name}
                        </span>
                        {isSelf && (
                          <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                            · 自分
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate font-mono tabular-nums">
                        <span className="font-sans">{gradeClassLabel}</span>
                        {' · '}
                        {studyTimeLabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <RankSquareBadge rank={entry.rank} size="sm" accentColor={accentColor} />
                      <div className="text-right min-w-[4.5rem]">
                        <div className="text-sm font-extrabold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 leading-tight whitespace-nowrap">
                          {entry.points.toLocaleString()}
                          <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 ml-0.5">
                            pt
                          </span>
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5 whitespace-nowrap">
                          ×{entry.rank.bonus}
                          {isFiltered ? ` · 全${overallPosition}位` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 段位・倍率一覧モーダル */}
      {isRuleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rank-rules-modal-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setIsRuleModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
              <h2
                id="rank-rules-modal-title"
                className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50"
              >
                段位・倍率一覧
              </h2>
              <button
                type="button"
                onClick={() => setIsRuleModalOpen(false)}
                aria-label="閉じる"
                className="w-9 h-9 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
              <div className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                <p>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">獲得ポイント:</span>{' '}
                  基本勉強時間(分) × 段位ボーナス × 記録時刻倍率（小数点以下切り捨て・1分=1pt基準）
                </p>
                <p className="font-mono tabular-nums">
                  <span className="font-sans font-semibold text-zinc-900 dark:text-zinc-100">記録時刻倍率:</span>{' '}
                  0:00〜4:30 ×0.8 · 4:31〜8:30 ×1.3 · 8:31〜23:59 ×1.0
                </p>
                <p>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">集計期間:</span>{' '}
                  4月1日〜翌年3月31日を1期とし、翌年度に入ると段位・ポイントは原点（0pt）にリセットされます。
                </p>
                <p>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">記録の取り消し:</span>{' '}
                  勉強時間を後から削除すると、残りの記録を時系列に再計算し、その時点の段位倍率に応じてポイントと段位が更新されます。
                </p>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      <th className="text-left px-3 py-2">段位</th>
                      <th className="text-right px-3 py-2">ボーナス</th>
                      <th className="text-right px-3 py-2">時間目安</th>
                      <th className="text-right px-3 py-2">必要ポイント</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {RANK_TIERS_DESC.map((tier) => {
                      const isCurrent = tier.id === selfSummary.rank.id;
                      return (
                        <tr
                          key={tier.id}
                          className={
                            isCurrent
                              ? 'bg-zinc-100 dark:bg-zinc-800/70 font-semibold'
                              : ''
                          }
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5">
                              <RankSquareBadge rank={tier} size="sm" accentColor={accentColor} />
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {tier.name}
                              </span>
                              {isCurrent && (
                                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                                  · 現在
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                            ×{tier.bonus}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                            {tier.minHours.toLocaleString()}h〜
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                            {tier.minPoints.toLocaleString()}pt〜
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
