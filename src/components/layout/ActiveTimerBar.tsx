/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CheckCircle2, Pause, Play, Timer } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatTimerSeconds } from '../../utils/timeFormat.ts';

/**
 * 記録シートを閉じている間・アプリ再起動後に、継続中（または未保存）のタイマーを表示して戻るためのコンパクトな案内バー。
 * スクロール領域内の先頭に配置し、モバイルの固定ヘッダー／ボトムナビを圧迫しない。
 */
export const ActiveTimerBar: React.FC = () => {
  const {
    currentUser,
    isRecordSheetOpen,
    materials,
    globalTimer,
    accentColor,
    accentForeground,
    setPendingRecordContext,
    setActiveTab,
  } = useApp();

  if (
    !currentUser ||
    currentUser.role === 'teacher' ||
    isRecordSheetOpen ||
    !globalTimer.hasActiveTimer
  ) {
    return null;
  }

  const {
    timerType,
    timerSeconds,
    countdownRemaining,
    countdownFinished,
    isRunning,
    selectedMaterialId,
    selectedSubjectId,
    toggleTimer,
  } = globalTimer;

  const displaySeconds = timerType === 'countup' ? timerSeconds : countdownRemaining;
  const boundMaterial = selectedMaterialId
    ? materials.find((m) => m.id === selectedMaterialId)
    : undefined;

  const statusLabel = countdownFinished ? '時間到達' : isRunning ? '計測中' : '一時停止中';

  const handleOpenTimer = () => {
    if (boundMaterial) {
      setPendingRecordContext({
        subjectId: boundMaterial.subjectId || selectedSubjectId || 'other',
        materialId: boundMaterial.id,
        initialInputMode: 'timer',
      });
    } else if (selectedMaterialId) {
      setPendingRecordContext({
        subjectId: selectedSubjectId || 'other',
        materialId: selectedMaterialId,
        initialInputMode: 'timer',
      });
    }
    setActiveTab('record');
  };

  return (
    <div
      role="region"
      aria-label="タイマー計測状況"
      className="mb-3 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-2.5"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {countdownFinished ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        ) : (
          <Timer className="w-4 h-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
        )}
        <span className="font-mono tabular-nums text-sm font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0">
          {formatTimerSeconds(displaySeconds)}
        </span>
        <span className="text-xs text-zinc-600 dark:text-zinc-300 truncate min-w-0">
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">{statusLabel}</span>
          {boundMaterial && (
            <>
              <span className="mx-1.5 text-zinc-400" aria-hidden="true">
                ·
              </span>
              <span>{boundMaterial.name}</span>
            </>
          )}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!countdownFinished && (
          <button
            type="button"
            onClick={() => toggleTimer()}
            aria-label={isRunning ? 'タイマーを一時停止' : 'タイマーを再開'}
            title={isRunning ? '一時停止' : '再開'}
            className="min-w-[40px] min-h-[40px] rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center justify-center cursor-pointer transition-colors"
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
        )}
        <button
          type="button"
          onClick={handleOpenTimer}
          className="min-h-[40px] px-3.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer hover:opacity-95 transition-opacity"
          style={{ backgroundColor: accentColor, color: accentForeground }}
        >
          {countdownFinished ? '記録へ' : '開く'}
        </button>
      </div>
    </div>
  );
};
