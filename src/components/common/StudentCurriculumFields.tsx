/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  ELECTIVE_SUBJECT_OPTIONS,
  SCHOOL_CURRICULUM,
  StudentTrack,
  applyCurriculumForGradeAndTrack,
  getElectiveSubjectLabel,
} from '../../domain/models/index.ts';

interface StudentCurriculumFieldsProps {
  grade?: number;
  track: StudentTrack;
  electiveSubjects: string[];
  onChange: (next: { track: StudentTrack; electiveSubjects: string[] }) => void;
  compact?: boolean;
}

export const StudentCurriculumFields: React.FC<StudentCurriculumFieldsProps> = ({
  grade = 2,
  track,
  electiveSubjects,
  onChange,
  compact = false,
}) => {
  const isGrade1 = Number(grade) === 1;
  const activeExtrasCount = electiveSubjects.filter((id) =>
    (SCHOOL_CURRICULUM.extraElectiveIds as readonly string[]).includes(id)
  ).length;
  const [showExtras, setShowExtras] = useState<boolean>(activeExtrasCount > 0);

  const handleSelectTrack = (nextTrack: StudentTrack) => {
    const next = applyCurriculumForGradeAndTrack(grade, nextTrack, electiveSubjects, grade);
    onChange(next);
  };

  const handleSelectExclusive = (exclusiveId: string) => {
    if (track !== 'humanities' && track !== 'science') return;
    const extras = electiveSubjects.filter((id) =>
      (SCHOOL_CURRICULUM.extraElectiveIds as readonly string[]).includes(id)
    );
    const autoIds =
      track === 'humanities'
        ? SCHOOL_CURRICULUM.grade23.humanities.autoElectiveIds
        : SCHOOL_CURRICULUM.grade23.science.autoElectiveIds;
    onChange({
      track,
      electiveSubjects: Array.from(new Set([...autoIds, exclusiveId, ...extras])),
    });
  };

  const handleToggleExtra = (extraId: string) => {
    const exists = electiveSubjects.includes(extraId);
    const nextElectives = exists
      ? electiveSubjects.filter((id) => id !== extraId)
      : [...electiveSubjects, extraId];
    onChange({
      track: isGrade1 ? 'undecided' : track,
      electiveSubjects: nextElectives,
    });
  };

  const extraOptions = ELECTIVE_SUBJECT_OPTIONS.filter((opt) =>
    (SCHOOL_CURRICULUM.extraElectiveIds as readonly string[]).includes(opt.id)
  );

  return (
    <div className="space-y-3">
      {isGrade1 ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              1年生の履修科目（全クラス共通）
            </span>
            <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              8科目共通
            </span>
          </div>
          <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-relaxed">
            {SCHOOL_CURRICULUM.grade1.coreSubjectNames.join(' · ')}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            1年生は文理共通で上記8科目を履修するため、1学年向けの標準教材が自動で表示されます。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
              文理選択（記録画面の標準教材表示に連動）
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'undecided', label: '未選択' },
                  { id: 'humanities', label: '文系' },
                  { id: 'science', label: '理系' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectTrack(opt.id)}
                  className={`${
                    compact ? 'py-2 px-2.5' : 'py-2 px-3'
                  } rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    track === opt.id
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {track === 'humanities' && (
            <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="space-y-0.5">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 block">
                  文系 共通履修科目
                </span>
                <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {SCHOOL_CURRICULUM.grade23.humanities.commonSubjectNames.join(' · ')}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  選択科目（いずれか1つを選択）
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SCHOOL_CURRICULUM.grade23.humanities.exclusiveElectiveIds.map((id) => {
                    const active = electiveSubjects.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSelectExclusive(id)}
                        className={`py-2 px-3 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {getElectiveSubjectLabel(id)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {track === 'science' && (
            <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="space-y-0.5">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 block">
                  理系 共通履修科目
                </span>
                <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {SCHOOL_CURRICULUM.grade23.science.commonSubjectNames.join(' · ')}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  選択科目（いずれか1つを選択）
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SCHOOL_CURRICULUM.grade23.science.exclusiveElectiveIds.map((id) => {
                    const active = electiveSubjects.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSelectExclusive(id)}
                        className={`py-2 px-3 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {getElectiveSubjectLabel(id)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {track === 'undecided' && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              文系・理系を選択すると、共通科目と選択科目（日本史/世界史 または 生物/物理）を設定できます。
            </p>
          )}
        </div>
      )}

      {/* 任意の補助・発展科目（デフォルト折りたたみ） */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowExtras((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer whitespace-nowrap"
        >
          {showExtras ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
          <span>
            その他の選択科目（発展・特例）
            {activeExtrasCount > 0 ? ` · ${activeExtrasCount}件選択中` : ''}
          </span>
        </button>

        {showExtras && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {extraOptions.map((opt) => {
              const active = electiveSubjects.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleToggleExtra(opt.id)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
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
  );
};
