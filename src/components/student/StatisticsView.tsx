/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Clock,
  TrendingUp,
  PieChart,
  ListFilter,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  StudyRecord,
  Subject,
  canUserViewMaterialInRecord,
  getMaterialCategory,
  isTeacherManagedMaterial,
} from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import { formatMinutes } from '../../utils/timeFormat.ts';
import { MaterialCover } from './record/MaterialCover.tsx';
import {
  MaterialStatsModal,
  buildSubjectMaterialSummaries,
} from './MaterialStatsModal.tsx';

export const StatisticsView: React.FC = () => {
  const {
    stats,
    currentUser,
    currentJstDate,
    subjects,
    materials,
    materialPresets,
    userMaterialVisibility,
    accentColor,
    accentForeground,
    setActiveTab,
    setPendingRecordContext,
    refreshData,
  } = useApp();
  const [records, setRecords] = useState<StudyRecord[]>([]);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [selectedBreakdownSubjectId, setSelectedBreakdownSubjectId] = useState<string | null>(null);
  const [selectedMaterialKey, setSelectedMaterialKey] = useState<string | null>(null);
  const materialShelfRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setSelectedBreakdownSubjectId(null);
    setSelectedMaterialKey(null);
  }, [currentUser?.id]);

  useEffect(() => {
    let cancelled = false;
    if (!currentUser) {
      setRecords([]);
      return;
    }
    services.studyRecordRepository.getRecordsByUser(currentUser.id).then((recs) => {
      if (!cancelled) {
        setRecords(recs);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser, stats]);

  const handleDeleteRecord = async (id: string) => {
    await services.studyRecordRepository.deleteRecord(id);
    await refreshData();
  };

  const subjectMap = useMemo<Map<string, Subject>>(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const visibleMaterialIds = useMemo(
    () =>
      new Set(
        materials
          .filter((m) =>
            canUserViewMaterialInRecord(m, currentUser, materialPresets, userMaterialVisibility)
          )
          .map((m) => m.id)
      ),
    [materials, currentUser, materialPresets, userMaterialVisibility]
  );

  const subjectBreakdown = useMemo(() => {
    if (stats?.subjectBreakdown && stats.subjectBreakdown.length > 0) {
      return stats.subjectBreakdown;
    }
    return subjects.map((sub) => ({
      subjectId: sub.id,
      subjectName: sub.name,
      color: sub.color,
      minutes: 0,
      percentage: 0,
    }));
  }, [stats?.subjectBreakdown, subjects]);

  const selectedBreakdownSubject = useMemo(
    () => subjectBreakdown.find((s) => s.subjectId === selectedBreakdownSubjectId) || null,
    [subjectBreakdown, selectedBreakdownSubjectId]
  );

  const selectedSubjectMaterials = useMemo(() => {
    if (!selectedBreakdownSubjectId) return [];
    return buildSubjectMaterialSummaries({
      subjectId: selectedBreakdownSubjectId,
      allMaterials: materials,
      visibleMaterialIds,
      allRecords: records,
      subjects,
      todayIso: currentJstDate,
    });
  }, [
    selectedBreakdownSubjectId,
    materials,
    visibleMaterialIds,
    records,
    subjects,
    currentJstDate,
  ]);

  const selectedMaterialSummary = useMemo(
    () => selectedSubjectMaterials.find((item) => item.key === selectedMaterialKey) || null,
    [selectedSubjectMaterials, selectedMaterialKey]
  );

  const handleSelectBreakdownSubject = (subjectId: string) => {
    setSelectedMaterialKey(null);
    if (selectedBreakdownSubjectId === subjectId) {
      setSelectedBreakdownSubjectId(null);
      return;
    }
    setSelectedBreakdownSubjectId(subjectId);
    window.requestAnimationFrame(() => {
      materialShelfRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const filteredRecords =
    selectedSubjectFilter === 'all'
      ? records
      : records.filter((r) => (r.subjectId || 'other') === selectedSubjectFilter);

  return (
    <div className="space-y-4 text-xs sm:text-sm pb-8">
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

      {/* 教科別 総勉強時間・割合 */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <PieChart className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              教科別 総勉強時間・割合
            </h2>
          </div>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            教科を押すと教材一覧を表示
          </span>
        </div>

        <div className="h-3 rounded-full overflow-hidden flex bg-zinc-100 dark:bg-zinc-800">
          {subjectBreakdown
            .filter((sub) => sub.percentage > 0)
            .map((sub) => {
              const isDimmed =
                selectedBreakdownSubjectId !== null &&
                selectedBreakdownSubjectId !== sub.subjectId;
              return (
                <button
                  key={sub.subjectId}
                  type="button"
                  onClick={() => handleSelectBreakdownSubject(sub.subjectId)}
                  title={`${sub.subjectName}: ${formatMinutes(sub.minutes)} (${sub.percentage}%)`}
                  aria-label={`${sub.subjectName} ${formatMinutes(sub.minutes)}（${sub.percentage}%）`}
                  className={`h-full transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                    isDimmed ? 'opacity-35 hover:opacity-75' : 'opacity-100'
                  }`}
                  style={{
                    width: `${sub.percentage}%`,
                    backgroundColor: sub.color,
                  }}
                />
              );
            })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {subjectBreakdown.map((sub) => {
            const isSelected = selectedBreakdownSubjectId === sub.subjectId;
            return (
              <button
                key={sub.subjectId}
                type="button"
                aria-expanded={isSelected}
                onClick={() => handleSelectBreakdownSubject(sub.subjectId)}
                className={`min-h-[60px] px-3 py-2.5 rounded-md border text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-500 ${
                  isSelected
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800/80'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                      {sub.subjectName}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
                      isSelected ? 'rotate-180 text-zinc-700 dark:text-zinc-200' : ''
                    }`}
                  />
                </div>
                <div className="flex items-baseline gap-1 font-mono tabular-nums min-w-0">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {formatMinutes(sub.minutes)}
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                    ({sub.percentage}%)
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 選択した教科の教材一覧（「記録する」と同じカードグリッド） */}
      {selectedBreakdownSubject && (
        <section
          ref={materialShelfRef}
          aria-label={`${selectedBreakdownSubject.subjectName}の教材一覧`}
          className="space-y-3 pt-1"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: selectedBreakdownSubject.color }}
              />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {selectedBreakdownSubject.subjectName}の教材
              </h3>
              <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {selectedSubjectMaterials.length}冊
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="font-sans">合計</span>{' '}
                {formatMinutes(selectedBreakdownSubject.minutes)}
              </span>
              <span className="hidden sm:inline text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className="mr-1.5" aria-hidden="true">·</span>
                教材を押すと総勉強時間の詳細を表示
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedBreakdownSubjectId(null);
                setSelectedMaterialKey(null);
              }}
              className="min-h-[36px] px-2.5 rounded-md text-xs font-semibold text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>閉じる</span>
            </button>
          </div>

          {selectedSubjectMaterials.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg p-6 text-center space-y-2">
              <BookOpen className="w-6 h-6 text-zinc-400 mx-auto" />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {selectedBreakdownSubject.subjectName}に表示できる教材・学習記録はまだありません。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {selectedSubjectMaterials.map((item) => {
                const coverSubject =
                  subjectMap.get(item.material.subjectId) ||
                  subjectMap.get(selectedBreakdownSubject.subjectId);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedMaterialKey(item.key)}
                    className="group bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-lg p-3 flex flex-col justify-between gap-2.5 text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-500"
                  >
                    <div className="py-1 w-full">
                      <MaterialCover material={item.material} subject={coverSubject} size="md" />
                    </div>

                    <div className="space-y-1 w-full">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2 min-h-[2rem]">
                        {item.material.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        <span>
                          {getMaterialCategory(item.material) === 'textbook' ? '教科書' : '演習'}
                        </span>
                        {!item.isDeleted &&
                          !item.isHidden &&
                          !item.movedToSubjectName &&
                          isTeacherManagedMaterial(item.material) && (
                            <>
                              <span className="mx-1" aria-hidden="true">·</span>
                              <span>標準</span>
                            </>
                          )}
                        {item.isDeleted && (
                          <>
                            <span className="mx-1" aria-hidden="true">·</span>
                            <span>削除済み</span>
                          </>
                        )}
                        {item.isHidden && (
                          <>
                            <span className="mx-1" aria-hidden="true">·</span>
                            <span>非表示</span>
                          </>
                        )}
                        {item.movedToSubjectName && (
                          <>
                            <span className="mx-1" aria-hidden="true">·</span>
                            <span>{item.movedToSubjectName}</span>
                          </>
                        )}
                      </div>
                      <div
                        className={`pt-1 border-t border-zinc-100 dark:border-zinc-800 font-mono tabular-nums text-xs ${
                          item.totalMinutes > 0
                            ? 'font-bold text-zinc-900 dark:text-zinc-100'
                            : 'font-medium text-zinc-400 dark:text-zinc-500'
                        }`}
                      >
                        {formatMinutes(item.totalMinutes)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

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

      {/* 教材別の総勉強時間モーダル */}
      <MaterialStatsModal
        isOpen={Boolean(selectedMaterialSummary && selectedBreakdownSubject)}
        summary={selectedMaterialSummary}
        subject={
          selectedMaterialSummary
            ? subjectMap.get(selectedMaterialSummary.material.subjectId) ||
              (selectedBreakdownSubject
                ? subjectMap.get(selectedBreakdownSubject.subjectId)
                : undefined)
            : undefined
        }
        subjectName={selectedBreakdownSubject?.subjectName || ''}
        subjectColor={selectedBreakdownSubject?.color || '#64748b'}
        subjectTotalMinutes={selectedBreakdownSubject?.minutes || 0}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setSelectedMaterialKey(null)}
        onStartRecord={(mat) => {
          setSelectedMaterialKey(null);
          setPendingRecordContext({
            subjectId: mat.subjectId || 'other',
            materialId: mat.id,
          });
          setActiveTab('record');
        }}
      />
    </div>
  );
};
