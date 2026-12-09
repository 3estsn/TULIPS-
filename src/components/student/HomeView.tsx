/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Clock,
  Flame,
  FileText,
  ChevronRight,
  BookOpen,
  CheckCircle2,
  Target,
  Bookmark,
  Calendar,
  CalendarCheck,
  Square,
  ArrowRight,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { StudyRecord, calculateTaskPace } from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import { INITIAL_SUBJECTS } from '../../infrastructure/seedData.ts';
import { formatMinutes } from '../../utils/timeFormat.ts';
import { resolvePracticeMaterialsForRegularTask } from '../../utils/taskScopeResolver.ts';

export const HomeView: React.FC = () => {
  const {
    stats,
    tasks,
    currentUser,
    subjects,
    materials,
    setActiveTab,
    accentColor,
    accentForeground,
    updateUserProfile,
    studentTasks,
    activeStudentTaskPaces,
    toggleTaskItemCompletion,
    openTaskEditorFromRegularTask,
    openTaskEditorForExistingTask,
    navigateToRecordFromTask,
  } = useApp();
  const [todayRecords, setTodayRecords] = useState<StudyRecord[]>([]);
  const [isEditingGoal, setIsEditingGoal] = useState<boolean>(false);
  const [goalHoursInput, setGoalHoursInput] = useState<number>(() => {
    return Math.round((currentUser?.weeklyGoalMinutes || 900) / 60);
  });
  const [isEditingFocus, setIsEditingFocus] = useState<boolean>(false);

  useEffect(() => {
    if (currentUser) {
      const todayStr = new Date().toISOString().split('T')[0];
      services.studyRecordRepository
        .getRecordsByDateRange(currentUser.id, todayStr, todayStr)
        .then((records) => setTodayRecords(records));

      if (currentUser.weeklyGoalMinutes) {
        setGoalHoursInput(Math.round(currentUser.weeklyGoalMinutes / 60));
      }
    }
  }, [currentUser, stats]);

  const weeklyGoalMinutes = currentUser?.weeklyGoalMinutes || 900;
  const thisWeekTotalMinutes = stats?.thisWeek?.totalMinutes || 0;
  const remainingGoalMinutes = Math.max(0, weeklyGoalMinutes - thisWeekTotalMinutes);
  const progressPercent = Math.min(
    100,
    Math.round((thisWeekTotalMinutes / Math.max(1, weeklyGoalMinutes)) * 100)
  );

  const currentFocusSubject =
    subjects.find((s) => s.id === currentUser?.focusSubjectId) ||
    subjects.find((s) => s.id === 'math') ||
    subjects[0];

  const weekBreakdown = stats?.thisWeek?.dailyBreakdown || [];
  const maxMinutesInWeek = Math.max(120, ...weekBreakdown.map((d) => d.minutes || 0));

  const nearestTasks = tasks.slice(0, 2);

  // デスクトップ表示用コンパクト円グラフ計算 (半径 r=20)
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPercent / 100) * circumference;

  const handleSaveGoal = async () => {
    try {
      await updateUserProfile({
        weeklyGoalMinutes: Math.max(1, goalHoursInput) * 60,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setIsEditingGoal(false);
    }
  };

  const handleSelectFocusSubject = async (subjectId: string) => {
    try {
      await updateUserProfile({
        focusSubjectId: subjectId,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setIsEditingFocus(false);
    }
  };

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* 上部バー: 重視する科目 */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3.5 py-2.5">
        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center space-x-1.5 text-zinc-500 dark:text-zinc-400">
            <Bookmark className="w-3.5 h-3.5 shrink-0" />
            <span className="text-xs font-medium">重視する科目</span>
          </div>

          {!isEditingFocus ? (
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center space-x-1.5 font-bold text-zinc-900 dark:text-zinc-100 text-xs">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: currentFocusSubject?.color || '#3b82f6' }}
                />
                <span>{currentFocusSubject?.name || '数学'}</span>
              </span>
              <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                onClick={() => setIsEditingFocus(true)}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: accentColor }}
              >
                変更
              </button>
            </div>
          ) : (
            <div className="flex items-center flex-wrap gap-1.5">
              {subjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectFocusSubject(sub.id)}
                  className="px-2 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: sub.color }}
                >
                  {sub.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsEditingFocus(false)}
                className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 px-1.5 py-1 cursor-pointer"
              >
                取消
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 主要KPI 4カード（モバイル2x2でも文字折り返し・高さズレを起こさない統一レイアウト） */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* 1: 今週の学習時間 */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 sm:p-3.5 flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-center justify-between gap-1 text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
            <span className="truncate">今週の学習時間</span>
            <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
          </div>
          <div className="mt-2">
            <div className="text-[17px] sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums whitespace-nowrap tracking-tight">
              {formatMinutes(thisWeekTotalMinutes)}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
              月〜日 合計
            </div>
          </div>
        </div>

        {/* 2: 週間目標（モバイルは横バー統一、PC幅はコンパクト円グラフ併用） */}
        <div
          onClick={() => {
            setGoalHoursInput(Math.round(weeklyGoalMinutes / 60));
            setIsEditingGoal(true);
          }}
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 sm:p-3.5 flex items-stretch justify-between gap-2 cursor-pointer hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors select-none min-h-[92px] sm:min-h-[104px]"
          title="タップして週間目標を編集"
        >
          <div className="flex-1 min-w-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
              <span className="truncate">週間目標</span>
              <span
                className="sm:hidden font-mono font-bold tabular-nums shrink-0"
                style={{ color: accentColor }}
              >
                {progressPercent}%
              </span>
              <Target className="hidden sm:block w-3.5 h-3.5 text-zinc-400 shrink-0 sm:hidden" />
            </div>

            <div className="mt-2">
              <div className="text-[17px] sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums whitespace-nowrap tracking-tight">
                {formatMinutes(weeklyGoalMinutes)}
              </div>

              {/* モバイル用コンパクト進捗バー */}
              <div className="sm:hidden w-full h-1 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%`, backgroundColor: accentColor }}
                />
              </div>

              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate font-mono tabular-nums">
                残り {formatMinutes(remainingGoalMinutes)}
              </div>
            </div>
          </div>

          {/* デスクトップ用ドーナツ進捗 */}
          <div className="hidden sm:flex relative w-12 h-12 shrink-0 self-center items-center justify-center">
            <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r={radius}
                className="stroke-zinc-100 dark:stroke-zinc-800"
                strokeWidth="4"
                fill="transparent"
              />
              <circle
                cx="24"
                cy="24"
                r={radius}
                stroke={accentColor}
                strokeWidth="4"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[11px] font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                {progressPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* 3: 今日の学習時間 */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 sm:p-3.5 flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-center justify-between gap-1 text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
            <span className="truncate">今日の学習時間</span>
            <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          </div>
          <div className="mt-2">
            <div className="text-[17px] sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums whitespace-nowrap tracking-tight">
              {formatMinutes(stats?.today?.totalMinutes || 0)}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
              本日分の実績
            </div>
          </div>
        </div>

        {/* 4: 連続記録日数 */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 sm:p-3.5 flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-center justify-between gap-1 text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
            <span className="truncate">連続記録日数</span>
            <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>
          <div className="mt-2">
            <div className="text-[17px] sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums whitespace-nowrap tracking-tight">
              {stats?.streakDays || 0}日
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 truncate">
              継続中 · 連続記録
            </div>
          </div>
        </div>
      </div>

      {/* 今週の教科別 学習時間推移グラフ */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            今週の教科別 学習時間推移
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className="text-xs font-semibold flex items-center hover:underline cursor-pointer"
            style={{ color: accentColor }}
          >
            <span>統計詳細</span>
            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </button>
        </div>

        <div className="h-36 sm:h-40 flex items-end justify-between gap-1.5 sm:gap-3 pt-3 border-b border-zinc-200 dark:border-zinc-800 pb-2">
          {weekBreakdown.map((item) => {
            const isToday = item.date === new Date().toISOString().split('T')[0];
            const hasData = item.minutes > 0;

            return (
              <div
                key={item.date}
                className="flex-1 flex flex-col items-center h-full justify-end group relative"
              >
                <div className="absolute -top-12 z-20 opacity-0 group-hover:opacity-100 transition-opacity bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] py-1 px-2 rounded-md pointer-events-none whitespace-nowrap font-mono tabular-nums border border-zinc-700 dark:border-zinc-300">
                  <div className="font-bold">
                    {item.day}曜日: {formatMinutes(item.minutes)}
                  </div>
                  {item.subjectsBreakdown?.map((s) => (
                    <div key={s.subjectId} className="flex items-center space-x-1">
                      <span
                        className="w-1.5 h-1.5 rounded-xs"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>
                        {s.subjectName}: {formatMinutes(s.minutes)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="w-full max-w-[30px] bg-zinc-100 dark:bg-zinc-800 rounded-t-xs h-full flex flex-col-reverse justify-start overflow-hidden">
                  {hasData ? (
                    item.subjectsBreakdown?.map((sub) => {
                      const subPercent =
                        maxMinutesInWeek > 0 ? (sub.minutes / maxMinutesInWeek) * 100 : 0;
                      return (
                        <div
                          key={sub.subjectId}
                          title={`${sub.subjectName}: ${formatMinutes(sub.minutes)}`}
                          style={{
                            height: `${Math.max(2, subPercent)}%`,
                            backgroundColor: sub.color,
                          }}
                          className="w-full transition-all duration-300 hover:brightness-110"
                        />
                      );
                    })
                  ) : (
                    <div className="w-full h-1 bg-transparent" />
                  )}
                </div>

                <div className="mt-1.5 text-center">
                  <span
                    className={`text-[11px] font-semibold font-mono ${
                      isToday
                        ? 'font-bold px-1.5 py-0.5 rounded-md'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                    style={{
                      backgroundColor: isToday ? accentColor : undefined,
                      color: isToday ? accentForeground : undefined,
                    }}
                  >
                    {item.day}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-600 dark:text-zinc-400 mt-2.5">
          {INITIAL_SUBJECTS.map((sub) => (
            <div key={sub.id} className="flex items-center space-x-1">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: sub.color }}
              />
              <span>{sub.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 本日の学習タスク & 日割りノルマ（単一階層＋ヘアライン分割） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CalendarCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              本日の学習タスク & 日割りノルマ
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className="text-xs font-semibold hover:underline flex items-center space-x-0.5 cursor-pointer"
            style={{ color: accentColor }}
          >
            <span>計画管理へ</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {studentTasks.length === 0 ? (
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              まだ学習タスクが設定されていません。問題集の範囲を登録すると日割りノルマが自動計算されます。
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="px-3.5 py-2 rounded-md text-xs font-bold shrink-0 cursor-pointer"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              タスクを作成する
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {activeStudentTaskPaces.map((pace) => {
              const task = studentTasks.find((t) => t.id === pace.taskId);
              if (!task) return null;
              const sub = subjects.find((s) => s.id === task.subjectId);
              const progressPct =
                pace.totalItems > 0
                  ? Math.round((pace.completedItems / pace.totalItems) * 100)
                  : 0;

              return (
                <div key={pace.taskId} className="p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center space-x-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: sub?.color || '#71717a' }}
                      />
                      <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {task.title}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0 hidden sm:inline font-mono tabular-nums">
                        · {sub?.name} · あと{pace.daysRemaining}日
                      </span>
                    </div>
                    <span
                      className="text-xs font-bold font-mono tabular-nums shrink-0"
                      style={{ color: pace.isCompleted ? '#10b981' : accentColor }}
                    >
                      {pace.isCompleted ? '達成' : `本日 ${pace.dailyQuota}問`}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: progressPct === 100 ? '#10b981' : accentColor,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                      {pace.completedItems}/{pace.totalItems} ({progressPct}%)
                    </span>
                  </div>

                  {pace.todayItems.length > 0 && !pace.isCompleted && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mr-0.5">
                        本日目標:
                      </span>
                      {pace.todayItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleTaskItemCompletion(task.id, item.id, true)}
                          className="inline-flex items-center space-x-1 px-2 py-1 rounded-md text-[11px] font-mono bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 hover:text-emerald-600 transition-colors cursor-pointer"
                          title="クリックで完了にする"
                        >
                          <Square className="w-3 h-3 text-zinc-400 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => navigateToRecordFromTask(task)}
                      className="font-semibold hover:underline inline-flex items-center space-x-1 cursor-pointer"
                      style={{ color: accentColor }}
                    >
                      <span>この教材で学習を記録</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openTaskEditorForExistingTask(
                          task,
                          tasks.find((rt) => rt.id === task.regularTestTaskId)
                        )
                      }
                      className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      範囲を編集
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2カラム: 定期テスト課題の範囲（案B精密仕様） & 本日の学習記録 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
        {/* 定期テスト課題の範囲 */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                定期テスト課題の範囲
              </h2>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
              教員配信
            </span>
          </div>

          {nearestTasks.length === 0 ? (
            <div className="p-6 text-center text-zinc-500 dark:text-zinc-400 text-xs">
              現在配信されている定期テスト課題はありません。
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {nearestTasks.map((t) => {
                const sub = subjects.find((s) => s.id === t.subjectId);
                const practiceMats = resolvePracticeMaterialsForRegularTask(t, materials);
                const linkedTasks = studentTasks.filter((st) => st.regularTestTaskId === t.id);
                const primaryLinkedTask = linkedTasks[0];
                const linkedPace = primaryLinkedTask ? calculateTaskPace(primaryLinkedTask) : null;
                const linkedPct =
                  linkedPace && linkedPace.totalItems > 0
                    ? Math.round((linkedPace.completedItems / linkedPace.totalItems) * 100)
                    : 0;
                const uncreatedPracticeMats = practiceMats.filter(
                  (pm) => !linkedTasks.some((lt) => lt.materialId === pm.id)
                );

                return (
                  <div key={t.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div className="flex items-center space-x-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: sub?.color || '#71717a' }}
                        />
                        <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {sub?.name ? `${sub.name} · ` : ''}
                          {t.title}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400 text-[11px] shrink-0">
                        期日 {t.deadline}
                      </span>
                    </div>

                    <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-relaxed">
                      {t.scope}
                    </div>

                    {t.notes && (
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        指示: {t.notes}
                      </div>
                    )}

                    {/* タスク作成済みの進捗サマリー */}
                    {primaryLinkedTask && linkedPace && (
                      <div className="pt-1 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="text-emerald-700 dark:text-emerald-400 truncate pr-2">
                            作成済: {primaryLinkedTask.materialName}
                          </span>
                          <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300 shrink-0">
                            {linkedPace.completedItems}/{linkedPace.totalItems} ({linkedPct}%)
                          </span>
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
                      </div>
                    )}

                    {/* タスク作成・編集アクション（案B高コントラストCTA） */}
                    <div className="pt-1 space-y-1.5">
                      {primaryLinkedTask ? (
                        <button
                          type="button"
                          onClick={() => openTaskEditorForExistingTask(primaryLinkedTask, t)}
                          className="w-full min-h-[38px] px-3 rounded-md text-xs font-bold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                        >
                          <CalendarCheck className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                          <span>学習タスクの範囲を編集・確認する</span>
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openTaskEditorFromRegularTask(t)}
                          className="w-full min-h-[40px] px-3 rounded-md text-xs font-bold transition-opacity hover:opacity-90 flex items-center justify-center space-x-1.5 cursor-pointer"
                          style={{ backgroundColor: accentColor, color: accentForeground }}
                        >
                          <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>この範囲で学習タスクを作成する</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      )}

                      {primaryLinkedTask && uncreatedPracticeMats.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openTaskEditorFromRegularTask(t, uncreatedPracticeMats[0].id)
                          }
                          className="w-full py-1.5 px-2 rounded-md text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer text-center"
                        >
                          + 『{uncreatedPracticeMats[0].name}』も別タスクとして追加する
                        </button>
                      )}
                    </div>

                    <div className="pt-1 flex items-center justify-between text-[11px] text-zinc-400 font-mono tabular-nums">
                      <span>配信: {t.teacherName}</span>
                      <span>
                        対象: {t.targetGrade}年 {t.targetClass}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 本日の学習記録一覧 */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                本日の学習記録
              </h2>
            </div>
            <span className="text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              合計 {formatMinutes(stats?.today?.totalMinutes || 0)}
            </span>
          </div>

          {todayRecords.length === 0 ? (
            <div className="p-6 text-center space-y-2.5">
              <BookOpen className="w-6 h-6 text-zinc-400 dark:text-zinc-600 mx-auto" />
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                本日はまだ学習記録がありません。
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('record')}
                className="text-xs font-bold px-3.5 py-2 rounded-md cursor-pointer"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                今すぐ記録する
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-[280px] overflow-y-auto">
              {todayRecords.map((rec) => {
                const sub = subjects.find((s) => s.id === rec.subjectId);
                return (
                  <div
                    key={rec.id}
                    className="px-4 py-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: sub?.color || '#3b82f6' }}
                        />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {rec.materialName}
                        </span>
                      </div>
                      {rec.notes && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 pl-4">
                          {rec.notes}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {formatMinutes(rec.durationMinutes)}
                      </div>
                      <span className="text-[10px] text-zinc-400">
                        {rec.method === 'manual'
                          ? '手動'
                          : rec.method === 'timer_countup'
                          ? '計測'
                          : 'タイマー'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 週間目標 編集モーダル */}
      {isEditingGoal && (
        <div className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
              <div className="flex items-center space-x-2">
                <Target className="w-4 h-4" style={{ color: accentColor }} />
                <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  週間目標の編集
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingGoal(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  1週間の目標学習時間（時間）
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    autoFocus
                    value={goalHoursInput}
                    onChange={(e) => setGoalHoursInput(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-base font-bold font-mono text-center tabular-nums focus:outline-hidden"
                  />
                  <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 shrink-0">
                    時間 / 週
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1.5 font-mono tabular-nums">
                  現在設定: {goalHoursInput} 時間（{goalHoursInput * 60} 分）
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1 font-mono tabular-nums">
                {[10, 15, 20, 25, 30].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setGoalHoursInput(h)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      goalHoursInput === h
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {h}時間
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setIsEditingGoal(false)}
                className="px-4 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 font-semibold text-xs cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleSaveGoal}
                className="px-5 py-2 rounded-md font-bold text-xs cursor-pointer transition-opacity hover:opacity-95"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                保存する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
