/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Square,
  Trash2,
  Plus,
  Filter,
  CheckCircle2,
  ShieldCheck,
  Edit3,
  Timer,
  CalendarCheck,
  Award,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { StudentTask, calculateTaskPace } from '../../domain/models/index.ts';
import { resolvePracticeMaterialsForRegularTask } from '../../utils/taskScopeResolver.ts';
import { JST_TIME_ZONE } from '../../utils/jstDate.ts';
import { TaskScopeEditor } from './TaskScopeEditor.tsx';

export const PlannedView: React.FC = () => {
  const {
    studentTasks,
    currentJstDate,
    tasks: regularTestTasks,
    subjects,
    materials,
    accentColor,
    accentForeground,
    toggleTaskItemCompletion,
    deleteStudentTask,
    taskEditorIntent,
    setTaskEditorIntent,
    openTaskEditorFromRegularTask,
    openTaskEditorForExistingTask,
    navigateToRecordFromTask,
    pendingRegularTaskForStudentPlan,
    setPendingRegularTaskForStudentPlan,
  } = useApp();

  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'uncompleted' | 'completed'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (pendingRegularTaskForStudentPlan) {
      openTaskEditorFromRegularTask(pendingRegularTaskForStudentPlan);
      setPendingRegularTaskForStudentPlan(null);
    }
  }, [
    pendingRegularTaskForStudentPlan,
    openTaskEditorFromRegularTask,
    setPendingRegularTaskForStudentPlan,
  ]);

  useEffect(() => {
    if (studentTasks.length > 0) {
      if (!selectedTaskId || !studentTasks.find((t) => t.id === selectedTaskId)) {
        setSelectedTaskId(studentTasks[0].id);
      }
    } else {
      setSelectedTaskId('');
    }
  }, [studentTasks, selectedTaskId]);

  const activeTask = useMemo(() => {
    return studentTasks.find((t) => t.id === selectedTaskId) || studentTasks[0];
  }, [studentTasks, selectedTaskId]);

  const activePace = useMemo(() => {
    if (!activeTask) return null;
    return calculateTaskPace(activeTask, currentJstDate);
  }, [activeTask, currentJstDate]);

  const linkedRegularTaskForActive = useMemo(() => {
    if (!activeTask?.regularTestTaskId) return undefined;
    return regularTestTasks.find((rt) => rt.id === activeTask.regularTestTaskId);
  }, [activeTask, regularTestTasks]);

  const handleConfirmDelete = async (taskId: string) => {
    await deleteStudentTask(taskId);
    setConfirmDeleteId(null);
  };

  const displayedItems = useMemo(() => {
    if (!activeTask || !activePace) return [];
    const todayItemIds = new Set(activePace.todayItems.map((i) => i.id));

    return activeTask.items.filter((it) => {
      if (filterMode === 'today') return todayItemIds.has(it.id);
      if (filterMode === 'uncompleted') return !it.isCompleted;
      if (filterMode === 'completed') return it.isCompleted;
      return true;
    });
  }, [activeTask, activePace, filterMode]);

  const handleEditorSaved = (savedTask: StudentTask) => {
    setSelectedTaskId(savedTask.id);
    setTaskEditorIntent(null);
  };

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* 画面トップヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4">
        <div>
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            学習計画 & ペース管理 · 予備日自動計算
          </div>
          <h1 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
            定期テスト・日々の課題計画
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            参考書・問題集の演習範囲から不要な項目を除いて計画を作り、日割りノルマに沿って進捗をチェックできます。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (taskEditorIntent) {
                setTaskEditorIntent(null);
              } else {
                setTaskEditorIntent({ mode: 'create_custom' });
              }
            }}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md font-bold text-xs transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            <Plus className="w-4 h-4" />
            <span>{taskEditorIntent ? '編集フォームを閉じる' : '新規タスクを作成する'}</span>
          </button>
        </div>
      </div>

      {/* 統一タスク範囲エディタ */}
      {taskEditorIntent && (
        <TaskScopeEditor
          intent={taskEditorIntent}
          onClose={() => setTaskEditorIntent(null)}
          onSaved={handleEditorSaved}
        />
      )}

      {/* 教員配信の定期テスト課題一覧（入れ子枠なしの独立カードグリッド） */}
      {regularTestTasks.length > 0 && !taskEditorIntent && (
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
              <h2 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                先生から配信された定期テスト課題
              </h2>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              演習教材の指定範囲からタスク化できます（教科書は対象外）
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {regularTestTasks.map((rt) => {
              const sub = subjects.find((s) => s.id === rt.subjectId);
              const practiceMats = resolvePracticeMaterialsForRegularTask(rt, materials);
              const linkedTasks = studentTasks.filter((st) => st.regularTestTaskId === rt.id);
              const primaryLinked = linkedTasks[0];
              const linkedPace = primaryLinked ? calculateTaskPace(primaryLinked, currentJstDate) : null;
              const linkedPct =
                linkedPace && linkedPace.totalItems > 0
                  ? Math.round((linkedPace.completedItems / linkedPace.totalItems) * 100)
                  : 0;
              const uncreatedPracticeMats = practiceMats.filter(
                (pm) => !linkedTasks.some((lt) => lt.materialId === pm.id)
              );

              return (
                <div
                  key={rt.id}
                  className="bg-white dark:bg-zinc-900 rounded-lg p-3.5 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: sub?.color || '#888' }}
                        />
                        <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                          {sub?.name}
                        </span>
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {rt.title}
                        </span>
                      </div>
                      <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold font-mono tabular-nums shrink-0">
                        期日 {rt.deadline}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2">
                      {rt.scope}
                    </div>
                  </div>

                  {primaryLinked && linkedPace ? (
                    <div className="space-y-2 pt-2.5 border-t border-zinc-200 dark:border-zinc-800">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                          作成済: {primaryLinked.materialName} · {linkedPace.completedItems}/
                          {linkedPace.totalItems} ({linkedPct}%)
                        </div>
                      </div>
                      <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${linkedPct}%`,
                            backgroundColor: linkedPct === 100 ? '#10b981' : accentColor,
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        {uncreatedPracticeMats.length > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              openTaskEditorFromRegularTask(rt, uncreatedPracticeMats[0].id)
                            }
                            className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:underline cursor-pointer"
                          >
                            + 『{uncreatedPracticeMats[0].name}』も追加
                          </button>
                        ) : (
                          <span className="text-[11px] text-zinc-400 font-mono">
                            対象: {rt.targetGrade}年{rt.targetClass}
                          </span>
                        )}
                        <div className="flex items-center space-x-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(primaryLinked.id)}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            表示
                          </button>
                          <button
                            type="button"
                            onClick={() => openTaskEditorForExistingTask(primaryLinked, rt)}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            範囲を編集
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openTaskEditorFromRegularTask(rt)}
                      className="w-full min-h-[38px] px-3 rounded-md text-xs font-bold transition-opacity hover:opacity-90 cursor-pointer flex items-center justify-center space-x-1.5"
                      style={{ backgroundColor: accentColor, color: accentForeground }}
                    >
                      <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>この範囲からタスクを作成する</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* タスク一覧 & 進捗チェックメイン画面 */}
      {studentTasks.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-lg space-y-3">
          <CalendarCheck className="w-9 h-9 text-zinc-400 mx-auto" />
          <h3 className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
            登録されている学習タスクがまだありません
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            上のテスト課題から作成するか、「新規タスクを作成する」ボタンから参考書・問題集の範囲を指定してください。
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 左カラム: タスク選択リスト */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-bold text-zinc-700 dark:text-zinc-300 px-0.5 font-mono tabular-nums">
              設定中のタスク ({studentTasks.length})
            </div>

            <div className="space-y-2">
              {studentTasks.map((t) => {
                const isSelected = t.id === activeTask?.id;
                const pace = calculateTaskPace(t, currentJstDate);
                const sub = subjects.find((s) => s.id === t.subjectId);
                const progressPct =
                  pace.totalItems > 0
                    ? Math.round((pace.completedItems / pace.totalItems) * 100)
                    : 0;

                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      setSelectedTaskId(t.id);
                      setConfirmDeleteId(null);
                    }}
                    className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-zinc-900 bg-white dark:border-zinc-200 dark:bg-zinc-900'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-1.5">
                        <span
                          className="w-2 h-2 rounded-xs"
                          style={{ backgroundColor: sub?.color || '#888' }}
                        />
                        <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                          {sub?.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                        {pace.daysRemaining > 0 ? `あと${pace.daysRemaining}日` : '期日'}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mt-1 line-clamp-1">
                      {t.title}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                      {t.materialName}
                    </div>

                    <div className="mt-2 space-y-1">
                      <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${progressPct}%`,
                            backgroundColor: progressPct === 100 ? '#10b981' : accentColor,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono tabular-nums">
                        <span>
                          {pace.completedItems}/{pace.totalItems} ({progressPct}%)
                        </span>
                        <span>
                          {pace.isCompleted ? (
                            <strong className="text-emerald-600">達成</strong>
                          ) : (
                            `本日 ${pace.dailyQuota}問`
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 右カラム: 選択中タスクの詳細 & チェックリスト */}
          <div className="lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-5 space-y-4">
            {activeTask && activePace ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800 gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      {activeTask.materialName} · 期日 {activeTask.deadline} · 予備日{' '}
                      {activeTask.bufferDays}日
                      {linkedRegularTaskForActive
                        ? ` · テスト課題: ${linkedRegularTaskForActive.title}`
                        : ''}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {activeTask.title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigateToRecordFromTask(activeTask)}
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-opacity hover:opacity-95"
                      style={{ backgroundColor: accentColor, color: accentForeground }}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>学習を記録する</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openTaskEditorForExistingTask(activeTask, linkedRegularTaskForActive)
                      }
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>範囲・設定を編集</span>
                    </button>

                    {confirmDeleteId === activeTask.id ? (
                      <div className="inline-flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(activeTask.id)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                        >
                          削除確定
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-md text-xs text-zinc-500 border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeTask.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-md text-xs text-zinc-400 hover:text-rose-500 border border-zinc-200 dark:border-zinc-800 hover:border-rose-300 cursor-pointer transition-colors"
                        title="このタスクを削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>削除</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 単一階層ヘアライン分割ペースバー */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden font-mono tabular-nums">
                  <div className="p-2.5 text-center">
                    <span className="text-[10px] text-zinc-500 font-medium">消化進捗</span>
                    <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {activePace.completedItems} / {activePace.totalItems}
                    </div>
                  </div>

                  <div className="p-2.5 text-center">
                    <span className="text-[10px] text-zinc-500 font-medium">期日まで残り</span>
                    <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {activePace.daysRemaining} 日
                    </div>
                  </div>

                  <div className="p-2.5 text-center">
                    <span className="text-[10px] text-zinc-500 font-medium">実質学習可能</span>
                    <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {activePace.effectiveStudyDays} 日
                    </div>
                  </div>

                  <div className="p-2.5 text-center bg-zinc-50 dark:bg-zinc-800/40">
                    <span className="text-[10px] text-zinc-500 font-medium">本日の推奨ノルマ</span>
                    <div
                      className="text-sm sm:text-base font-extrabold mt-0.5"
                      style={{ color: activePace.isCompleted ? '#10b981' : accentColor }}
                    >
                      {activePace.isCompleted ? '完了' : `${activePace.dailyQuota} 問/頁`}
                    </div>
                  </div>
                </div>

                {activePace.isInBufferPeriod && !activePace.isCompleted && (
                  <div className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center space-x-2 text-xs text-amber-900 dark:text-amber-200">
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      現在<strong>予備日期間</strong>です。未完了の残り{' '}
                      <span className="font-mono">{activePace.remainingItems}</span>{' '}
                      項目を解き終え、総復習と見直しを行いましょう。
                    </span>
                  </div>
                )}

                {activePace.isCompleted && (
                  <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center space-x-2 text-xs text-emerald-900 dark:text-emerald-200">
                    <Award className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span className="font-bold">このタスクのすべての範囲を完了しました。</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono tabular-nums">
                    <Filter className="w-3.5 h-3.5 text-zinc-400 mr-0.5" />
                    {(
                      [
                        { id: 'all', label: `すべて (${activeTask.items.length})` },
                        { id: 'today', label: `本日推奨 (${activePace.todayItems.length})` },
                        { id: 'uncompleted', label: `未完了 (${activePace.remainingItems})` },
                        { id: 'completed', label: `完了済 (${activePace.completedItems})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilterMode(f.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          filterMode === f.id
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <span className="text-[11px] text-zinc-400 hidden sm:inline">
                    チェックで即座に保存
                  </span>
                </div>

                {/* チェックリスト本体 */}
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg max-h-[calc(100dvh-380px)] overflow-y-auto">
                  {displayedItems.length === 0 ? (
                    <div className="py-8 text-center text-xs text-zinc-400">
                      該当する項目はありません。
                    </div>
                  ) : (
                    displayedItems.map((it) => {
                      const isToday = activePace.todayItems.some((ti) => ti.id === it.id);

                      return (
                        <div
                          key={it.id}
                          onClick={() =>
                            toggleTaskItemCompletion(activeTask.id, it.id, !it.isCompleted)
                          }
                          className={`px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                            it.isCompleted
                              ? 'bg-zinc-50/60 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-500'
                              : isToday
                              ? 'bg-zinc-50 dark:bg-zinc-800/40 text-zinc-900 dark:text-zinc-100 font-medium'
                              : 'bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5">
                            {it.isCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                            )}
                            <div className="flex flex-col">
                              <div className="flex items-center space-x-1.5">
                                <span
                                  className={`text-xs font-bold font-mono ${
                                    it.isCompleted ? 'line-through text-zinc-400' : ''
                                  }`}
                                >
                                  {it.label}
                                </span>
                                {isToday && !it.isCompleted && (
                                  <span
                                    className="text-[10px] font-semibold"
                                    style={{ color: accentColor }}
                                  >
                                    · 本日推奨
                                  </span>
                                )}
                              </div>
                              {(it.chapterTitle || it.sectionTitle) && (
                                <span className="text-[10px] text-zinc-400">
                                  {it.chapterTitle}{' '}
                                  {it.sectionTitle ? `› ${it.sectionTitle}` : ''}
                                </span>
                              )}
                            </div>
                          </div>

                          {it.completedAt && (
                            <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
                              {new Date(it.completedAt).toLocaleDateString('ja-JP', {
                                timeZone: JST_TIME_ZONE,
                                month: 'numeric',
                                day: 'numeric',
                              })}{' '}
                              完了
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
