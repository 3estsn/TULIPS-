/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  User,
  Palette,
  Sun,
  Moon,
  Check,
  GraduationCap,
  LogOut,
  Save,
  CheckCircle,
  RefreshCw,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export const SettingsView: React.FC = () => {
  const {
    currentUser,
    subjects,
    updateUserProfile,
    logout,
    theme,
    setTheme,
    accentColor,
    accentForeground,
    setAccentColor,
    setActiveTab,
  } = useApp();

  const [name, setName] = useState<string>(currentUser?.name || '');
  const [grade, setGrade] = useState<number>(currentUser?.grade || 2);
  const [classRoom, setClassRoom] = useState<string>(currentUser?.classRoom || '1組');
  const [studentNumber, setStudentNumber] = useState<number>(currentUser?.studentNumber || 1);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState<number>(() =>
    Math.round((currentUser?.weeklyGoalMinutes || 900) / 60)
  );
  const [focusSubjectId, setFocusSubjectId] = useState<string>(currentUser?.focusSubjectId || 'math');
  const [customHex, setCustomHex] = useState<string>(accentColor);
  const [savedMessage, setSavedMessage] = useState<string>('');
  const [avatarBroken, setAvatarBroken] = useState<boolean>(false);

  // アカウント切替・更新時にフォーム入力値を完全同期（前アカウントの値が残るバグを解消）
  useEffect(() => {
    if (!currentUser) return;
    setName(currentUser.name || '');
    setGrade(currentUser.grade || 2);
    setClassRoom(
      currentUser.classRoom ||
        (currentUser.role === 'teacher'
          ? '担当教諭'
          : currentUser.role === 'system'
          ? 'システム管理'
          : '1組')
    );
    setStudentNumber(currentUser.studentNumber || 1);
    setWeeklyGoalHours(Math.round((currentUser.weeklyGoalMinutes || 900) / 60));
    setFocusSubjectId(currentUser.focusSubjectId || 'math');
    setAvatarBroken(false);
  }, [
    currentUser?.id,
    currentUser?.name,
    currentUser?.grade,
    currentUser?.classRoom,
    currentUser?.studentNumber,
    currentUser?.weeklyGoalMinutes,
    currentUser?.focusSubjectId,
    currentUser?.role,
    currentUser?.avatarUrl,
  ]);

  const isTeacher = currentUser?.role === 'teacher';
  const isSystem = currentUser?.role === 'system';
  const isStaff = isTeacher || isSystem;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfile({
      name: name.trim(),
      grade: isStaff ? undefined : Number(grade),
      classRoom: classRoom.trim(),
      studentNumber: isStaff ? undefined : Number(studentNumber),
      weeklyGoalMinutes: isStaff ? undefined : Math.max(1, weeklyGoalHours) * 60,
      focusSubjectId: isStaff ? undefined : focusSubjectId,
    });
    setSavedMessage('アカウント設定を保存しました。');
    setTimeout(() => setSavedMessage(''), 3000);
  };

  const handleCustomColorApply = () => {
    if (/^#[0-9A-Fa-f]{6}$/.test(customHex)) {
      setAccentColor(customHex);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4 text-xs sm:text-sm">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100">
          設定
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
          アカウント情報、生徒・教員モードの切替、目標時間、重視する科目、UI外観をカスタマイズできます。
        </p>
      </div>

      {savedMessage && (
        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 flex items-center space-x-2 text-xs font-medium">
          <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{savedMessage}</span>
        </div>
      )}

      {/* 画面モード切替（システム管理者のみ切替可能。生徒・教員は自身の固定ロールを表示） */}
      {currentUser?.role === 'system' ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center space-x-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
            <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              画面モードの切替（システム管理者権限）
            </h2>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            システムアカウントは生徒画面・教員画面・システム管理画面の3種類全てを切り替えて点検・操作できます。
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">生徒画面をプレビュー</span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                学習記録表・統計・スケジュール
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('teacher_stats')}
              className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">教員画面をプレビュー</span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                生徒統計一覧・課題配信
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('system_users')}
              className="p-3.5 rounded-xl border border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-indigo-900 dark:text-indigo-200">ユーザー管理・編集</span>
                <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                生徒/先生アカウントの編集・削除
              </p>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center space-x-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
            <GraduationCap className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              画面権限情報
            </h2>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">現在のアカウント権限:</span>
            <span className={`text-xs font-bold ${
              currentUser?.role === 'teacher'
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-emerald-700 dark:text-emerald-300'
            }`}>
              {currentUser?.role === 'teacher' ? '教員アカウント（教員画面専用）' : '生徒アカウント（生徒画面専用）'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            ※教員アカウントは教員画面のみ、生徒アカウントは生徒画面のみ閲覧可能です。ロールや学年・クラス等の変更はシステム管理者にお問い合わせください。
          </p>
        </div>
      )}

      {/* ログアウト管理 */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            セッションログアウト
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            ログアウトすると、ログイン画面が表示されます。
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer flex items-center justify-center space-x-1.5 shadow-2xs shrink-0 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>ログアウトする</span>
        </button>
      </div>

      {/* UI外観設定（テーマ & アクセントカラー） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center space-x-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
          <Palette className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            UIの外観設定
          </h2>
        </div>

        {/* テーマ（ライト / ダーク） */}
        <div>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
            カラーテーマ
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-3.5 rounded-xl border flex items-center justify-center space-x-2 font-semibold text-xs transition-all cursor-pointer ${
                theme === 'light'
                  ? 'border-zinc-900 bg-zinc-100 dark:bg-zinc-800 text-zinc-900'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-600'
              }`}
            >
              <Sun className="w-4 h-4 text-amber-500" />
              <span>ライトモード</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-3.5 rounded-xl border flex items-center justify-center space-x-2 font-semibold text-xs transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'border-zinc-100 bg-zinc-800 text-zinc-100'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-400'
              }`}
            >
              <Moon className="w-4 h-4 text-indigo-400" />
              <span>ダークモード</span>
            </button>
          </div>
        </div>

        {/* アクセントカラー選択（標準: ライト#219134 / ダーク#e3fff2） */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              アクセントカラー（標準: {theme === 'dark' ? '#e3fff2' : '#219134'}）
            </label>
            <span className="text-xs font-mono tabular-nums font-medium text-zinc-500 dark:text-zinc-400">
              現在: {accentColor}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: 'default',
                name: theme === 'dark' ? '標準ミント (#e3fff2)' : '標準グリーン (#219134)',
                hex: theme === 'dark' ? '#e3fff2' : '#219134',
              },
              { id: 'sky-blue', name: 'スカイブルー', hex: '#0284c7' },
              { id: 'indigo', name: 'インディゴ', hex: '#4f46e5' },
              { id: 'amber', name: 'アンバーオレンジ', hex: '#d97706' },
              { id: 'rose', name: 'チェリーローズ', hex: '#e11d48' },
            ].map((opt) => {
              const isSelected = accentColor.toLowerCase() === opt.hex.toLowerCase();
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setAccentColor(opt.hex);
                    setCustomHex(opt.hex);
                  }}
                  className={`p-2.5 rounded-xl border flex items-center space-x-2 text-xs font-semibold text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800/80'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0 shadow-xs flex items-center justify-center border border-zinc-200 dark:border-zinc-700"
                    style={{ backgroundColor: opt.hex, color: opt.hex === '#e3fff2' ? '#09090b' : '#ffffff' }}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span className="truncate">{opt.name}</span>
                </button>
              );
            })}
          </div>

          {/* カスタムカラーHex指定 */}
          <div className="mt-3 flex items-center space-x-2">
            <input
              type="text"
              placeholder={theme === 'dark' ? '#e3fff2' : '#219134'}
              value={customHex}
              onChange={(e) => setCustomHex(e.target.value)}
              className="w-32 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-mono tabular-nums text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={handleCustomColorApply}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              HEX色を適用
            </button>
          </div>
        </div>

        {/* 一時的なデザイン案 A / B / C プレビューへの導線（モバイル対応） */}
        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center space-x-1.5">
              <Sparkles className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
              <span>全体UIデザイン案（A / B / C）プレビュー</span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              アプリ全体に適用するデザイン方向性を比較・確認できます。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('design_preview')}
            className="shrink-0 inline-flex items-center space-x-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <span>プレビューを開く</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* アカウント設定 */}
      <form onSubmit={handleProfileSave} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center space-x-2 border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
          <User className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            アカウント情報
          </h2>
        </div>

        {/* アカウント状態とGoogle連携情報 */}
        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            {currentUser?.avatarUrl && !avatarBroken ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
                className="w-9 h-9 rounded-full object-cover border border-zinc-300 dark:border-zinc-600 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-white dark:bg-zinc-700 border border-zinc-300 dark:border-zinc-600 flex items-center justify-center font-bold text-sm text-zinc-700 dark:text-zinc-200 shadow-2xs shrink-0">
                {currentUser?.name ? currentUser.name.charAt(0) : isSystem ? '管' : isTeacher ? '教' : '生'}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center space-x-2 flex-wrap">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  {currentUser?.name || '名称未設定'}
                </span>
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  ·{' '}
                  {isSystem
                    ? 'システム管理者アカウント'
                    : isTeacher
                    ? '先生アカウント'
                    : '生徒アカウント'}
                </span>
              </div>
              <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                {currentUser?.email ? currentUser.email : 'メールアドレス未設定'}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={logout}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center space-x-1.5 cursor-pointer transition-colors shadow-2xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>別アカウントに切替</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
              氏名（表示名）
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
              メールアドレス
            </label>
            <input
              type="email"
              value={currentUser?.email || ''}
              disabled
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800/60 text-zinc-500 font-mono text-sm cursor-not-allowed"
            />
          </div>

          {!isStaff && (
            <>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  学年
                </label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
                >
                  <option value={1}>高校1年生</option>
                  <option value={2}>高校2年生</option>
                  <option value={3}>高校3年生</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  クラス
                </label>
                <input
                  type="text"
                  value={classRoom}
                  onChange={(e) => setClassRoom(e.target.value)}
                  placeholder="例: 1組"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  出席番号
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={studentNumber}
                  onChange={(e) => setStudentNumber(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  1週間の目標学習時間（時間）
                </label>
                <input
                  type="number"
                  min="1"
                  max="86"
                  value={weeklyGoalHours}
                  onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-hidden"
                />
                <span className="text-[11px] text-zinc-400 mt-0.5 block">
                  ホーム画面の目標円グラフに反映されます
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  重視する科目
                </label>
                <select
                  value={focusSubjectId}
                  onChange={(e) => setFocusSubjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-zinc-400 mt-0.5 block">
                  重点的に取り組む科目としてホーム画面に表示されます
                </span>
              </div>
            </>
          )}

          {isStaff && (
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                担当学年・分掌・教科
              </label>
              <input
                type="text"
                value={classRoom}
                onChange={(e) => setClassRoom(e.target.value)}
                placeholder={isSystem ? '例: システム保守・運用管理' : '例: 2学年団・数学科'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-hidden"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl font-bold text-sm shadow-xs transition-opacity hover:opacity-95 cursor-pointer flex items-center justify-center space-x-2 mt-4"
          style={{ backgroundColor: accentColor, color: accentForeground }}
        >
          <Save className="w-4 h-4" />
          <span>アカウント情報を保存</span>
        </button>
      </form>

      {/* アプリバージョン・更新チェック（設定画面の目立たない場所） */}
      <div className="pt-2 pb-6 flex items-center justify-between text-[11px] text-zinc-400 border-t border-zinc-200/60 dark:border-zinc-800">
        <div className="flex items-center space-x-2 tabular-nums">
          <span>TULIPS v2.4 (PWA自動更新対応)</span>
        </div>
        <button
          type="button"
          onClick={async () => {
            const { checkOrTriggerPWAUpdate } = await import('../../utils/pwaUpdate.ts');
            await checkOrTriggerPWAUpdate();
          }}
          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="アプリの最新バージョンを確認して更新を適用します"
        >
          <RefreshCw className="w-3 h-3" />
          <span>アプリ更新を確認</span>
        </button>
      </div>
    </div>
  );
};
