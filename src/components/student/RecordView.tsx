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
  Trash2,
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
    addMaterial,
    deleteMaterial,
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
  const [isMutatingMaterial, setIsMutatingMaterial] = useState<boolean>(false);
  const [confirmDeleteMaterialId, setConfirmDeleteMaterialId] = useState<string | null>(null);
  const [materialErrorMsg, setMaterialErrorMsg] = useState<string>('');
  const [materialFeedbackMsg, setMaterialFeedbackMsg] = useState<string>('');
  const newMaterialInputRef = useRef<HTMLInputElement | null>(null);
  const materialFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // 教材追加フォーム表示時に自動フォーカス
  useEffect(() => {
    if (isAddingNewMaterial) {
      newMaterialInputRef.current?.focus();
    }
  }, [isAddingNewMaterial]);

  // フィードバック用タイマーのクリーンアップ
  useEffect(() => {
    return () => {
      if (materialFeedbackTimerRef.current) {
        clearTimeout(materialFeedbackTimerRef.current);
      }
    };
  }, []);

  const showMaterialFeedback = (msg: string) => {
    setMaterialFeedbackMsg(msg);
    if (materialFeedbackTimerRef.current) {
      clearTimeout(materialFeedbackTimerRef.current);
    }
    materialFeedbackTimerRef.current = setTimeout(() => {
      setMaterialFeedbackMsg('');
    }, 3500);
  };

  // 新規教材追加処理
  const handleAddNewMaterial = async () => {
    const trimmed = customMaterialName.trim();
    if (!trimmed) {
      setMaterialErrorMsg('教材名を入力してください。');
      newMaterialInputRef.current?.focus();
      return;
    }
    if (isMutatingMaterial) return;

    const targetSubjectId = subjects.some((s) => s.id === selectedSubjectId)
      ? selectedSubjectId
      : subjects[0]?.id || 'math';

    const duplicate = materials.find(
      (m) => m.subjectId === targetSubjectId && m.name.trim() === trimmed
    );
    if (duplicate) {
      setMaterialErrorMsg('同じ名前の教材がすでに登録されています。');
      return;
    }

    setMaterialErrorMsg('');
    setIsMutatingMaterial(true);
    try {
      const created = await addMaterial({
        name: trimmed,
        subjectId: targetSubjectId,
        isDefault: false,
        materialCategory: 'workbook',
      });
      pendingMaterialOverrideRef.current = created.id;
      if (targetSubjectId !== selectedSubjectId) {
        setSelectedSubjectId(targetSubjectId);
      }
      setSelectedMaterialId(created.id);
      setCustomMaterialName('');
      setIsAddingNewMaterial(false);
      setConfirmDeleteMaterialId(null);
      showMaterialFeedback(`「${created.name}」を追加しました。`);
    } catch (e) {
      console.error('Failed to add material:', e);
      setMaterialErrorMsg(
        e instanceof Error && e.message
          ? e.message
          : '教材の追加に失敗しました。再度お試しください。'
      );
    } finally {
      setIsMutatingMaterial(false);
    }
  };

  // 選択中教材の削除処理（インライン2段階確認後に実行）
  const handleDeleteSelectedMaterial = async () => {
    if (!confirmDeleteMaterialId || isMutatingMaterial) return;
    const target = materials.find((m) => m.id === confirmDeleteMaterialId);
    if (!target) {
      setConfirmDeleteMaterialId(null);
      return;
    }

    setMaterialErrorMsg('');
    setIsMutatingMaterial(true);
    try {
      const ok = await deleteMaterial(target.id);
      if (!ok) {
        setMaterialErrorMsg('教材の削除に失敗しました。再度お試しください。');
        return;
      }
      if (pendingMaterialOverrideRef.current === target.id) {
        pendingMaterialOverrideRef.current = null;
      }
      const remaining = materials.filter(
        (m) => m.subjectId === selectedSubjectId && m.id !== target.id
      );
      setSelectedMaterialId(remaining.length > 0 ? remaining[0].id : '');
      setConfirmDeleteMaterialId(null);
      showMaterialFeedback(`「${target.name}」を削除しました。`);
    } catch (e) {
      console.error('Failed to delete material:', e);
      setMaterialErrorMsg('教材の削除に失敗しました。再度お試しください。');
    } finally {
      setIsMutatingMaterial(false);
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
  const selectedMaterial = filteredMaterials.find((m) => m.id === selectedMaterialId) || null;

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
                  onClick={() => {
                    setSelectedSubjectId(sub.id);
                    setConfirmDeleteMaterialId(null);
                    setMaterialErrorMsg('');
                  }}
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

        {/* 教材選択ドロップダウン & 追加・削除 */}
        <div>
          <div className="flex items-center justify-between mb-1.5 gap-2">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              使用教材
            </label>
            <button
              type="button"
              onClick={() => {
                setIsAddingNewMaterial((prev) => !prev);
                setConfirmDeleteMaterialId(null);
                setMaterialErrorMsg('');
              }}
              className="text-xs font-semibold hover:underline flex items-center space-x-1 cursor-pointer shrink-0"
              style={{ color: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingNewMaterial ? '教材選択に戻る' : '新しい教材を追加'}</span>
            </button>
          </div>

          {!isAddingNewMaterial ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 min-w-0">
                <select
                  value={selectedMaterialId}
                  onChange={(e) => {
                    setSelectedMaterialId(e.target.value);
                    setConfirmDeleteMaterialId(null);
                    setMaterialErrorMsg('');
                  }}
                  className="flex-1 min-w-0 h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-medium focus:outline-hidden focus:border-zinc-500 dark:focus:border-zinc-400"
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
                {selectedMaterial && (
                  <button
                    type="button"
                    disabled={isMutatingMaterial}
                    onClick={() => {
                      setMaterialErrorMsg('');
                      setConfirmDeleteMaterialId((prev) =>
                        prev === selectedMaterial.id ? null : selectedMaterial.id
                      );
                    }}
                    aria-label="選択中の教材を削除"
                    title="選択中の教材を削除"
                    className={`h-[44px] px-3 rounded-xl border shrink-0 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                      confirmDeleteMaterialId === selectedMaterial.id
                        ? 'border-rose-400 bg-rose-50 text-rose-600 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
                        : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/40'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {confirmDeleteMaterialId === selectedMaterialId && selectedMaterial && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-rose-800 dark:text-rose-200 min-w-0 break-all">
                    「{selectedMaterial.name}」を削除しますか？
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isMutatingMaterial}
                      onClick={() => setConfirmDeleteMaterialId(null)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={isMutatingMaterial}
                      onClick={handleDeleteSelectedMaterial}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      {isMutatingMaterial ? '削除中...' : '削除確定'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex gap-2 min-w-0">
              <input
                ref={newMaterialInputRef}
                type="text"
                placeholder="例: Focus Gold 数学II+B、古文単語帳など"
                value={customMaterialName}
                onChange={(e) => {
                  setCustomMaterialName(e.target.value);
                  if (materialErrorMsg) setMaterialErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleAddNewMaterial();
                  } else if (e.key === 'Escape') {
                    setIsAddingNewMaterial(false);
                    setMaterialErrorMsg('');
                  }
                }}
                disabled={isMutatingMaterial}
                className="flex-1 min-w-0 h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden focus:border-zinc-500 dark:focus:border-zinc-400 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={handleAddNewMaterial}
                disabled={isMutatingMaterial || !customMaterialName.trim()}
                className="h-[44px] px-4 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-opacity hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                {isMutatingMaterial ? '登録中...' : '登録'}
              </button>
            </div>
          )}

          {materialErrorMsg && (
            <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{materialErrorMsg}</span>
            </p>
          )}
          {materialFeedbackMsg && !materialErrorMsg && (
            <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{materialFeedbackMsg}</span>
            </p>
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
                className="block text-xs leading-4 font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5 whitespace-nowrap"
              >
                学習した日付
              </label>
              <div className="relative h-[44px] min-h-[44px] box-border flex items-center justify-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus-within:border-zinc-500 dark:focus-within:border-zinc-400">
                <input
                  id="record-study-date"
                  type="date"
                  value={recordDate}
                  onChange={(e) => setRecordDate(e.target.value)}
                  className="block w-full h-full min-w-0 max-w-full box-border px-7 bg-transparent text-zinc-900 dark:text-zinc-100 text-sm font-medium tabular-nums text-center focus:outline-hidden dark:[color-scheme:dark] [&::-webkit-date-and-time-value]:text-center [&::-webkit-date-and-time-value]:m-auto [&::-webkit-datetime-edit]:w-full [&::-webkit-datetime-edit]:text-center [&::-webkit-datetime-edit-fields-wrapper]:inline-flex [&::-webkit-datetime-edit-fields-wrapper]:justify-center [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-2.5 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                />
              </div>
            </div>

            {/* 学習時間入力（h / m 分割） */}
            <div className="min-w-0">
              <label className="block text-xs leading-4 font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5 whitespace-nowrap">
                学習時間（h : m）
              </label>
              <div className="flex items-center gap-2 min-w-0">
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
              {durationMinutes <= 0 && (
                <span className="text-xs mt-1.5 block text-amber-600 dark:text-amber-400">
                  1分以上を入力してください
                </span>
              )}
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
