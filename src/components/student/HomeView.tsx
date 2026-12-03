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
  Layers,
  Edit2,
  Check,
  CalendarCheck,
  Square,
  ArrowRight,
  Sparkles,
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

  // 目標学習時間（分）デフォルトは15時間（900分）
  const weeklyGoalMinutes = currentUser?.weeklyGoalMinutes || 900;
  const thisWeekTotalMinutes = stats?.thisWeek?.totalMinutes || 0;
  const progressPercent = Math.min(100, Math.round((thisWeekTotalMinutes / Math.max(1, weeklyGoalMinutes)) * 100));

  // 重視する科目
  const currentFocusSubject =
    subjects.find((s) => s.id === currentUser?.focusSubjectId) ||
    subjects.find((s) => s.id === 'math') ||
    subjects[0];

  // 曜日グラフの最大値（Y軸スケール用）
  const weekBreakdown = stats?.thisWeek?.dailyBreakdown || [];
  const maxMinutesInWeek = Math.max(120, ...weekBreakdown.map((d) => d.minutes || 0));

  // 直近の定期テスト課題
  const nearestTasks = tasks.slice(0, 2);

  // 円グラフ用SVG計算 (半径 r=26, 周長 = 2*pi*26 ≈ 163.36)
  const radius = 26;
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
      {/* 上部ステータスバー: 重視する科目 ＆ 学習記録へのショートカット */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 shadow-xs">
        <div className="flex items-center space-x-2">
          <Bookmark className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
          <span className="font-semibold text-zinc-600 dark:text-zinc-400">重視する科目:</span>
          
          {!isEditingFocus ? (
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center space-x-1.5 font-bold text-zinc-900 dark:text-zinc-100 text-xs">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: currentFocusSubject?.color || '#3b82f6' }}
                />
                <span>{currentFocusSubject?.name || '数学'}</span>
              </span>
              <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
              <button
                onClick={() => setIsEditingFocus(true)}
                className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 underline cursor-pointer"
              >
                変更
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-1 flex-wrap gap-1">
              {subjects.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => handleSelectFocusSubject(sub.id)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-white cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: sub.color }}
                >
                  {sub.name}
                </button>
              ))}
              <button
                onClick={() => setIsEditingFocus(false)}
                className="text-[11px] text-zinc-400 hover:text-zinc-600 px-1"
              >
                取消
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ホーム主要指標カード（今週の合計、1週間の目標進捗円グラフ、今日、累計、連続日数） */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {/* 1: 今週の学習時間合計 */}
        <div className="col-span-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>今週の学習時間</span>
            <Clock className="w-3.5 h-3.5" style={{ color: accentColor }} />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight tabular-nums">
              {formatMinutes(thisWeekTotalMinutes)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">月曜〜日曜の合計</div>
          </div>
        </div>

        {/* 2: 1週間の目標学習時間 & 円グラフ進捗率（カードタップで編集モーダルを開く、一行で表示） */}
        <div
          onClick={() => {
            setGoalHoursInput(Math.round(weeklyGoalMinutes / 60));
            setIsEditingGoal(true);
          }}
          className="col-span-2 sm:col-span-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-xs flex items-center justify-between cursor-pointer hover:border-zinc-300 dark:hover:border-zinc-700 transition-all select-none group"
          title="タップして目標時間を編集"
        >
          <div className="flex-1 pr-2 min-w-0">
            <div className="flex items-center space-x-1 text-zinc-500 dark:text-zinc-400 text-xs font-semibold whitespace-nowrap">
              <Target className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>週間目標</span>
              <span className="text-[10px] text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 ml-1">
                (タップで編集)
              </span>
            </div>

            <div className="mt-1">
              {/* 一行で目標時間と残り時間を表示 */}
              <div className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap truncate tabular-nums">
                <span>{formatMinutes(weeklyGoalMinutes)}</span>
                <span className="text-xs font-normal text-zinc-400 ml-1.5">
                  / 残り{formatMinutes(Math.max(0, weeklyGoalMinutes - thisWeekTotalMinutes))}
                </span>
              </div>
              <div className="text-[10px] text-zinc-400 mt-0.5 whitespace-nowrap truncate">
                週の目標時間
              </div>
            </div>
          </div>

          {/* 円グラフ（SVG ドーナツプログレス） */}
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-16 h-16 transform -rotate-90" viewBox="0 0 64 64">
              {/* 背景トラック円 */}
              <circle
                cx="32"
                cy="32"
                r={radius}
                className="stroke-zinc-100 dark:stroke-zinc-800"
                strokeWidth="5"
                fill="transparent"
              />
              {/* 進捗ストローク円 */}
              <circle
                cx="32"
                cy="32"
                r={radius}
                stroke={accentColor}
                strokeWidth="5"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
                {progressPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* 3: 今日の学習時間（要件指定追加） */}
        <div className="col-span-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>今日の学習時間</span>
            <Calendar className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight tabular-nums">
              {formatMinutes(stats?.today?.totalMinutes || 0)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">本日分の実績</div>
          </div>
        </div>

        {/* 4: 累計学習時間（要件指定追加） */}
        <div className="col-span-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>累計学習時間</span>
            <Layers className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight tabular-nums">
              {formatMinutes(stats?.cumulative?.totalMinutes || 0)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">全記録期間の総合計</div>
          </div>
        </div>

        {/* 5: 連続記録日数 */}
        <div className="col-span-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
            <span>連続記録日数</span>
            <Flame className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight tabular-nums">
              {stats?.streakDays || 0}
              <span className="text-xs font-medium text-zinc-400 ml-1">日連続</span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">継続中</div>
          </div>
        </div>
      </div>

      {/* 今週の学習時間グラフ（教科ごとの指定色スタック棒グラフ） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              今週の教科別 学習時間推移
            </h2>
            
          </div>
          <button
            onClick={() => setActiveTab('stats')}
            className="text-xs font-semibold flex items-center hover:underline cursor-pointer"
            style={{ color: accentColor }}
          >
            <span>統計詳細</span>
            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </button>
        </div>

        {/* 棒グラフ本体（教科別スタックバー） */}
        <div className="h-40 flex items-end justify-between gap-1.5 sm:gap-3 pt-3 border-b border-zinc-200 dark:border-zinc-800 pb-2">
          {weekBreakdown.map((item) => {
            const isToday = item.date === new Date().toISOString().split('T')[0];
            const hasData = item.minutes > 0;
            const totalPercent = maxMinutesInWeek > 0 ? (item.minutes / maxMinutesInWeek) * 100 : 0;

            return (
              <div key={item.date} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                {/* ツールチップ/教科別内訳ポップオーバー */}
                <div className="absolute -top-12 z-20 opacity-0 group-hover:opacity-100 transition-opacity bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] py-1 px-2 rounded shadow-md pointer-events-none whitespace-nowrap tabular-nums">
                  <div className="font-bold">{item.day}曜日: {formatMinutes(item.minutes)}</div>
                  {item.subjectsBreakdown?.map((s) => (
                    <div key={s.subjectId} className="flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-xs" style={{ backgroundColor: s.color }} />
                      <span>{s.subjectName}: {formatMinutes(s.minutes)}</span>
                    </div>
                  ))}
                </div>

                {/* グラフのバー（教科ごとに積み上げ） */}
                <div className="w-full max-w-[32px] bg-zinc-100 dark:bg-zinc-800 rounded-t-md h-full flex flex-col-reverse justify-start overflow-hidden">
                  {hasData ? (
                    item.subjectsBreakdown?.map((sub) => {
                      const subPercent = maxMinutesInWeek > 0 ? (sub.minutes / maxMinutesInWeek) * 100 : 0;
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

                {/* 曜日ラベル */}
                <div className="mt-1.5 text-center">
                  <span
                    className={`text-[11px] font-semibold ${
                      isToday
                        ? 'font-bold px-1.5 py-0.5 rounded-md shadow-xs'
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

        {/* 教科別の色凡例（要件指定色） */}
        <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400 mt-2.5 pt-1 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {INITIAL_SUBJECTS.map((sub) => (
              <div key={sub.id} className="flex items-center space-x-1">
                <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: sub.color }} />
                <span>{sub.name}</span>
              </div>
            ))}
          </div>
          
        </div>
      </div>

      {/* 本日の学習タスク & 日割りノルマ ウィジェット (生徒の要望: ホーム画面に小さく表示) */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CalendarCheck className="w-4 h-4" style={{ color: accentColor }} />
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
            <span>計画・タスク管理へ</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {studentTasks.length === 0 ? (
          <div className="p-3.5 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 text-center flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              まだ学習タスクが設定されていません。問題集のやるべき範囲を登録すると日割りノルマが自動計算されます。
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer shadow-xs"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              タスクを作成する
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeStudentTaskPaces.map((pace) => {
              const task = studentTasks.find((t) => t.id === pace.taskId);
              if (!task) return null;
              const sub = subjects.find((s) => s.id === task.subjectId);
              const progressPct =
                pace.totalItems > 0
                  ? Math.round((pace.completedItems / pace.totalItems) * 100)
                  : 0;

              return (
                <div
                  key={pace.taskId}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="inline-flex items-center space-x-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: sub?.color || '#71717a' }}
                      />
                      <span>{sub?.name}</span>
                    </span>
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {pace.daysRemaining > 0 ? `あと${pace.daysRemaining}日` : '期日'} (予備日{pace.bufferDays}日)
                    </span>
                  </div>

                  <div className="flex items-center justify-between tabular-nums">
                    <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate pr-2">
                      {task.title}
                    </div>
                    <div className="text-xs font-bold shrink-0" style={{ color: pace.isCompleted ? '#10b981' : accentColor }}>
                      {pace.isCompleted ? '達成！' : `本日ノルマ: ${pace.dailyQuota}問`}
                    </div>
                  </div>

                  {/* 進捗バー */}
                  <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: progressPct === 100 ? '#10b981' : accentColor,
                      }}
                    />
                  </div>

                  {/* 本日ノルマのクイックチェック項目 */}
                  {pace.todayItems.length > 0 && !pace.isCompleted && (
                    <div className="space-y-1 pt-1 border-t border-zinc-200/60 dark:border-zinc-700/60">
                      <div className="text-[10px] text-zinc-400 font-medium">今日の目標項目:</div>
                      <div className="flex flex-wrap gap-1">
                        {pace.todayItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleTaskItemCompletion(task.id, item.id, true)}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 hover:border-emerald-500 hover:text-emerald-600 transition-colors cursor-pointer"
                            title="クリックで完了にする"
                          >
                            <Square className="w-3 h-3 text-zinc-400" />
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 学習記録・範囲編集ショートカット */}
                  <div className="flex items-center justify-between pt-1.5 border-t border-zinc-200/60 dark:border-zinc-700/60 text-[11px]">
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
                      className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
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

      {/* 2カラムレイアウト: 定期テスト課題の範囲 & 今日の学習記録 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* 定期テスト課題（先生が設定した課題範囲） */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-1.5">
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
            <div className="p-5 text-center text-zinc-500 dark:text-zinc-400 text-xs border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
              現在配信されている定期テスト課題はありません。
            </div>
          ) : (
            <div className="space-y-2.5">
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
                  <div
                    key={t.id}
                    className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        {sub?.name ? `${sub.name} · ` : ''}
                        {t.title}
                      </span>
                      <span className="font-semibold text-rose-600 dark:text-rose-400 text-[11px] tabular-nums">
                        提出期日: {t.deadline}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {t.scope}
                    </div>
                    {t.notes && (
                      <div className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                        指示: {t.notes}
                      </div>
                    )}

                    {/* タスク作成済みなら進捗サマリー表示 */}
                    {primaryLinkedTask && linkedPace && (
                      <div className="mt-2 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                          <span>タスク作成済み: {primaryLinkedTask.materialName}</span>
                          <span>
                            {linkedPace.completedItems}/{linkedPace.totalItems} 項目 ({linkedPct}%)
                          </span>
                        </div>
                        <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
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

                    {/* 定期テスト課題から学習タスク設定・編集ボタン（選択された重点導線） */}
                    <button
                      type="button"
                      onClick={() => {
                        if (primaryLinkedTask) {
                          openTaskEditorForExistingTask(primaryLinkedTask, t);
                        } else {
                          openTaskEditorFromRegularTask(t);
                        }
                      }}
                      className="mt-2.5 w-full py-2 px-3 rounded-lg text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/80 border border-amber-200 dark:border-amber-800/60 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        {primaryLinkedTask
                          ? '学習タスクの範囲を編集・確認する'
                          : 'この範囲で学習タスクを作成する'}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    {primaryLinkedTask && uncreatedPracticeMats.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          openTaskEditorFromRegularTask(t, uncreatedPracticeMats[0].id)
                        }
                        className="mt-1.5 w-full py-1 px-2 rounded text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer text-center"
                      >
                        + 『{uncreatedPracticeMats[0].name}』も別タスクとして追加する
                      </button>
                    )}

                    <div className="mt-1.5 pt-1.5 border-t border-zinc-200/60 dark:border-zinc-700/60 flex items-center justify-between text-[10px] text-zinc-400 tabular-nums">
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

        {/* 今日の学習記録一覧 */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-1.5">
              <CheckCircle2 className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                本日の学習記録
              </h2>
            </div>
            <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
              合計 {formatMinutes(stats?.today?.totalMinutes || 0)}
            </span>
          </div>

          {todayRecords.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
              <BookOpen className="w-6 h-6 text-zinc-400 dark:text-zinc-600 mx-auto mb-1.5" />
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                本日はまだ学習記録がありません。
              </p>
              <button
                onClick={() => setActiveTab('record')}
                className="mt-2 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer shadow-xs"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                今すぐ記録する
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {todayRecords.map((rec) => {
                const sub = subjects.find((s) => s.id === rec.subjectId);
                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center space-x-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sub?.color || '#3b82f6' }}
                        />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {rec.materialName}
                        </span>
                      </div>
                      {rec.notes && (
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5 pl-3.5">
                          {rec.notes}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {formatMinutes(rec.durationMinutes)}
                      </div>
                      <span className="text-[10px] text-zinc-400">
                        {rec.method === 'manual'
                          ? '手動入力'
                          : rec.method === 'timer_countup'
                          ? 'カウントアップ'
                          : 'カウントダウン'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 週間目標 編集専用モーダル（カードタップで表示） */}
      {isEditingGoal && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
              <div className="flex items-center space-x-2">
                <Target className="w-4 h-4 text-rose-500" />
                <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  週間目標の編集
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingGoal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-base font-bold text-center tabular-nums focus:outline-hidden"
                  />
                  <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400 shrink-0">
                    時間 / 週
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1.5 tabular-nums">
                  現在設定: {goalHoursInput} 時間（{goalHoursInput * 60} 分）
                </div>
              </div>

              {/* クイック選択 */}
              <div className="flex flex-wrap gap-1.5 pt-1 tabular-nums">
                {[10, 15, 20, 25, 30].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setGoalHoursInput(h)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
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
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 font-semibold text-xs cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleSaveGoal}
                className="px-5 py-2 rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-opacity hover:opacity-95"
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
