/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Clock,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext.tsx';
import {
  Material,
  StudyMethod,
  Subject,
  UserMaterialCategory,
  calculateTaskPace,
} from '../../../domain/models/index.ts';
import { services } from '../../../infrastructure/ServiceContainer.ts';
import { formatMinutes, formatTimerSeconds } from '../../../utils/timeFormat.ts';
import { MaterialCover } from './MaterialCover.tsx';

type InputMode = 'manual' | 'timer';

interface RecordEntrySheetProps {
  material: Material;
  initialSuggestedNote?: string;
  sourceTaskTitle?: string;
  onSelectMaterial: (material: Material) => void;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const RecordEntrySheet: React.FC<RecordEntrySheetProps> = ({
  material,
  initialSuggestedNote = '',
  sourceTaskTitle = '',
  onSelectMaterial,
  onClose,
  onSaved,
}) => {
  const {
    currentUser,
    subjects,
    materials,
    userCategories,
    studentTasks,
    setActiveTab,
    accentColor,
    accentForeground,
    refreshData,
    setLastRecordedSubjectId,
    globalTimer,
  } = useApp();

  const {
    timerType,
    setTimerType,
    timerSeconds,
    isRunning,
    targetMinutes,
    setTargetMinutes,
    countdownRemaining,
    countdownFinished,
    toggleTimer,
    resetTimer,
    setSelectedMaterialId: setGlobalTimerMaterialId,
  } = globalTimer;

  const [inputMode, setInputMode] = useState<InputMode>(() =>
    globalTimer.isRunning ||
    globalTimer.timerSeconds > 0 ||
    (globalTimer.timerType === 'countdown' &&
      globalTimer.countdownRemaining < globalTimer.targetMinutes * 60) ||
    globalTimer.countdownFinished
      ? 'timer'
      : 'manual'
  );
  const [recordDate, setRecordDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [durationHoursInput, setDurationHoursInput] = useState<string>('00');
  const [durationMinutesInput, setDurationMinutesInput] = useState<string>('45');
  const [notes, setNotes] = useState<string>(initialSuggestedNote);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitErrorMsg, setSubmitErrorMsg] = useState<string>('');
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(false);

  // タイマーが参照する現在教材IDを同期
  useEffect(() => {
    setGlobalTimerMaterialId(material.id);
  }, [material.id, setGlobalTimerMaterialId]);

  // 初回タスク引継ぎメモ反映
  useEffect(() => {
    if (initialSuggestedNote) {
      setNotes(initialSuggestedNote);
    }
  }, [initialSuggestedNote]);

  // Esc キーで閉じる（ピッカー表示時はピッカーを閉じる）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPickerOpen) {
          setIsPickerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPickerOpen, onClose]);

  const parsedHours = Math.min(24, Math.max(0, parseInt(durationHoursInput || '0', 10) || 0));
  const parsedMinutes = Math.max(0, parseInt(durationMinutesInput || '0', 10) || 0);
  const durationMinutes = Math.min(24 * 60, parsedHours * 60 + parsedMinutes);

  const applyDurationMinutes = (totalMins: number) => {
    const clamped = Math.min(24 * 60, Math.max(0, Math.floor(totalMins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    setDurationHoursInput(String(h).padStart(2, '0'));
    setDurationMinutesInput(String(m).padStart(2, '0'));
  };

  const handleHoursChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    if (digits === '') {
      setDurationHoursInput('');
      return;
    }
    const num = Math.min(24, parseInt(digits, 10));
    setDurationHoursInput(num === 24 ? '24' : digits);
    if (num === 24) {
      setDurationMinutesInput('00');
    }
  };

  const handleMinutesChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    if (digits === '') {
      setDurationMinutesInput('');
      return;
    }
    if (parsedHours >= 24) {
      setDurationMinutesInput('00');
      return;
    }
    setDurationMinutesInput(digits);
  };

  const normalizeDurationInputs = () => {
    const h = Math.min(24, Math.max(0, parseInt(durationHoursInput || '0', 10) || 0));
    const m = Math.max(0, parseInt(durationMinutesInput || '0', 10) || 0);
    const total = Math.min(24 * 60, h * 60 + m);
    applyDurationMinutes(total);
  };

  const timerElapsedSeconds =
    timerType === 'countup'
      ? timerSeconds
      : Math.max(0, targetMinutes * 60 - countdownRemaining);

  const canSubmit =
    !isSubmitting &&
    (inputMode === 'manual' ? durationMinutes > 0 : timerElapsedSeconds > 0 || countdownFinished);

  const subject: Subject | undefined = subjects.find((s) => s.id === material.subjectId);
  const belongsToCategories: UserMaterialCategory[] = userCategories.filter((c) =>
    c.materialIds.includes(material.id)
  );

  // この教材に関連する進行中のタスク
  const matchingActiveTasks = studentTasks
    .map((st) => ({ task: st, pace: calculateTaskPace(st) }))
    .filter(({ task, pace }) => !pace.isCompleted && task.materialId === material.id);

  const handleSaveRecord = async () => {
    if (!currentUser || !canSubmit) return;

    setSubmitErrorMsg('');
    setIsSubmitting(true);
    try {
      let finalMinutes = durationMinutes;
      let method: StudyMethod = 'manual';
      let dateToSave = recordDate || new Date().toISOString().split('T')[0];

      if (inputMode === 'timer') {
        finalMinutes = Math.max(1, Math.round(timerElapsedSeconds / 60));
        method = timerType === 'countup' ? 'timer_countup' : 'timer_countdown';
        dateToSave = new Date().toISOString().split('T')[0];
      }

      setLastRecordedSubjectId(material.subjectId);

      await services.studyRecordRepository.addRecord({
        userId: currentUser.id,
        subjectId: material.subjectId,
        materialId: material.id,
        materialName: material.name,
        date: dateToSave,
        durationMinutes: finalMinutes,
        notes: notes.trim() || undefined,
        method,
      });

      await refreshData();
      if (inputMode === 'timer') {
        resetTimer();
      }
      onSaved(`学習記録（${material.name}：${formatMinutes(finalMinutes)}）を保存しました。`);
    } catch (error) {
      console.error('Failed to save record:', error);
      setSubmitErrorMsg('学習記録の保存に失敗しました。通信状況をご確認のうえ再度お試しください。');
    } finally {
      setIsSubmitting(false);
    }
  };

  const todayIso = new Date().toISOString().split('T')[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-100 dark:bg-zinc-950 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="記録の入力"
    >
      {/* 上部固定バー（添付画像1準拠：× / 記録の入力 / 記録 ＆ 2分割タブ） */}
      <header className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 shrink-0 pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-3xl mx-auto px-2 sm:px-4 h-13 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="一覧へ戻る"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
              記録の入力
            </h1>
          </div>

          <button
            type="button"
            onClick={handleSaveRecord}
            disabled={!canSubmit}
            className="min-h-[44px] px-4 rounded-xl text-sm font-bold transition-opacity hover:opacity-80 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            style={{ color: accentColor }}
          >
            {isSubmitting ? '保存中...' : '記録'}
          </button>
        </div>

        {/* 手動入力 / ストップウォッチ 2分割タブ */}
        <div className="max-w-3xl mx-auto px-3 sm:px-4 pb-3">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-200/80 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => {
                setSubmitErrorMsg('');
                setInputMode('manual');
              }}
              className={`min-h-[36px] py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'manual'
                  ? 'bg-zinc-600 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              手動入力
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitErrorMsg('');
                setInputMode('timer');
              }}
              className={`min-h-[36px] py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'timer'
                  ? 'bg-zinc-600 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              ストップウォッチ
            </button>
          </div>
        </div>
      </header>

      {/* メインスクロールエリア */}
      <div className="flex-1 overflow-y-auto overscroll-contain pt-3 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] space-y-3">
        {submitErrorMsg && (
          <div className="max-w-3xl mx-auto px-3 sm:px-4">
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitErrorMsg}</span>
            </div>
          </div>
        )}

        {/* 進行中タスクがある場合の確認リンク（1行のみ） */}
        {(sourceTaskTitle || matchingActiveTasks.length > 0) && (
          <div className="max-w-3xl mx-auto px-3 sm:px-4">
            <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <CalendarCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate tabular-nums">
                  {matchingActiveTasks.length > 0
                    ? `進行中タスク: ${matchingActiveTasks[0].task.title}（残り ${matchingActiveTasks[0].pace.remainingItems}項目 · 本日目標 ${matchingActiveTasks[0].pace.dailyQuota}問）`
                    : `参照タスク: ${sourceTaskTitle}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setActiveTab('schedule');
                }}
                className="text-xs font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                style={{ color: accentColor }}
              >
                <span>計画・タスクへ</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Band 1: 教材 / 日付 / 時間（またはストップウォッチ） */}
        <section className="bg-white dark:bg-zinc-900 border-y border-zinc-200 dark:border-zinc-800">
          <div className="max-w-3xl mx-auto divide-y divide-zinc-200 dark:divide-zinc-800">
            {/* 教材行（タップで教材変更ピッカーを開く） */}
            <button
              type="button"
              onClick={() => setIsPickerOpen(true)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <MaterialCover material={material} subject={subject} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                    {material.name}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                    <span>{subject?.name || 'その他'}</span>
                    {belongsToCategories.length > 0 && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{belongsToCategories.map((c) => c.name).join(' · ')}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 text-xs font-semibold text-zinc-400 dark:text-zinc-500 shrink-0 whitespace-nowrap">
                <span>教材変更</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </button>

            {inputMode === 'manual' ? (
              <>
                {/* 日付行 */}
                <div className="px-4 py-2.5 flex items-center justify-between gap-3 min-h-[56px]">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Calendar className="w-5 h-5 text-zinc-400 dark:text-zinc-500 shrink-0" />
                    <div className="flex-1 max-w-[230px] relative h-[44px] min-h-[44px] box-border flex items-center justify-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus-within:border-zinc-500 dark:focus-within:border-zinc-400">
                      <input
                        id="record-study-date"
                        type="date"
                        aria-label="学習した日付"
                        value={recordDate}
                        onChange={(e) => setRecordDate(e.target.value)}
                        className="block w-full h-full min-w-0 max-w-full box-border px-7 bg-transparent text-zinc-900 dark:text-zinc-100 text-sm font-medium tabular-nums text-center focus:outline-hidden dark:[color-scheme:dark] [&::-webkit-date-and-time-value]:text-center [&::-webkit-date-and-time-value]:m-auto [&::-webkit-datetime-edit]:w-full [&::-webkit-datetime-edit]:text-center [&::-webkit-datetime-edit-fields-wrapper]:inline-flex [&::-webkit-datetime-edit-fields-wrapper]:justify-center [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-2.5 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecordDate(todayIso)}
                    className="min-h-[40px] px-2.5 rounded-lg text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
                    style={{ color: accentColor }}
                  >
                    今日
                  </button>
                </div>

                {/* 学習時間行（hh / mm 分割・日付と同高44px・サマリー非表示・0分警告維持） */}
                <div className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-zinc-400 dark:text-zinc-500 shrink-0" />
                    <div className="flex items-center gap-2 flex-1 max-w-[230px] min-w-0">
                      <div className="flex-1 min-w-0 h-[44px] min-h-[44px] box-border flex items-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus-within:border-zinc-500 dark:focus-within:border-zinc-400 px-2.5">
                        <input
                          id="record-duration-hours"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={2}
                          placeholder="00"
                          aria-label="学習時間（時間・h）"
                          value={durationHoursInput}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => handleHoursChange(e.target.value)}
                          onBlur={normalizeDurationInputs}
                          className="w-full h-full min-w-0 bg-transparent text-zinc-900 dark:text-zinc-100 text-sm font-mono font-semibold tabular-nums text-center focus:outline-hidden"
                        />
                        <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 shrink-0 ml-1 select-none">
                          hh
                        </span>
                      </div>
                      <span
                        className="text-sm font-bold text-zinc-400 dark:text-zinc-500 shrink-0 select-none"
                        aria-hidden="true"
                      >
                        :
                      </span>
                      <div className="flex-1 min-w-0 h-[44px] min-h-[44px] box-border flex items-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus-within:border-zinc-500 dark:focus-within:border-zinc-400 px-2.5">
                        <input
                          id="record-duration-minutes"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={2}
                          placeholder="00"
                          aria-label="学習時間（分・m）"
                          value={durationMinutesInput}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => handleMinutesChange(e.target.value)}
                          onBlur={normalizeDurationInputs}
                          className="w-full h-full min-w-0 bg-transparent text-zinc-900 dark:text-zinc-100 text-sm font-mono font-semibold tabular-nums text-center focus:outline-hidden"
                        />
                        <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 shrink-0 ml-1 select-none">
                          mm
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* クイック時間選択 */}
                  <div className="pl-8 flex flex-wrap gap-1.5">
                    {[15, 30, 45, 60, 90, 120].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => applyDurationMinutes(mins)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                          durationMinutes === mins
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {mins}分
                      </button>
                    ))}
                  </div>

                  {durationMinutes <= 0 && (
                    <span className="pl-8 text-xs block text-amber-600 dark:text-amber-400">
                      1分以上を入力してください
                    </span>
                  )}
                </div>
              </>
            ) : (
              /* タイマー（ストップウォッチ）モード */
              <div className="px-4 py-5 space-y-4">
                <div className="flex justify-center">
                  <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-800 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isRunning && timerType !== 'countup') {
                          setTimerType('countup');
                        }
                      }}
                      disabled={isRunning}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer disabled:cursor-not-allowed ${
                        timerType === 'countup'
                          ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      カウントアップ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isRunning && timerType !== 'countdown') {
                          setTimerType('countdown');
                        }
                      }}
                      disabled={isRunning}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer disabled:cursor-not-allowed ${
                        timerType === 'countdown'
                          ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      カウントダウン
                    </button>
                  </div>
                </div>

                {/* プリセット・案内（同一グリッドで高さ完全一致） */}
                <div className="grid">
                  <div
                    className={`col-start-1 row-start-1 flex flex-col items-center justify-center transition-opacity duration-150 ${
                      timerType === 'countdown' && !isRunning
                        ? 'opacity-100'
                        : 'opacity-0 invisible pointer-events-none select-none'
                    }`}
                    aria-hidden={!(timerType === 'countdown' && !isRunning)}
                  >
                    <div className="flex justify-center flex-wrap gap-2">
                      {[15, 25, 45, 50, 60, 90].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          tabIndex={timerType === 'countdown' && !isRunning ? 0 : -1}
                          onClick={() => setTargetMinutes(mins)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                            targetMinutes === mins
                              ? 'shadow-xs'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                          }`}
                          style={{
                            backgroundColor: targetMinutes === mins ? accentColor : undefined,
                            color: targetMinutes === mins ? accentForeground : undefined,
                          }}
                        >
                          {mins}分
                        </button>
                      ))}
                    </div>
                  </div>

                  {!(timerType === 'countdown' && !isRunning) && (
                    <div className="col-start-1 row-start-1 flex items-center justify-center text-center px-2">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {timerType === 'countup'
                          ? '開始ボタンを押すと 00:00 から経過時間を計測します'
                          : `目標 ${targetMinutes}分 のカウントダウンを計測中です`}
                      </p>
                    </div>
                  )}
                </div>

                {/* デジタル表示 */}
                <div className="text-center py-4">
                  <div className="font-mono tabular-nums whitespace-nowrap text-[2.75rem] sm:text-6xl leading-none font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {timerType === 'countup'
                      ? formatTimerSeconds(timerSeconds)
                      : formatTimerSeconds(countdownRemaining)}
                  </div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mt-3 tabular-nums">
                    {timerType === 'countup'
                      ? isRunning
                        ? '計測中...'
                        : '停止中'
                      : countdownFinished
                      ? '時間到達！学習完了です。'
                      : isRunning
                      ? `目標: ${targetMinutes}分`
                      : `目標: ${targetMinutes}分（開始でカウントダウン）`}
                  </div>
                </div>

                {/* 操作ボタン */}
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={toggleTimer}
                    className="min-h-[44px] px-6 py-2.5 rounded-2xl font-bold text-sm shadow-sm flex items-center gap-2 transition-transform hover:opacity-95 active:scale-95 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: accentForeground }}
                  >
                    {isRunning ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>一時停止</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>{timerElapsedSeconds > 0 ? '再開' : '計測開始'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={resetTimer}
                    className="min-w-[44px] min-h-[44px] rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
                    title="リセット"
                    aria-label="リセット"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                {(timerElapsedSeconds > 0 || countdownFinished) && (
                  <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
                    右上の「記録」ボタンから現在の計測時間を保存できます
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Band 2: 要点・ひとことメモ */}
        <section className="bg-white dark:bg-zinc-900 border-y border-zinc-200 dark:border-zinc-800">
          <div className="max-w-3xl mx-auto px-4 py-3.5">
            <label htmlFor="record-study-notes" className="sr-only">
              要点・ひとことメモ
            </label>
            <textarea
              id="record-study-notes"
              rows={7}
              placeholder="要点・ひとことメモ"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[180px] sm:min-h-[220px] resize-y bg-transparent text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-sm leading-relaxed focus:outline-hidden"
            />
          </div>
        </section>
      </div>

      {/* 教材切り替えピッカーモーダル */}
      {isPickerOpen && (
        <div
          className="fixed inset-0 z-60 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsPickerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="教材を変更"
            className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xl overflow-hidden max-h-[85dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                教材を変更
              </h2>
              <button
                type="button"
                onClick={() => setIsPickerOpen(false)}
                aria-label="閉じる"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4">
              {subjects.map((sub) => {
                const subMats = materials.filter((m) => m.subjectId === sub.id);
                if (subMats.length === 0) return null;
                return (
                  <div key={sub.id} className="space-y-1.5">
                    <div className="text-xs font-bold text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span>{sub.name}</span>
                    </div>
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                      {subMats.map((m) => {
                        const isCurrent = m.id === material.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              onSelectMaterial(m);
                              setIsPickerOpen(false);
                            }}
                            className={`w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              isCurrent
                                ? 'bg-zinc-100 dark:bg-zinc-800 font-bold'
                                : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                            }`}
                          >
                            <span className="text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 truncate">
                              {m.name}
                            </span>
                            {isCurrent && (
                              <span
                                className="text-[11px] font-bold shrink-0 whitespace-nowrap"
                                style={{ color: accentColor }}
                              >
                                選択中
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
