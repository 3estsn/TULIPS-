/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Clock,
  TrendingUp,
  PieChart,
  ListFilter,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { StudyRecord } from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import { formatMinutes } from '../../utils/timeFormat.ts';

export const StatisticsView: React.FC = () => {
  const { stats, currentUser, refreshData } = useApp();
  const [records, setRecords] = useState<StudyRecord[]>([]);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');

  useEffect(() => {
    if (currentUser) {
      services.studyRecordRepository.getRecordsByUser(currentUser.id).then((recs) => {
        setRecords(recs);
      });
    }
  }, [currentUser, stats]);

  const handleDeleteRecord = async (id: string) => {
    await services.studyRecordRepository.deleteRecord(id);
    await refreshData();
  };

  const filteredRecords =
    selectedSubjectFilter === 'all'
      ? records
      : records.filter((r) => r.subjectId === selectedSubjectFilter);

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* タイトルヘッダー */}
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100">
          学習統計
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
          日々の学習履歴を累計・今年度・今月・今日など多様な期間で分析し、弱点克服と継続を支援します。
        </p>
      </div>

      {/* 今週のサマリー（単一階層・ヘアライン分割） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
        <div className="px-4 py-2.5 text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
          今週のサマリー
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 font-mono tabular-nums">
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold font-sans">
              今週の学習時間
            </div>
            <div className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.thisWeek?.totalMinutes || 0)}
            </div>
          </div>
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold font-sans">
              1週間の1日平均
            </div>
            <div className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.thisWeek?.averageMinutesPerDay || 0)}
            </div>
          </div>
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold font-sans">
              連続記録日数
            </div>
            <div className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {stats?.streakDays || 0}日
            </div>
          </div>
        </div>
      </div>

      {/* 期間別 学習時間合計（単一階層・ヘアライン分割） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
        <div className="px-4 py-3 flex items-center space-x-2">
          <Clock className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            期間別 学習時間合計
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 font-mono tabular-nums">
          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              今日
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.today?.totalMinutes || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">本日分の合計</span>
          </div>

          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              今月
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.thisMonth?.totalMinutes || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">当月1日〜今日</span>
          </div>

          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              今年度
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.thisFiscalYear?.totalMinutes || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">4月1日〜現在</span>
          </div>

          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              累計
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.cumulative?.totalMinutes || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">
              利用開始からの総時間
            </span>
          </div>
        </div>
      </div>

      {/* 平均学習時間（単一階層・ヘアライン分割） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800">
        <div className="px-4 py-3 flex items-center space-x-2">
          <TrendingUp className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            平均学習時間
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 font-mono tabular-nums">
          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              今月平均
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.thisMonth?.averageMinutesPerDay || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">今月日数で除算</span>
          </div>

          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              今年度平均
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.thisFiscalYear?.averageMinutesPerDay || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">
              年度経過日数で除算
            </span>
          </div>

          <div className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
              累計平均
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {formatMinutes(stats?.cumulative?.averageMinutesPerDay || 0)}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block font-sans">
              全記録期間での平均
            </span>
          </div>
        </div>
      </div>

      {/* 教科別学習時間の内訳 */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-3.5">
        <div className="flex items-center space-x-2">
          <PieChart className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            教科別 学習時間の割合
          </h2>
        </div>

        <div className="h-2.5 rounded-full overflow-hidden flex bg-zinc-100 dark:bg-zinc-800">
          {(stats?.subjectBreakdown || [])
            .filter((sub) => sub.percentage > 0)
            .map((sub) => (
              <div
                key={sub.subjectId}
                title={`${sub.subjectName}: ${sub.percentage}%`}
                style={{
                  width: `${sub.percentage}%`,
                  backgroundColor: sub.color,
                }}
              />
            ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 font-mono tabular-nums">
          {(stats?.subjectBreakdown || []).map((sub) => (
            <div
              key={sub.subjectId}
              className="px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
            >
              <div className="flex items-center space-x-2 min-w-0 font-sans">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: sub.color }}
                />
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                  {sub.subjectName}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                  {formatMinutes(sub.minutes)}
                </span>
                <span className="text-[11px] text-zinc-400 ml-1">({sub.percentage}%)</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 詳細な学習記録履歴テーブル */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center space-x-2">
            <ListFilter className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              学習記録一覧
            </h2>
          </div>

          <div className="flex items-center space-x-2">
            <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              教科絞り込み:
            </label>
            <select
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              className="text-xs font-medium px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">全教科</option>
              <option value="math">数学</option>
              <option value="english">英語</option>
              <option value="japanese">国語</option>
              <option value="science">理科</option>
              <option value="social">地歴公民</option>
              <option value="info">情報</option>
              <option value="other">その他</option>
            </select>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-8 text-center text-zinc-500 dark:text-zinc-400 text-xs">
            該当する学習記録はありません。
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold">
                <tr>
                  <th className="py-2.5 px-4">日付</th>
                  <th className="py-2.5 px-3">教材名</th>
                  <th className="py-2.5 px-3">時間</th>
                  <th className="py-2.5 px-3">方法</th>
                  <th className="py-2.5 px-3">メモ・内容</th>
                  <th className="py-2.5 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-zinc-700 dark:text-zinc-300">
                {filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {r.date}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-zinc-900 dark:text-zinc-100 max-w-[200px] truncate">
                      {r.materialName}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatMinutes(r.durationMinutes)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                      {r.method === 'manual'
                        ? '手動入力'
                        : r.method === 'timer_countup'
                        ? 'カウントアップ'
                        : 'カウントダウン'}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-500 dark:text-zinc-400 max-w-[220px] truncate">
                      {r.notes || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleDeleteRecord(r.id)}
                        className="text-zinc-400 hover:text-rose-500 transition-colors p-1 cursor-pointer"
                        title="記録を削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
