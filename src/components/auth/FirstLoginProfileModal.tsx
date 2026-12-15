/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Check, RefreshCw, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { StudentTrack, applyCurriculumForGradeAndTrack } from '../../domain/models/index.ts';
import { StudentCurriculumFields } from '../common/StudentCurriculumFields.tsx';

export const FirstLoginProfileModal: React.FC = () => {
  const { currentUser, updateUserProfile, accentColor, accentForeground } = useApp();
  const [name, setName] = useState<string>(currentUser?.name || '');
  const [grade, setGrade] = useState<number>(currentUser?.grade || 2);
  const [classRoom, setClassRoom] = useState<string>(currentUser?.classRoom || '1組');
  const [studentNumber, setStudentNumber] = useState<number>(currentUser?.studentNumber || 1);
  const [track, setTrack] = useState<StudentTrack>(currentUser?.track || 'undecided');
  const [electiveSubjects, setElectiveSubjects] = useState<string[]>(
    currentUser?.electiveSubjects || []
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [avatarBroken, setAvatarBroken] = useState<boolean>(false);

  if (!currentUser || currentUser.role !== 'student' || currentUser.profileInitialized !== false) {
    return null;
  }

  const handleGradeChange = (nextGrade: number) => {
    const synced = applyCurriculumForGradeAndTrack(nextGrade, track, electiveSubjects, grade);
    setGrade(nextGrade);
    setTrack(synced.track);
    setElectiveSubjects(synced.electiveSubjects);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateUserProfile({
        name: name.trim() || currentUser.name,
        grade: Number(grade),
        classRoom: classRoom.trim() || '1組',
        studentNumber: Number(studentNumber),
        track,
        electiveSubjects,
        profileInitialized: true,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSkip = async () => {
    setIsSaving(true);
    try {
      await updateUserProfile({ profileInitialized: true });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 flex items-center space-x-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          {currentUser.avatarUrl && !avatarBroken ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarBroken(true)}
              className="w-10 h-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              {currentUser.name ? currentUser.name.charAt(0) : <UserCheck className="w-5 h-5" />}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              初回ログイン設定
            </div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
              プロフィールを確認してください
            </h2>
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
              {currentUser.email}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4 text-xs sm:text-sm">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                表示名（氏名）
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例: 山田 花子"
                className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  学年
                </label>
                <select
                  value={grade}
                  onChange={(e) => handleGradeChange(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums"
                >
                  <option value={1}>1年</option>
                  <option value={2}>2年</option>
                  <option value={3}>3年</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  クラス
                </label>
                <input
                  type="text"
                  required
                  value={classRoom}
                  onChange={(e) => setClassRoom(e.target.value)}
                  placeholder="1組"
                  className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  出席番号
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  required
                  value={studentNumber}
                  onChange={(e) => setStudentNumber(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums focus:outline-hidden"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <StudentCurriculumFields
                compact
                grade={grade}
                track={track}
                electiveSubjects={electiveSubjects}
                onChange={(next) => {
                  setTrack(next.track);
                  setElectiveSubjects(next.electiveSubjects);
                }}
              />
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-1.5 shrink-0">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2.5 rounded-md font-bold text-sm flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity whitespace-nowrap"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              {isSaving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>この内容で始める</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleSkip}
              disabled={isSaving}
              className="w-full py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
            >
              あとで設定画面から変更する
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
