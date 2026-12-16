/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  ELECTIVE_SUBJECT_OPTIONS,
  MaterialTargetTrack,
  SCHOOL_CURRICULUM,
  formatTargetGradesLabel,
  formatTargetTracksLabel,
  getElectiveSubjectLabel,
} from '../../domain/models/index.ts';

const HUMANITIES_ELECTIVE_IDS = [
  'japanese_history',
  'world_history',
  'politics_economics',
] as const;

const SCIENCE_ELECTIVE_IDS = [
  'biology',
  'physics',
  'geography',
] as const;

const COMMON_AND_OTHER_ELECTIVE_IDS = [
  'chemistry',
  'modern_history',
  'public_civics',
  'math_3c',
  'earth_science',
  'ethics',
] as const;

interface MaterialDeliveryTargetFieldsProps {
  targetGrades: number[];
  targetTracks: MaterialTargetTrack[];
  targetElectiveSubjects: string[];
  onChangeGrades: (nextGrades: number[], autoClearedTrack: boolean) => void;
  onChangeTracks: (nextTracks: MaterialTargetTrack[]) => void;
  onChangeElectives: (nextElectives: string[]) => void;
  teacherDefaultGradeHint?: number;
  showSummaryLine?: boolean;
  wideLayout?: boolean;
}

export const MaterialDeliveryTargetFields: React.FC<MaterialDeliveryTargetFieldsProps> = ({
  targetGrades,
  targetTracks,
  targetElectiveSubjects,
  onChangeGrades,
  onChangeTracks,
  onChangeElectives,
  teacherDefaultGradeHint,
  showSummaryLine = false,
  wideLayout = false,
}) => {
  const isGrade1Only = targetGrades.length === 1 && targetGrades[0] === 1;
  const activeTrack: 'common' | MaterialTargetTrack =
    targetTracks.length === 1 ? targetTracks[0] : 'common';

  const hasNonGrade1Elective = useMemo(
    () =>
      targetElectiveSubjects.some(
        (id) => !(SCHOOL_CURRICULUM.grade1.autoElectiveIds as readonly string[]).includes(id)
      ),
    [targetElectiveSubjects]
  );

  const [showExtraForGrade1, setShowExtraForGrade1] = useState<boolean>(hasNonGrade1Elective);

  const optionById = useMemo(
    () => new Map(ELECTIVE_SUBJECT_OPTIONS.map((opt) => [opt.id, opt])),
    []
  );

  const handleToggleGrade = (gradeNum: number) => {
    let next: number[];
    if (targetGrades.includes(gradeNum)) {
      if (targetGrades.length <= 1) return;
      next = targetGrades.filter((g) => g !== gradeNum);
    } else {
      next = [...targetGrades, gradeNum].sort((a, b) => a - b);
    }
    const nextIsGrade1Only = next.length === 1 && next[0] === 1;
    const autoCleared = nextIsGrade1Only && targetTracks.length > 0;
    onChangeGrades(next, autoCleared);
    if (autoCleared) {
      onChangeTracks([]);
    }
  };

  const handleSelectAllGrades = () => {
    onChangeGrades([1, 2, 3], false);
  };

  const handleToggleElective = (electiveId: string) => {
    const next = targetElectiveSubjects.includes(electiveId)
      ? targetElectiveSubjects.filter((id) => id !== electiveId)
      : [...targetElectiveSubjects, electiveId];
    onChangeElectives(next);
  };

  // 文理と反対側の専属科目が選択されている場合の静かな注意喚起
  const mismatchWarning = useMemo(() => {
    if (isGrade1Only || activeTrack === 'common') return '';
    if (activeTrack === 'humanities') {
      const mismatched = targetElectiveSubjects
        .filter((id) => (SCIENCE_ELECTIVE_IDS as readonly string[]).includes(id))
        .map(getElectiveSubjectLabel);
      if (mismatched.length > 0) {
        return `「文系のみ」に理系区分科目（${mismatched.join('・')}）が含まれています。`;
      }
    }
    if (activeTrack === 'science') {
      const mismatched = targetElectiveSubjects
        .filter((id) => (HUMANITIES_ELECTIVE_IDS as readonly string[]).includes(id))
        .map(getElectiveSubjectLabel);
      if (mismatched.length > 0) {
        return `「理系のみ」に文系区分科目（${mismatched.join('・')}）が含まれています。`;
      }
    }
    return '';
  }, [isGrade1Only, activeTrack, targetElectiveSubjects]);

  const renderElectiveRow = (
    label: string,
    ids: readonly string[],
    emphasized: boolean = false
  ) => (
    <div key={label} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
      <span
        className={`text-[11px] font-semibold sm:w-24 shrink-0 whitespace-nowrap ${
          emphasized
            ? 'text-zinc-800 dark:text-zinc-200'
            : 'text-zinc-500 dark:text-zinc-400'
        }`}
      >
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {ids.map((id) => {
          const opt = optionById.get(id);
          if (!opt) return null;
          const selected = targetElectiveSubjects.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleToggleElective(opt.id)}
              aria-pressed={selected}
              className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                selected
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const electiveGroups = useMemo(() => {
    if (activeTrack === 'science') {
      return [
        { label: '理系選択', ids: SCIENCE_ELECTIVE_IDS, emphasized: true },
        { label: '共通・その他', ids: COMMON_AND_OTHER_ELECTIVE_IDS, emphasized: false },
        { label: '文系選択', ids: HUMANITIES_ELECTIVE_IDS, emphasized: false },
      ];
    }
    if (activeTrack === 'humanities') {
      return [
        { label: '文系選択', ids: HUMANITIES_ELECTIVE_IDS, emphasized: true },
        { label: '共通・その他', ids: COMMON_AND_OTHER_ELECTIVE_IDS, emphasized: false },
        { label: '理系選択', ids: SCIENCE_ELECTIVE_IDS, emphasized: false },
      ];
    }
    return [
      { label: '文系選択', ids: HUMANITIES_ELECTIVE_IDS, emphasized: false },
      { label: '理系選択', ids: SCIENCE_ELECTIVE_IDS, emphasized: false },
      { label: '共通・その他', ids: COMMON_AND_OTHER_ELECTIVE_IDS, emphasized: false },
    ];
  }, [activeTrack]);

  const grade1OtherIds = useMemo(
    () =>
      ELECTIVE_SUBJECT_OPTIONS.map((o) => o.id).filter(
        (id) => !(SCHOOL_CURRICULUM.grade1.autoElectiveIds as readonly string[]).includes(id)
      ),
    []
  );

  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-1 ${wideLayout ? 'md:grid-cols-2' : 'sm:grid-cols-2'} gap-3.5`}>
        {/* 表示対象学年 */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
            表示対象学年
          </label>
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs">
            {[1, 2, 3].map((gNum) => {
              const active = targetGrades.includes(gNum);
              return (
                <button
                  key={gNum}
                  type="button"
                  onClick={() => handleToggleGrade(gNum)}
                  aria-pressed={active}
                  className={`py-1.5 rounded font-bold cursor-pointer whitespace-nowrap transition-colors font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                    active
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {gNum}年
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleSelectAllGrades}
              aria-pressed={targetGrades.length === 3}
              className={`py-1.5 rounded font-semibold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                targetGrades.length === 3
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              全学年
            </button>
          </div>
          {teacherDefaultGradeHint && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {formatTargetGradesLabel(targetGrades)}に表示（生徒側での削除不可 · 担当学年: {teacherDefaultGradeHint}年）
            </p>
          )}
        </div>

        {/* 対象文理 */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
            対象文理
          </label>
          {isGrade1Only ? (
            <div className="h-[34px] px-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 flex items-center text-xs font-medium text-zinc-600 dark:text-zinc-300">
              1年共通（文理未分化）
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs">
              {(
                [
                  { id: 'common', label: '文理共通', val: [] as MaterialTargetTrack[] },
                  { id: 'humanities', label: '文系のみ', val: ['humanities'] as MaterialTargetTrack[] },
                  { id: 'science', label: '理系のみ', val: ['science'] as MaterialTargetTrack[] },
                ] as const
              ).map((opt) => {
                const isActive = activeTrack === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTracks([...opt.val])}
                    aria-pressed={isActive}
                    className={`py-1.5 px-1.5 rounded font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                      isActive
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 対象選択科目 */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
            対象選択科目
            <span className="font-normal text-zinc-400 dark:text-zinc-500 ml-1.5">
              任意 · 未選択時は対象学年・文理の全員に表示
            </span>
          </label>
          {targetElectiveSubjects.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeElectives([])}
              className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 underline-offset-2 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              指定なしに戻す
            </button>
          )}
        </div>

        {isGrade1Only ? (
          <div className="space-y-2">
            {renderElectiveRow('1年共通科目', SCHOOL_CURRICULUM.grade1.autoElectiveIds, true)}
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              1年生は国・英・数・生物・物理・地理・歴史総合・公共を共通履修するため、通常は未選択で構いません。
            </p>
            {(showExtraForGrade1 || hasNonGrade1Elective) ? (
              <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-1.5">
                {renderElectiveRow('その他の科目', grade1OtherIds, false)}
                {!hasNonGrade1Elective && (
                  <button
                    type="button"
                    onClick={() => setShowExtraForGrade1(false)}
                    className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    その他の科目を隠す
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowExtraForGrade1(true)}
                className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline-offset-2 hover:underline cursor-pointer"
              >
                + その他の科目を指定する
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {electiveGroups.map((group) =>
              renderElectiveRow(group.label, group.ids, group.emphasized)
            )}
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              2・3年は文系「化学・政治経済＋日本史/世界史」、理系「化学・地理＋生物/物理」で自動判定されます。
            </p>
          </div>
        )}

        {mismatchWarning && (
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
            {mismatchWarning}
          </p>
        )}
      </div>

      {showSummaryLine && (
        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
          現在の配信対象:{' '}
          <span className="font-semibold text-zinc-700 dark:text-zinc-200">
            {formatTargetGradesLabel(targetGrades)}
            {' · '}
            {isGrade1Only ? '1年共通' : formatTargetTracksLabel(targetTracks)}
            {targetElectiveSubjects.length > 0
              ? ` · ${targetElectiveSubjects.map(getElectiveSubjectLabel).join('・')}`
              : ' · 全選択科目共通'}
          </span>
        </div>
      )}
    </div>
  );
};
