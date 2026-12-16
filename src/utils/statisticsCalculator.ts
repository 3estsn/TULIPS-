/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ComprehensiveStatistics, StudyRecord } from '../domain/models/index.ts';
import { INITIAL_SUBJECTS } from '../infrastructure/seedData.ts';
import {
  addDaysToIsoDate,
  diffIsoDays,
  getJstDayOfWeek,
  getJstTodayIso,
  parseIsoDateParts,
  toJstDateString,
} from './jstDate.ts';

export function calculateComprehensiveStatistics(
  userRecords: StudyRecord[],
  targetDateStr?: string
): ComprehensiveStatistics {
  const todayStr = targetDateStr ? toJstDateString(targetDateStr) : getJstTodayIso();
  const todayParts = parseIsoDateParts(todayStr) ?? parseIsoDateParts(getJstTodayIso())!;

  // 今週の計算（月曜日起算〜日曜日・日本時間基準）
  const dayOfWeek = getJstDayOfWeek(todayStr); // 0(日)〜6(土)
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayStr = addDaysToIsoDate(todayStr, diffToMonday);

  const weekDays: {
    day: string;
    date: string;
    minutes: number;
    subjectsBreakdown: { subjectId: string; subjectName: string; color: string; minutes: number }[];
  }[] = [];
  const dayNames = ['月', '火', '水', '木', '金', '土', '日'];
  let thisWeekTotalMinutes = 0;

  for (let i = 0; i < 7; i++) {
    const curDateStr = addDaysToIsoDate(mondayStr, i);

    const dayRecords = userRecords.filter((r) => r.date === curDateStr);
    const dayMinutes = dayRecords.reduce((sum, r) => sum + r.durationMinutes, 0);

    // 教科ごとの学習時間内訳
    const daySubjectMap = new Map<string, number>();
    dayRecords.forEach((r) => {
      const sid = r.subjectId || 'other';
      daySubjectMap.set(sid, (daySubjectMap.get(sid) || 0) + (Number(r.durationMinutes) || 0));
    });

    const daySubjectsBreakdown = INITIAL_SUBJECTS.map((sub) => ({
      subjectId: sub.id,
      subjectName: sub.name,
      color: sub.color,
      minutes: daySubjectMap.get(sub.id) || 0,
    })).filter((s) => s.minutes > 0);

    weekDays.push({
      day: dayNames[i],
      date: curDateStr,
      minutes: dayMinutes,
      subjectsBreakdown: daySubjectsBreakdown,
    });

    thisWeekTotalMinutes += dayMinutes;
  }

  // 今日の合計
  const todayMinutes = userRecords
    .filter((r) => r.date === todayStr)
    .reduce((sum, r) => sum + r.durationMinutes, 0);

  // 今月（当月1日〜本日）
  const { year, month, day: daysInMonthSoFar } = todayParts;
  const monthStartStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const thisMonthRecords = userRecords.filter((r) => r.date >= monthStartStr && r.date <= todayStr);
  const thisMonthTotal = thisMonthRecords.reduce((sum, r) => sum + r.durationMinutes, 0);

  // 今年度（日本の高校: 4月1日〜翌3月31日）
  const fiscalYear = month >= 4 ? year : year - 1;
  const fiscalStartStr = `${fiscalYear}-04-01`;
  const fiscalRecords = userRecords.filter((r) => r.date >= fiscalStartStr && r.date <= todayStr);
  const fiscalTotal = fiscalRecords.reduce((sum, r) => sum + r.durationMinutes, 0);

  // 今年度の経過日数
  const fiscalDiff = diffIsoDays(fiscalStartStr, todayStr);
  const fiscalDaysPassed = Math.max(1, (Number.isNaN(fiscalDiff) ? 0 : fiscalDiff) + 1);

  // 累計
  const cumulativeTotal = userRecords.reduce((sum, r) => sum + r.durationMinutes, 0);
  const recordDateSet = new Set(
    userRecords.map((r) => r.date).filter((d) => typeof d === 'string' && parseIsoDateParts(d) !== null)
  );
  const recordDates = Array.from(recordDateSet).sort();
  let cumulativeDays = 1;
  if (recordDates.length > 0) {
    const firstDiff = diffIsoDays(recordDates[0], todayStr);
    cumulativeDays = Math.max(1, (Number.isNaN(firstDiff) ? 0 : firstDiff) + 1);
  }

  // 連続記録日数（ストリーク計算）
  let streak = 0;
  let checkDateStr = recordDateSet.has(todayStr) ? todayStr : addDaysToIsoDate(todayStr, -1);
  while (recordDateSet.has(checkDateStr)) {
    streak++;
    checkDateStr = addDaysToIsoDate(checkDateStr, -1);
  }

  // 科目別内訳
  const subjectMap = new Map<string, number>();
  userRecords.forEach((r) => {
    const sid = r.subjectId || 'other';
    subjectMap.set(sid, (subjectMap.get(sid) || 0) + (Number(r.durationMinutes) || 0));
  });

  const subjectBreakdown = INITIAL_SUBJECTS.map((sub) => {
    const minutes = subjectMap.get(sub.id) || 0;
    const percentage = cumulativeTotal > 0 ? Math.round((minutes / cumulativeTotal) * 100) : 0;
    return {
      subjectId: sub.id,
      subjectName: sub.name,
      color: sub.color,
      minutes,
      percentage,
    };
  }).sort((a, b) => b.minutes - a.minutes);

  return {
    streakDays: streak,
    thisWeek: {
      totalMinutes: thisWeekTotalMinutes,
      averageMinutesPerDay: Math.round(thisWeekTotalMinutes / 7),
      dailyBreakdown: weekDays,
    },
    today: {
      totalMinutes: todayMinutes,
      averageMinutesPerDay: todayMinutes,
    },
    thisMonth: {
      totalMinutes: thisMonthTotal,
      averageMinutesPerDay: Math.round(thisMonthTotal / Math.max(1, daysInMonthSoFar)),
    },
    thisFiscalYear: {
      totalMinutes: fiscalTotal,
      averageMinutesPerDay: Math.round(fiscalTotal / fiscalDaysPassed),
    },
    cumulative: {
      totalMinutes: cumulativeTotal,
      averageMinutesPerDay: Math.round(cumulativeTotal / cumulativeDays),
    },
    subjectBreakdown,
  };
}
