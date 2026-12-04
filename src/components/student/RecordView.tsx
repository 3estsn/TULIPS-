/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  Play,
  Pause,
  RotateCcw,
  Plus,
  BookOpen,
  CheckCircle,
  Timer,
  Edit3,
  Calendar,
  AlertCircle,
  CalendarCheck,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { Material, StudyMethod, calculateTaskPace } from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import { formatMinutes, formatTimerSeconds } from '../../utils/timeFormat.ts';

type InputMode = 'manual' | 'timer';
type TimerType = 'countup' | 'countdown';

export const RecordView: React.FC = () => {
  const {
    currentUser,
    subjects,
    materials,
    studentTasks,
    setActiveTab,
    accentColor,
    accentForeground,
    refreshData,
    lastRecordedSubjectId,
    setLastRecordedSubjectId,
    pendingRecordContext,
    setPendingRecordContext,
    globalTimer,
  } = useApp();

  // 入力モード（手動入力 / タイマー計測）
  const [inputMode, setInputMode] = useState<InputMode>('manual');

  // 科目・教材選択状態（最後に記録した教科を初期値に採用し、数学固定を防止）
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () => pendingRecordContext?.subjectId || lastRecordedSubjectId || 'math'
  );
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    () => pendingRecordContext?.materialId || ''
  );
  const [customMaterialName, setCustomMaterialName] = useState<string>('');
  const [isAddingNewMaterial, setIsAddingNewMaterial] = useState<boolean>(false);

  // 手動入力フォーム（時間は hh / mm の2欄で管理）
  const [recordDate, setRecordDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [durationHoursInput, setDurationHoursInput] = useState<string>('00');
  const [durationMinutesInput, setDurationMinutesInput] = useState<string>('45');
  const [notes, setNotes] = useState<string>(() => pendingRecordContext?.suggestedNote || '');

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
  const [sourceTaskTitle, setSourceTaskTitle] = useState<string>(
    () => pendingRecordContext?.sourceTaskTitle || ''
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>('');

  const pendingMaterialOverrideRef = useRef<string | null>(
    pendingRecordContext?.materialId || null
  );

  // タスク計画画面などから渡された記録コンテキストを反映
  useEffect(() => {
    if (pendingRecordContext) {
      pendingMaterialOverrideRef.current = pendingRecordContext.materialId;
      setSelectedSubjectId(pendingRecordContext.subjectId);
      setSelectedMaterialId(pendingRecordContext.materialId);
      if (pendingRecordContext.suggestedNote) {
        setNotes(pendingRecordContext.suggestedNote);
      }
      if (pendingRecordContext.sourceTaskTitle) {
        setSourceTaskTitle(pendingRecordContext.sourceTaskTitle);
      }
      setPendingRecordContext(null);
    }
  }, [pendingRecordContext, setPendingRecordContext]);

  // グローバルタイマー状態の参照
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
  } = globalTimer;

  // 科目変更時に選択中教材を先頭にリセット（ただしタスクからの引継ぎ教材IDを優先保持）
  useEffect(() => {
    const available = materials.filter((m) => m.subjectId === selectedSubjectId);
    const overrideId = pendingMaterialOverrideRef.current;
    if (overrideId && available.some((m) => m.id === overrideId)) {
      setSelectedMaterialId(overrideId);
      pendingMaterialOverrideRef.current = null;
      return;
    }
    if (available.some((m) => m.id === selectedMaterialId)) {
      return;
    }
    if (available.length > 0) {
      setSelectedMaterialId(available[0].id);
    } else {
      setSelectedMaterialId('');
    }
  }, [selectedSubjectId, materials, selectedMaterialId]);

  // 新規教材追加処理
  const handleAddNewMaterial = async () => {
    if (!customMaterialName.trim()) return;
    try {
      const created = await services.materialRepository.addMaterial({
        name: customMaterialName.trim(),
        subjectId: selectedSubjectId,
        isDefault: false,
        materialCategory: 'workbook',
      });
      pendingMaterialOverrideRef.current = created.id;
      await refreshData();
      setSelectedMaterialId(created.id);
      setCustomMaterialName('');
      setIsAddingNewMaterial(false);
    } catch (e) {
      console.error(e);
    }
  };

  // 手動記録送信
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || isSubmitting) return;
    if (durationMinutes <= 0) return;

    const chosenMaterial = materials.find((m) => m.id === selectedMaterialId);
    const materialName = chosenMaterial ? chosenMaterial.name : '自習教材';

    setIsSubmitting(true);
    try {
      // 最後に記録した教科を保存（次回以降数学固定にならないように）
      setLastRecordedSubjectId(selectedSubjectId);

      await services.studyRecordRepository.addRecord({
        userId: currentUser.id,
        subjectId: selectedSubjectId,
        materialId: selectedMaterialId || 'custom',
        materialName,
        date: recordDate,
        durationMinutes,
        notes: notes.trim() || undefined,
        method: 'manual',
      });
      await refreshData();
      setSaveSuccessMsg(`学習記録（${materialName}：${formatMinutes(durationMinutes)}）を保存しました。`);
      setNotes('');
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (error) {
      console.error('Failed to save record:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // タイマー計測結果を記録
  const handleSaveTimerRecord = async () => {
    if (!currentUser || isSubmitting) return;

    let recordedMinutes = 0;
    let method: StudyMethod = 'timer_countup';

    if (timerType === 'countup') {
      recordedMinutes = Math.max(1, Math.round(timerSeconds / 60));
      method = 'timer_countup';
    } else {
      const elapsedSeconds = targetMinutes * 60 - countdownRemaining;
      recordedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
      method = 'timer_countdown';
    }

    const chosenMaterial = materials.find((m) => m.id === selectedMaterialId);
    const materialName = chosenMaterial ? chosenMaterial.name : 'タイマー計測学習';

    setIsSubmitting(true);
    try {
      // 最後に記録した教科を保存
      setLastRecordedSubjectId(selectedSubjectId);

      await services.studyRecordRepository.addRecord({
        userId: currentUser.id,
        subjectId: selectedSubjectId,
        materialId: selectedMaterialId || 'custom',
        materialName,
        date: new Date().toISOString().split('T')[0],
        durationMinutes: recordedMinutes,
        notes: notes.trim() || undefined,
        method,
      });
      await refreshData();
      setSaveSuccessMsg(`タイマー学習記録（${materialName}：${formatMinutes(recordedMinutes)}）を保存しました。`);
      resetTimer();
      setNotes('');
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (error) {
      console.error('Failed to save timer record:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredMaterials = materials.filter((m) => m.subjectId === selectedSubjectId);

  // 選択中の教材または教科に紐づくアクティブな学習タスク
  const matchingActiveTasks = studentTasks
    .map((st) => ({ task: st, pace: calculateTaskPace(st) }))
    .filter(
      ({ task, pace }) =>
        !pace.isCompleted &&
        (selectedMaterialId
          ? task.materialId === selectedMaterialId
          : task.subjectId === selectedSubjectId)
    );

  return (
    <div className="max-w-2xl mx-auto space-y-4 text-xs sm:text-sm">
      {/* ページタイトル */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100">
            学習を記録する
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            手動入力またはタイマー機能（カウントアップ/カウントダウン）で教材ごとの学習時間を記録します。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className="inline-flex items-center space-x-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:underline cursor-pointer"
        >
          <CalendarCheck className="w-3.5 h-3.5" />
          <span>計画・タスク管理へ</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {/* 完了通知メッセージ（タスクチェックへの戻り導線付き） */}
      {saveSuccessMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-medium">{saveSuccessMsg}</span>
          </div>
          {studentTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              <span>タスクの完了チェックへ進む</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 紐づく進行中学習タスクのコンテキスト表示 */}
      {(sourceTaskTitle || matchingActiveTasks.length > 0) && (
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2 text-xs min-w-0">
            <CalendarCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
            <div className="min-w-0">
              {matchingActiveTasks.length > 0 ? (
                <div className="font-semibold text-zinc-800 dark:text-zinc-200 truncate tabular-nums">
                  進行中タスク: {matchingActiveTasks[0].task.title}（残り{' '}
                  {matchingActiveTasks[0].pace.remainingItems}項目 · 本日目標{' '}
                  {matchingActiveTasks[0].pace.dailyQuota}問）
                </div>
              ) : (
                <div className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                  参照タスク: {sourceTaskTitle}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className="text-xs font-semibold hover:underline inline-flex items-center space-x-1 cursor-pointer shrink-0"
            style={{ color: accentColor }}
          >
            <span>タスクの進捗をチェック</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 共通: 教材・科目選択カード */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center space-x-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
          <BookOpen className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            学習する教科・教材を選択
          </h2>
        </div>

        {/* 科目選択ボタンリスト */}
        <div>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
            教科
          </label>
          <div className="flex flex-wrap gap-2">
            {subjects.map((sub) => {
              const isSelected = selectedSubjectId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'shadow-xs'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                  style={{
                    backgroundColor: isSelected ? accentColor : undefined,
                    color: isSelected ? accentForeground : undefined,
                  }}
                >
                  {sub.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* 教材選択ドロップダウン & 追加 */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              使用教材
            </label>
            <button
              type="button"
              onClick={() => setIsAddingNewMaterial(!isAddingNewMaterial)}
              className="text-xs font-semibold hover:underline flex items-center space-x-1 cursor-pointer"
              style={{ color: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingNewMaterial ? '教材選択に戻る' : '新しい教材を追加'}</span>
            </button>
          </div>

          {!isAddingNewMaterial ? (
            <select
              value={selectedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-medium focus:outline-hidden focus:ring-2"
              style={{ outlineColor: accentColor }}
            >
              {filteredMaterials.map((mat) => (
                <option key={mat.id} value={mat.id}>
                  {mat.name}
                </option>
              ))}
              {filteredMaterials.length === 0 && (
                <option value="">（登録された教材がありません。「新しい教材を追加」から登録してください）</option>
              )}
            </select>
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="例: Focus Gold 数学II+B、古文単語帳など"
                value={customMaterialName}
                onChange={(e) => setCustomMaterialName(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden focus:ring-2"
              />
              <button
                type="button"
                onClick={handleAddNewMaterial}
                className="px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                登録
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 入力方法切り替えタブ（手動入力 / タイマー計測） */}
      <div className="flex rounded-xl bg-zinc-100 dark:bg-zinc-800/80 p-1">
        <button
          type="button"
          onClick={() => setInputMode('manual')}
          className={`flex-1 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
            inputMode === 'manual'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Edit3 className="w-4 h-4" />
          <span>手動で時間を入力</span>
        </button>
        <button
          type="button"
          onClick={() => setInputMode('timer')}
          className={`flex-1 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
            inputMode === 'timer'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Timer className="w-4 h-4" />
          <span>タイマーで計測</span>
        </button>
      </div>

      {/* 手動入力モードのUI */}
      {inputMode === 'manual' && (
        <form onSubmit={handleManualSubmit} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* 日付選択 */}
            <div className="min-w-0">
              <label
                htmlFor="record-study-date"
                className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                学習した日付
              </label>
              <input
                id="record-study-date"
                type="date"
                value={recordDate}
                onChange={(e) => setRecordDate(e.target.value)}
                className="block w-full min-w-0 max-w-full box-border h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-medium tabular-nums focus:outline-hidden focus:border-zinc-500 dark:focus:border-zinc-400"
              />
            </div>

            {/* 学習時間入力（hh / mm 分割） */}
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                学習時間（hh : mm）
              </label>
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex-1 min-w-0 h-[42px] flex items-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus-within:border-zinc-500 dark:focus-within:border-zinc-400 px-2.5">
                  <input
                    id="record-duration-hours"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={2}
                    placeholder="00"
                    aria-label="学習時間（時間・hh）"
                    value={durationHoursInput}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => handleHoursChange(e.target.value)}
                    onBlur={normalizeDurationInputs}
                    className="w-full min-w-0 bg-transparent text-zinc-900 dark:text-zinc-100 text-sm font-mono font-semibold tabular-nums text-center focus:outline-hidden"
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
                <div className="flex-1 min-w-0 h-[42px] flex items-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus-within:border-zinc-500 dark:focus-within:border-zinc-400 px-2.5">
                  <input
                    id="record-duration-minutes"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={2}
                    placeholder="00"
                    aria-label="学習時間（分・mm）"
                    value={durationMinutesInput}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => handleMinutesChange(e.target.value)}
                    onBlur={normalizeDurationInputs}
                    className="w-full min-w-0 bg-transparent text-zinc-900 dark:text-zinc-100 text-sm font-mono font-semibold tabular-nums text-center focus:outline-hidden"
                  />
                  <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 shrink-0 ml-1 select-none">
                    mm
                  </span>
                </div>
              </div>
              <span
                className={`text-xs mt-1.5 block tabular-nums ${
                  durationMinutes > 0
                    ? 'text-zinc-500 dark:text-zinc-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {durationMinutes > 0
                  ? `表示: ${formatMinutes(durationMinutes)}（計 ${durationMinutes}分）`
                  : '1分以上を入力してください'}
              </span>
            </div>
          </div>

          {/* クイック時間加算ボタン */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
              クイック時間選択
            </label>
            <div className="flex flex-wrap gap-2">
              {[15, 30, 45, 60, 90, 120].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => applyDurationMinutes(mins)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    durationMinutes === mins
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {mins}分
                </button>
              ))}
            </div>
          </div>

          {/* メモ */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
              学習内容・進捗メモ（任意）
            </label>
            <textarea
              rows={3}
              placeholder="例: 三角関数のグラフ演習 p.42〜p.48、間違えたNo.3とNo.7を解き直し"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
            />
          </div>

          {/* 送信ボタン */}
          <button
            type="submit"
            disabled={isSubmitting || durationMinutes <= 0}
            className="w-full py-3 rounded-xl font-bold text-sm shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isSubmitting ? '保存中...' : 'この内容で学習を記録する'}
          </button>
        </form>
      )}

      {/* タイマー計測モードのUI */}
      {inputMode === 'timer' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
          {/* カウントアップ / カウントダウン切り替え */}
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

          {/* 目標分数プリセット領域（同一グリッドセルに重ね、カウントアップ/ダウン切替・計測中も高さを完全一致） */}
          <div className="grid">
            <div
              className={`col-start-1 row-start-1 flex flex-col items-center justify-center transition-opacity duration-150 ${
                timerType === 'countdown' && !isRunning
                  ? 'opacity-100'
                  : 'opacity-0 invisible pointer-events-none select-none'
              }`}
              aria-hidden={!(timerType === 'countdown' && !isRunning)}
            >
              <label className="block text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
                タイマー時間を選択（高校1コマ: 45〜50分 / ポモドーロ: 25分）
              </label>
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

          {/* タイマー大文字デジタル表示 */}
          <div className="text-center py-6">
            <div className="font-mono tabular-nums whitespace-nowrap text-[2.75rem] sm:text-7xl leading-none font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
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

          {/* コントロールボタン（スタート・一時停止・リセット） */}
          <div className="flex items-center justify-center space-x-4">
            <button
              type="button"
              onClick={toggleTimer}
              className="px-6 py-3 rounded-2xl font-bold text-sm shadow-md flex items-center space-x-2 transition-all duration-150 hover:opacity-95 active:scale-95 cursor-pointer"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              {isRunning ? (
                <>
                  <Pause className="w-5 h-5" />
                  <span>一時停止</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  <span>{timerSeconds > 0 || (timerType === 'countdown' && countdownRemaining < targetMinutes * 60) ? '再開' : '計測開始'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={resetTimer}
              className="p-3 rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="リセット"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>

          {/* メモ＆記録保存ボタン（計測終了時・停止時） */}
          {(timerSeconds > 0 || (timerType === 'countdown' && countdownRemaining < targetMinutes * 60) || countdownFinished) && (
            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  学習メモ・感想
                </label>
                <input
                  type="text"
                  placeholder="例: 単語テスト対策、集中できた"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveTimerRecord}
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl font-bold text-sm shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                {isSubmitting ? '保存中...' : 'タイマー計測した学習時間を記録する'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
