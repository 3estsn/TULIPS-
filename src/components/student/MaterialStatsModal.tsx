/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  Material,
  StudyMethod,
  StudyRecord,
  Subject,
  getMaterialCategory,
} from '../../domain/models/index.ts';
import {
  addDaysToIsoDate,
  formatJstDateLabel,
  getJstDayOfWeek,
  getJstTodayIso,
  parseIsoDateParts,
  toJstDateString,
} from '../../utils/jstDate.ts';
import { formatMinutes } from '../../utils/timeFormat.ts';
import { MaterialCover } from './record/MaterialCover.tsx';

export interface MaterialStudySummary {
  key: string;
  material: Material;
  subjectId: string;
  totalMinutes: number;
  otherSubjectMinutes: number;
  todayMinutes: number;
  thisWeekMinutes: number;
  thisMonthMinutes: number;
  thisFiscalYearMinutes: number;
  recordCount: number;
  lastDate: string | null;
  records: StudyRecord[];
  isDeleted: boolean;
  isHidden: boolean;
  movedToSubjectName?: string;
}

const DEFAULT_VISIBLE_RECORDS = 10;

function formatMethodLabel(method: StudyMethod): string {
  if (method === 'manual') return '手動入力';
  if (method === 'timer_countup') return 'カウントアップ';
  return 'カウントダウン';
}

export function buildSubjectMaterialSummaries(params: {
  subjectId: string;
  allMaterials: Material[];
  visibleMaterialIds: Set<string>;
  allRecords: StudyRecord[];
  subjects: Subject[];
  todayIso?: string;
}): MaterialStudySummary[] {
  const { subjectId, allMaterials, visibleMaterialIds, allRecords, subjects, todayIso } = params;

  const todayStr = todayIso ? toJstDateString(todayIso) : getJstTodayIso();
  const todayParts = parseIsoDateParts(todayStr) ?? parseIsoDateParts(getJstTodayIso())!;
  const dayOfWeek = getJstDayOfWeek(todayStr);
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayStr = addDaysToIsoDate(todayStr, diffToMonday);
  const sundayStr = addDaysToIsoDate(mondayStr, 6);
  const monthStartStr = `${todayParts.year}-${String(todayParts.month).padStart(2, '0')}-01`;
  const fiscalYear = todayParts.month >= 4 ? todayParts.year : todayParts.year - 1;
  const fiscalStartStr = `${fiscalYear}-04-01`;

  const materialById = new Map<string, Material>();
  allMaterials.forEach((m) => materialById.set(m.id, m));

  const subjectNameById = new Map<string, string>();
  subjects.forEach((s) => subjectNameById.set(s.id, s.name));

  // 教科変更前の記録がある場合でも全体累計を把握できるよう他教科分を集計
  const otherSubjectMinutesByMaterialId = new Map<string, number>();
  const recordsByKey = new Map<string, StudyRecord[]>();

  for (const rec of allRecords) {
    const recSubjectId = rec.subjectId || 'other';
    const mins = Number(rec.durationMinutes) || 0;
    if (recSubjectId !== subjectId) {
      if (rec.materialId) {
        otherSubjectMinutesByMaterialId.set(
          rec.materialId,
          (otherSubjectMinutesByMaterialId.get(rec.materialId) || 0) + mins
        );
      }
      continue;
    }
    const key = rec.materialId
      ? rec.materialId
      : `name:${(rec.materialName || '').trim() || '未設定'}`;
    const list = recordsByKey.get(key);
    if (list) {
      list.push(rec);
    } else {
      recordsByKey.set(key, [rec]);
    }
  }

  // 表示中の教材（0分のものも含む）＋ この教科の記録が存在する教材（削除済み・非表示含む）
  const orderedKeys: string[] = [];
  const seenKeys = new Set<string>();
  const visibleRank = new Map<string, number>();

  for (const mat of allMaterials) {
    if (!visibleMaterialIds.has(mat.id)) continue;
    if ((mat.subjectId || 'other') !== subjectId) continue;
    if (!seenKeys.has(mat.id)) {
      seenKeys.add(mat.id);
      visibleRank.set(mat.id, orderedKeys.length);
      orderedKeys.push(mat.id);
    }
  }

  for (const key of recordsByKey.keys()) {
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      orderedKeys.push(key);
    }
  }

  const summaries: MaterialStudySummary[] = orderedKeys.map((key) => {
    const matRecords = [...(recordsByKey.get(key) || [])].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    const catalogMaterial = materialById.get(key);
    const latestRecord = matRecords[0];
    const isDeleted = !catalogMaterial;
    const catalogSubjectId = catalogMaterial ? catalogMaterial.subjectId || 'other' : subjectId;
    const movedToSubjectName =
      catalogMaterial && catalogSubjectId !== subjectId
        ? subjectNameById.get(catalogSubjectId) || '他教科'
        : undefined;
    const isHidden =
      Boolean(catalogMaterial) &&
      catalogSubjectId === subjectId &&
      !visibleMaterialIds.has(catalogMaterial!.id);

    const material: Material = catalogMaterial || {
      id: latestRecord?.materialId || key,
      name: (latestRecord?.materialName || '').trim() || '削除された教材',
      subjectId,
      isDefault: false,
      materialCategory: 'workbook',
    };

    let totalMinutes = 0;
    let todayMinutes = 0;
    let thisWeekMinutes = 0;
    let thisMonthMinutes = 0;
    let thisFiscalYearMinutes = 0;

    for (const rec of matRecords) {
      const mins = Number(rec.durationMinutes) || 0;
      totalMinutes += mins;
      if (rec.date === todayStr) todayMinutes += mins;
      if (rec.date >= mondayStr && rec.date <= sundayStr) thisWeekMinutes += mins;
      if (rec.date >= monthStartStr && rec.date <= todayStr) thisMonthMinutes += mins;
      if (rec.date >= fiscalStartStr && rec.date <= todayStr) thisFiscalYearMinutes += mins;
    }

    const otherSubjectMinutes = catalogMaterial
      ? otherSubjectMinutesByMaterialId.get(catalogMaterial.id) || 0
      : latestRecord?.materialId
        ? otherSubjectMinutesByMaterialId.get(latestRecord.materialId) || 0
        : 0;

    return {
      key,
      material,
      subjectId,
      totalMinutes,
      otherSubjectMinutes,
      todayMinutes,
      thisWeekMinutes,
      thisMonthMinutes,
      thisFiscalYearMinutes,
      recordCount: matRecords.length,
      lastDate: latestRecord?.date || null,
      records: matRecords,
      isDeleted,
      isHidden,
      movedToSubjectName,
    };
  });

  return summaries.sort((a, b) => {
    if (b.totalMinutes !== a.totalMinutes) return b.totalMinutes - a.totalMinutes;
    if (a.lastDate !== b.lastDate) {
      if (!a.lastDate) return 1;
      if (!b.lastDate) return -1;
      return b.lastDate.localeCompare(a.lastDate);
    }
    const ra = visibleRank.get(a.key);
    const rb = visibleRank.get(b.key);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.material.name.localeCompare(b.material.name, 'ja');
  });
}

interface MaterialStatsModalProps {
  isOpen: boolean;
  summary: MaterialStudySummary | null;
  subject?: Subject;
  subjectName: string;
  subjectColor: string;
  subjectTotalMinutes: number;
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onStartRecord?: (material: Material) => void;
}

export const MaterialStatsModal: React.FC<MaterialStatsModalProps> = ({
  isOpen,
  summary,
  subject,
  subjectName,
  subjectColor,
  subjectTotalMinutes,
  accentColor,
  accentForeground,
  onClose,
  onStartRecord,
}) => {
  const [showAllRecords, setShowAllRecords] = useState<boolean>(false);

  useEffect(() => {
    setShowAllRecords(false);
  }, [isOpen, summary?.key]);

  useEffect(() => {
    if (!isOpen || !summary) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, summary, onClose]);

  if (!isOpen || !summary) return null;

  const sharePct =
    subjectTotalMinutes > 0
      ? Math.min(100, Math.round((summary.totalMinutes / subjectTotalMinutes) * 100))
      : 0;
  const averageMinutes =
    summary.recordCount > 0 ? Math.round(summary.totalMinutes / summary.recordCount) : 0;
  const visibleRecords = showAllRecords
    ? summary.records
    : summary.records.slice(0, DEFAULT_VISIBLE_RECORDS);
  const remainingCount = summary.records.length - visibleRecords.length;
  const isTextbook = getMaterialCategory(summary.material) === 'textbook';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="material-stats-modal-title"
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-lg sm:rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <MaterialCover material={summary.material} subject={subject} size="sm" />
            <div className="min-w-0 pt-0.5">
              <h2
                id="material-stats-modal-title"
                className="text-sm font-bold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2"
              >
                {summary.material.name}
              </h2>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: subjectColor }}
                  />
                  <span>{subjectName}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{isTextbook ? '教科書' : '演習教材'}</span>
                {summary.isDeleted && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>削除済み</span>
                  </>
                )}
                {summary.isHidden && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>非表示</span>
                  </>
                )}
                {summary.movedToSubjectName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>現在は{summary.movedToSubjectName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] -mt-1 -mr-1 rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 本文（単一階層・ヘアライン分割） */}
        <div className="overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
          {/* 総勉強時間（メイン指標） */}
          <div className="p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {summary.otherSubjectMinutes > 0
                  ? `${subjectName}での総勉強時間`
                  : '総勉強時間（累計）'}
              </span>
              {subjectTotalMinutes > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  <span className="font-sans">{subjectName}全体の</span> {sharePct}%
                </span>
              )}
            </div>

            <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight text-zinc-900 dark:text-zinc-100">
              {formatMinutes(summary.totalMinutes)}
            </div>

            {subjectTotalMinutes > 0 && (
              <div className="h-1.5 rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${sharePct}%`,
                    backgroundColor: subjectColor,
                  }}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums pt-0.5">
              <span>
                <span className="font-sans">記録</span> {summary.recordCount}回
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <span className="font-sans">1回平均</span>{' '}
                {summary.recordCount > 0 ? formatMinutes(averageMinutes) : '-'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <span className="font-sans">最終学習</span>{' '}
                {summary.lastDate ? formatJstDateLabel(summary.lastDate) : '記録なし'}
              </span>
            </div>

            {summary.otherSubjectMinutes > 0 && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                <span className="font-sans">他教科での記録を含む全累計:</span>{' '}
                {formatMinutes(summary.totalMinutes + summary.otherSubjectMinutes)}
              </p>
            )}
          </div>

          {/* 期間別内訳 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 font-mono tabular-nums">
            <div className="p-3.5 border-r border-b sm:border-b-0 border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
                今日
              </div>
              <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {formatMinutes(summary.todayMinutes)}
              </div>
            </div>
            <div className="p-3.5 border-b sm:border-b-0 sm:border-r border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
                今週
              </div>
              <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {formatMinutes(summary.thisWeekMinutes)}
              </div>
            </div>
            <div className="p-3.5 border-r border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
                今月
              </div>
              <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {formatMinutes(summary.thisMonthMinutes)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
                今年度
              </div>
              <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                {formatMinutes(summary.thisFiscalYearMinutes)}
              </div>
            </div>
          </div>

          {/* 学習記録リスト */}
          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                学習記録
              </span>
              <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {summary.recordCount}件
              </span>
            </div>

            {visibleRecords.length === 0 ? (
              <p className="py-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                この教材の学習記録はまだありません。
              </p>
            ) : (
              <div>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {visibleRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="py-2 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                          <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100 font-semibold">
                            {rec.date}
                          </span>
                          <span className="text-zinc-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {formatMethodLabel(rec.method)}
                          </span>
                        </div>
                        {rec.notes && (
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {rec.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0">
                        {formatMinutes(Number(rec.durationMinutes) || 0)}
                      </span>
                    </div>
                  ))}
                </div>

                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllRecords(true)}
                    className="mt-2 w-full min-h-[38px] rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                  >
                    すべて表示（残り{remainingCount}件）
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* フッター */}
        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50 dark:bg-zinc-900/80 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            閉じる
          </button>
          {!summary.isDeleted && onStartRecord && (
            <button
              type="button"
              onClick={() => onStartRecord(summary.material)}
              className="min-h-[40px] px-4 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap hover:opacity-95 transition-opacity"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              この教材で記録する
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
