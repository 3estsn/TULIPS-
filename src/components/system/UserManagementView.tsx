/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Filter,
  UserCheck,
  Edit2,
  Trash2,
  Save,
  X,
  Plus,
  CheckCircle,
  AlertCircle,
  GraduationCap,
  Shield,
  User as UserIcon,
  RefreshCw,
} from 'lucide-react';
import {
  User,
  UserRole,
  applyCurriculumForGradeAndTrack,
  formatElectiveSubjectsLabel,
  formatStudentTrackLabel,
  isFixedSystemAdminEmail,
} from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import { useApp } from '../../context/AppContext.tsx';
import { useSupabaseRealtime } from '../../hooks/useSupabaseRealtime.ts';
import { StudentCurriculumFields } from '../common/StudentCurriculumFields.tsx';

export const UserManagementView: React.FC = () => {
  const { accentColor, accentForeground, currentUser, refreshData } = useApp();
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // 新規追加用ステート
  const [newUserData, setNewUserData] = useState<Partial<User>>({
    name: '',
    email: '',
    role: 'student',
    grade: 2,
    classRoom: '1組',
    studentNumber: 1,
    track: 'undecided',
    electiveSubjects: [],
  });

  const loadUsers = useCallback(async () => {
    try {
      setIsLoading(true);
      const list = await services.authRepository.getAllUsers();
      setUsers(list);
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Supabase Realtimeで users テーブルの変更を自動購読
  useSupabaseRealtime('users', useCallback(() => {
    loadUsers();
  }, [loadUsers]));

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3500);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSaving(true);
    try {
      const updated = await services.authRepository.updateAnyUser(editingUser.id, {
        name: editingUser.name.trim(),
        role: editingUser.role,
        email: editingUser.email.trim(),
        grade:
          editingUser.role === 'student' || editingUser.role === 'teacher'
            ? editingUser.grade
              ? Number(editingUser.grade)
              : undefined
            : undefined,
        classRoom: editingUser.classRoom?.trim(),
        studentNumber: editingUser.role === 'student' ? Number(editingUser.studentNumber) : undefined,
        track: editingUser.role === 'student' ? editingUser.track || 'undecided' : undefined,
        electiveSubjects:
          editingUser.role === 'student' ? editingUser.electiveSubjects || [] : undefined,
      });

      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setEditingUser(null);
      showNotification('success', `${updated.name} さんのアカウント情報を更新しました。`);
      await refreshData();
    } catch (err: any) {
      showNotification('error', err?.message || 'アカウント情報の更新に失敗しました。');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteUser = async (userId: string, userName: string) => {
    if (userId === currentUser?.id) {
      showNotification('error', '現在ログイン中の管理者アカウントは削除できません。');
      setConfirmDeleteUserId(null);
      return;
    }
    try {
      await services.authRepository.deleteUser(userId);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteUserId(null);
      showNotification('success', `${userName} のアカウントを削除しました。`);
      await refreshData();
    } catch (err: any) {
      showNotification('error', err?.message || 'アカウント削除に失敗しました。');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserData.name?.trim()) return;
    setIsSaving(true);
    try {
      const newId = `user-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const created = await services.authRepository.updateAnyUser(newId, {
        id: newId,
        name: newUserData.name.trim(),
        email: newUserData.email?.trim() || '',
        role: newUserData.role || 'student',
        grade:
          newUserData.role === 'student' || newUserData.role === 'teacher'
            ? newUserData.grade
              ? Number(newUserData.grade)
              : undefined
            : undefined,
        classRoom: newUserData.classRoom?.trim() || (newUserData.role === 'teacher' ? '担当教諭' : '1組'),
        studentNumber: newUserData.role === 'student' ? Number(newUserData.studentNumber) : undefined,
        track: newUserData.role === 'student' ? newUserData.track || 'undecided' : undefined,
        electiveSubjects:
          newUserData.role === 'student' ? newUserData.electiveSubjects || [] : undefined,
        weeklyGoalMinutes: 900,
        focusSubjectId: 'math',
      });
      setUsers((prev) => [created, ...prev]);
      setIsAddModalOpen(false);
      setNewUserData({
        name: '',
        email: '',
        role: 'student',
        grade: 2,
        classRoom: '1組',
        studentNumber: 1,
        track: 'undecided',
        electiveSubjects: [],
      });
      showNotification('success', `${created.name} のアカウントを作成しました。`);
      await refreshData();
    } catch (err: any) {
      showNotification('error', err?.message || 'アカウント作成に失敗しました。');
    } finally {
      setIsSaving(false);
    }
  };

  // フィルタリング
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = u.name?.toLowerCase().includes(q);
      const matchEmail = u.email?.toLowerCase().includes(q);
      const matchClass = u.classRoom?.toLowerCase().includes(q);
      return matchName || matchEmail || matchClass;
    }
    return true;
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6 text-xs sm:text-sm">
      {/* ページタイトルヘッダー（Proposal B 統一モノクローム） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-10 h-10 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-200 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              システム管理
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
              アカウント管理・他アカウント編集
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 rounded-md font-bold text-xs flex items-center space-x-1.5 cursor-pointer self-start sm:self-auto transition-opacity hover:opacity-95"
          style={{ backgroundColor: accentColor, color: accentForeground }}
        >
          <Plus className="w-4 h-4" />
          <span>新規アカウント作成</span>
        </button>
      </div>

      {notification && (
        <div
          className={`p-3.5 rounded-lg text-xs font-semibold flex items-center space-x-2.5 animate-in fade-in ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-900 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* 検索・絞り込みバー */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="氏名、メールアドレス、クラスで検索..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden focus:border-zinc-400"
          />
        </div>

        <div className="flex items-center space-x-2">
          <Filter className="w-4 h-4 text-zinc-400 shrink-0" />
          <div className="flex rounded-md bg-zinc-100 dark:bg-zinc-800 p-1 space-x-1">
            {(
              [
                { id: 'all', label: '全員' },
                { id: 'student', label: '生徒' },
                { id: 'teacher', label: '先生' },
                { id: 'system', label: 'システム' },
              ] as const
            ).map((rf) => (
              <button
                key={rf.id}
                type="button"
                onClick={() => setRoleFilter(rf.id)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  roleFilter === rf.id
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {rf.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadUsers}
            title="最新データ再取得"
            className="p-2 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-zinc-500 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ユーザー一覧テーブル */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/40 text-zinc-500 dark:text-zinc-400 font-bold">
                <th className="py-3 px-4">氏名</th>
                <th className="py-3 px-4">ロール</th>
                <th className="py-3 px-4">学年・クラス・番号</th>
                <th className="py-3 px-4">メールアドレス</th>
                <th className="py-3 px-4">状態</th>
                <th className="py-3 px-4 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-400">
                    該当するアカウントが見つかりません
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isFixedAdmin = isFixedSystemAdminEmail(u.authEmail) || isFixedSystemAdminEmail(u.email);
                  return (
                    <tr key={u.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-zinc-900 dark:text-zinc-100">
                        <div className="flex items-center space-x-2.5">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.name}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-[11px] font-bold text-zinc-600 dark:text-zinc-300 shrink-0">
                              {u.name ? u.name.charAt(0) : 'U'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center flex-wrap gap-x-2">
                              <span>{u.name}</span>
                              {u.id === currentUser?.id && (
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                                  · ログイン中
                                </span>
                              )}
                              {isFixedAdmin && (
                                <span className="text-[11px] text-indigo-700 dark:text-indigo-400 font-semibold">
                                  · 固定システムアカウント
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {u.role === 'student' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <UserIcon className="w-3.5 h-3.5" />
                            <span>生徒</span>
                          </span>
                        )}
                        {u.role === 'teacher' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                            <GraduationCap className="w-3.5 h-3.5" />
                            <span>先生</span>
                          </span>
                        )}
                        {u.role === 'system' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                            <Shield className="w-3.5 h-3.5" />
                            <span>システム</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
                        {u.role === 'student' ? (
                          <div>
                            <div>
                              {u.grade ? `${u.grade}年` : ''} {u.classRoom || '1組'} {u.studentNumber ? `${u.studentNumber}番` : ''}
                            </div>
                            <div className="text-[11px] font-sans text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {Number(u.grade) === 1
                                ? '1年共通履修'
                                : formatStudentTrackLabel(u.track)}
                              {Number(u.grade) !== 1 &&
                              Array.isArray(u.electiveSubjects) &&
                              u.electiveSubjects.length > 0
                                ? ` · ${formatElectiveSubjectsLabel(u.electiveSubjects)}`
                                : ''}
                            </div>
                          </div>
                        ) : u.role === 'teacher' ? (
                          <span className="font-sans">
                            {u.grade ? `${u.grade}学年担任 · ` : ''}
                            {u.classRoom || '担当教諭'}
                          </span>
                        ) : (
                          <span className="font-sans">{u.classRoom || 'システム管理'}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-zinc-600 dark:text-zinc-400 max-w-xs">
                        <div className="truncate">{u.email || '未設定'}</div>
                        {u.authEmail && u.authEmail !== u.email && (
                          <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                            Google: {u.authEmail}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          有効
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingUser({ ...u })}
                            className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            title="アカウントを編集"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {u.id !== currentUser?.id && !isFixedAdmin && (
                            confirmDeleteUserId === u.id ? (
                              <div className="inline-flex items-center space-x-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u.id, u.name)}
                                  className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  削除確定
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                className="p-1.5 rounded-md border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 cursor-pointer"
                                title="アカウントを削除"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* アカウント編集モーダル */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
                  <Edit2 className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  アカウント情報の編集
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    氏名
                  </label>
                  <input
                    type="text"
                    required
                    value={editingUser.name}
                    onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    アカウントのロール（権限）
                  </label>
                  {isFixedSystemAdminEmail(editingUser.authEmail) || isFixedSystemAdminEmail(editingUser.email) ? (
                    <div className="p-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      システム管理者固定アカウントのため、ロールは「システム」に固定されています。
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {(['student', 'teacher', 'system'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setEditingUser({ ...editingUser, role: r })}
                          className={`py-2 px-3 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            editingUser.role === r
                              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                              : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {r === 'student' ? '生徒' : r === 'teacher' ? '先生' : 'システム'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    メールアドレス
                  </label>
                  <input
                    type="email"
                    value={editingUser.email || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                    placeholder="name@tulips-high.ed.jp"
                    className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-mono focus:outline-hidden"
                  />
                </div>

                {editingUser.role === 'student' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                          学年
                        </label>
                        <select
                          value={editingUser.grade || 2}
                          onChange={(e) => {
                            const nextGrade = Number(e.target.value);
                            const synced = applyCurriculumForGradeAndTrack(
                              nextGrade,
                              editingUser.track || 'undecided',
                              editingUser.electiveSubjects || [],
                              editingUser.grade
                            );
                            setEditingUser({
                              ...editingUser,
                              grade: nextGrade,
                              track: synced.track,
                              electiveSubjects: synced.electiveSubjects,
                            });
                          }}
                          className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                        >
                          <option value={1}>1年生</option>
                          <option value={2}>2年生</option>
                          <option value={3}>3年生</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                          クラス
                        </label>
                        <input
                          type="text"
                          value={editingUser.classRoom || ''}
                          onChange={(e) => setEditingUser({ ...editingUser, classRoom: e.target.value })}
                          placeholder="例: 1組"
                          className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                          出席番号
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={editingUser.studentNumber || 1}
                          onChange={(e) => setEditingUser({ ...editingUser, studentNumber: Number(e.target.value) })}
                          className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-mono tabular-nums focus:outline-hidden"
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                      <StudentCurriculumFields
                        compact
                        grade={editingUser.grade || 2}
                        track={editingUser.track || 'undecided'}
                        electiveSubjects={editingUser.electiveSubjects || []}
                        onChange={(next) =>
                          setEditingUser({
                            ...editingUser,
                            track: next.track,
                            electiveSubjects: next.electiveSubjects,
                          })
                        }
                      />
                    </div>
                  </div>
                ) : editingUser.role === 'teacher' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        担当学年（標準教材の初期設定に連動）
                      </label>
                      <select
                        value={editingUser.grade || ''}
                        onChange={(e) =>
                          setEditingUser({
                            ...editingUser,
                            grade: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                      >
                        <option value="">指定なし（全学年共通）</option>
                        <option value={1}>1学年</option>
                        <option value={2}>2学年</option>
                        <option value={3}>3学年</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        担当・分掌
                      </label>
                      <input
                        type="text"
                        value={editingUser.classRoom || ''}
                        onChange={(e) => setEditingUser({ ...editingUser, classRoom: e.target.value })}
                        placeholder="例: 数学科・1学年担任"
                        className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      担当・分掌
                    </label>
                    <input
                      type="text"
                      value={editingUser.classRoom || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, classRoom: e.target.value })}
                      placeholder="例: システム保守・運用管理"
                      className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                    />
                  </div>
                )}
              </div>

              <div className="px-6 py-3.5 flex items-center justify-end space-x-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-md font-bold text-xs flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                  style={{ backgroundColor: accentColor, color: accentForeground }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? '保存中...' : '変更を保存'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 新規アカウント作成モーダル */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  新規アカウント登録
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    氏名
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="例: 佐藤 健太"
                    value={newUserData.name || ''}
                    onChange={(e) => setNewUserData({ ...newUserData, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    アカウントのロール
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['student', 'teacher', 'system'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setNewUserData({ ...newUserData, role: r })}
                        className={`py-2 px-3 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          newUserData.role === r
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {r === 'student' ? '生徒' : r === 'teacher' ? '先生' : 'システム'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    メールアドレス
                  </label>
                  <input
                    type="email"
                    placeholder="例: sato@tulips-high.ed.jp"
                    value={newUserData.email || ''}
                    onChange={(e) => setNewUserData({ ...newUserData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-mono focus:outline-hidden"
                  />
                </div>

                {newUserData.role === 'student' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                          学年
                        </label>
                        <select
                          value={newUserData.grade || 2}
                          onChange={(e) => {
                            const nextGrade = Number(e.target.value);
                            const synced = applyCurriculumForGradeAndTrack(
                              nextGrade,
                              newUserData.track || 'undecided',
                              newUserData.electiveSubjects || [],
                              newUserData.grade
                            );
                            setNewUserData({
                              ...newUserData,
                              grade: nextGrade,
                              track: synced.track,
                              electiveSubjects: synced.electiveSubjects,
                            });
                          }}
                          className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                        >
                          <option value={1}>1年生</option>
                          <option value={2}>2年生</option>
                          <option value={3}>3年生</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                          クラス
                        </label>
                        <input
                          type="text"
                          value={newUserData.classRoom || '1組'}
                          onChange={(e) => setNewUserData({ ...newUserData, classRoom: e.target.value })}
                          placeholder="例: 1組"
                          className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                          出席番号
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={newUserData.studentNumber || 1}
                          onChange={(e) => setNewUserData({ ...newUserData, studentNumber: Number(e.target.value) })}
                          className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-mono tabular-nums focus:outline-hidden"
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                      <StudentCurriculumFields
                        compact
                        grade={newUserData.grade || 2}
                        track={newUserData.track || 'undecided'}
                        electiveSubjects={newUserData.electiveSubjects || []}
                        onChange={(next) =>
                          setNewUserData({
                            ...newUserData,
                            track: next.track,
                            electiveSubjects: next.electiveSubjects,
                          })
                        }
                      />
                    </div>
                  </div>
                ) : newUserData.role === 'teacher' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        担当学年（標準教材の初期設定に連動）
                      </label>
                      <select
                        value={newUserData.grade || ''}
                        onChange={(e) =>
                          setNewUserData({
                            ...newUserData,
                            grade: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                      >
                        <option value="">指定なし（全学年共通）</option>
                        <option value={1}>1学年</option>
                        <option value={2}>2学年</option>
                        <option value={3}>3学年</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        担当・分掌
                      </label>
                      <input
                        type="text"
                        value={newUserData.classRoom || ''}
                        onChange={(e) => setNewUserData({ ...newUserData, classRoom: e.target.value })}
                        placeholder="例: 数学科・1学年担任"
                        className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      担当・分掌
                    </label>
                    <input
                      type="text"
                      value={newUserData.classRoom || ''}
                      onChange={(e) => setNewUserData({ ...newUserData, classRoom: e.target.value })}
                      placeholder="例: システム保守・運用管理"
                      className="w-full px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden"
                    />
                  </div>
                )}
              </div>

              <div className="px-6 py-3.5 flex items-center justify-end space-x-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-md font-bold text-xs flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                  style={{ backgroundColor: accentColor, color: accentForeground }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isSaving ? '登録中...' : 'アカウントを作成'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
