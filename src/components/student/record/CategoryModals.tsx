/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookOpen,
  Camera,
  Check,
  Edit3,
  ImageUp,
  Loader2,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Trash2,
  VideoOff,
  X,
} from 'lucide-react';
import { BrowserCodeReader, BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  Material,
  Subject,
  USER_CATEGORY_COLOR_PALETTE,
  UserMaterialCategory,
} from '../../../domain/models/index.ts';

interface MaterialCategoryMembershipModalProps {
  isOpen: boolean;
  material: Material | null;
  subject?: Subject;
  userCategories: UserMaterialCategory[];
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onSaveMembership: (materialId: string, categoryIds: string[]) => Promise<void>;
  onQuickCreateCategory: (name: string, color: string, materialId: string) => Promise<UserMaterialCategory>;
}

export const MaterialCategoryMembershipModal: React.FC<MaterialCategoryMembershipModalProps> = ({
  isOpen,
  material,
  subject,
  userCategories,
  accentColor,
  accentForeground,
  onClose,
  onSaveMembership,
  onQuickCreateCategory,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [newCategoryColor, setNewCategoryColor] = useState<string>(USER_CATEGORY_COLOR_PALETTE[0]);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isCreatingCat, setIsCreatingCat] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen && material) {
      setSelectedIds(
        userCategories.filter((c) => c.materialIds.includes(material.id)).map((c) => c.id)
      );
      setNewCategoryName('');
      setNewCategoryColor(USER_CATEGORY_COLOR_PALETTE[0]);
      setErrorMsg('');
    }
  }, [isOpen, material, userCategories]);

  if (!isOpen || !material) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleQuickAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setErrorMsg('カテゴリ名を入力してください。');
      return;
    }
    if (userCategories.some((c) => c.name.trim() === trimmed)) {
      setErrorMsg('同じ名前のカテゴリがすでにあります。');
      return;
    }
    setErrorMsg('');
    setIsCreatingCat(true);
    try {
      const created = await onQuickCreateCategory(trimmed, newCategoryColor, material.id);
      setSelectedIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNewCategoryName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'カテゴリの作成に失敗しました。');
    } finally {
      setIsCreatingCat(false);
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    setErrorMsg('');
    setIsSaving(true);
    try {
      await onSaveMembership(material.id, selectedIds);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'カテゴリの保存に失敗しました。');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="membership-modal-title"
        className="w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-lg sm:rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="membership-modal-title"
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate"
            >
              所属カテゴリを編集
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {material.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* 標準教科カテゴリ（自動所属） */}
          <div className="pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
              教科カテゴリ（自動所属）
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <Bookmark
                className="w-4 h-4 shrink-0 fill-current"
                style={{ color: subject?.color || '#64748b' }}
              />
              <span>{subject?.name || 'その他'}</span>
              <span className="text-zinc-400 font-normal">· 教科設定により自動表示</span>
            </div>
          </div>

          {/* アカウント独自カテゴリ（複数選択可） */}
          <div>
            <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
              マイカテゴリ（複数に同時所属できます）
            </div>
            {userCategories.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
                まだマイカテゴリがありません。下の入力欄から「周回中」などを追加できます。
              </p>
            ) : (
              <div className="space-y-1.5">
                {userCategories.map((cat) => {
                  const checked = selectedIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleId(cat.id)}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        checked
                          ? 'border-zinc-400 dark:border-zinc-500 bg-zinc-50 dark:bg-zinc-800/80'
                          : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Bookmark
                          className="w-4 h-4 shrink-0 fill-current"
                          style={{ color: cat.color }}
                        />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {cat.name}
                        </span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'border-transparent'
                            : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900'
                        }`}
                        style={{
                          backgroundColor: checked ? accentColor : undefined,
                          color: checked ? accentForeground : undefined,
                        }}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* クイック新規カテゴリ作成 */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
            <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              新しいマイカテゴリを作成して追加
            </label>
            <div className="flex gap-2 min-w-0">
              <input
                type="text"
                maxLength={40}
                placeholder="例: 周回中、テスト直前"
                value={newCategoryName}
                onChange={(e) => {
                  setNewCategoryName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleQuickAddCategory();
                  }
                }}
                className="flex-1 min-w-0 h-[42px] px-3 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
              />
              <button
                type="button"
                disabled={isCreatingCat || !newCategoryName.trim()}
                onClick={handleQuickAddCategory}
                className="h-[42px] px-3.5 rounded-md text-xs font-bold border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isCreatingCat ? '作成中...' : '追加'}
              </button>
            </div>
            <div className="flex items-center gap-1.5 pt-0.5">
              {USER_CATEGORY_COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewCategoryColor(hex)}
                  aria-label={`色 ${hex}`}
                  className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-transform ${
                    newCategoryColor === hex ? 'ring-2 ring-zinc-900 dark:ring-zinc-100 scale-105' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {newCategoryColor === hex && <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </p>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50 dark:bg-zinc-900/80">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="min-h-[40px] px-5 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isSaving ? '保存中...' : '保存する'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ManageCategoriesModalProps {
  isOpen: boolean;
  userCategories: UserMaterialCategory[];
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onCreateCategory: (input: { name: string; color: string }) => Promise<UserMaterialCategory>;
  onUpdateCategory: (
    categoryId: string,
    updates: Partial<Pick<UserMaterialCategory, 'name' | 'color'>>
  ) => Promise<UserMaterialCategory>;
  onDeleteCategory: (categoryId: string) => Promise<boolean>;
  onReorderCategory: (categoryId: string, direction: 'up' | 'down') => Promise<void>;
}

export const ManageCategoriesModal: React.FC<ManageCategoriesModalProps> = ({
  isOpen,
  userCategories,
  accentColor,
  accentForeground,
  onClose,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onReorderCategory,
}) => {
  const [newName, setNewName] = useState<string>('');
  const [newColor, setNewColor] = useState<string>(USER_CATEGORY_COLOR_PALETTE[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [editingColor, setEditingColor] = useState<string>(USER_CATEGORY_COLOR_PALETTE[0]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setNewName('');
      setNewColor(USER_CATEGORY_COLOR_PALETTE[0]);
      setEditingId(null);
      setConfirmDeleteId(null);
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMsg('カテゴリ名を入力してください。');
      return;
    }
    if (userCategories.some((c) => c.name.trim() === trimmed)) {
      setErrorMsg('同じ名前のカテゴリがすでに存在します。');
      return;
    }
    setErrorMsg('');
    setIsBusy(true);
    try {
      await onCreateCategory({ name: trimmed, color: newColor });
      setNewName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '作成に失敗しました。');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveEdit = async (categoryId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setErrorMsg('カテゴリ名を入力してください。');
      return;
    }
    if (userCategories.some((c) => c.id !== categoryId && c.name.trim() === trimmed)) {
      setErrorMsg('同じ名前のカテゴリがすでに存在します。');
      return;
    }
    setErrorMsg('');
    setIsBusy(true);
    try {
      await onUpdateCategory(categoryId, { name: trimmed, color: editingColor });
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '更新に失敗しました。');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (categoryId: string) => {
    setErrorMsg('');
    setIsBusy(true);
    try {
      await onDeleteCategory(categoryId);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '削除に失敗しました。');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-categories-title"
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-lg sm:rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div>
            <h2
              id="manage-categories-title"
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
            >
              マイカテゴリ管理
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              アカウントごとに独立したカテゴリを作成・並び替えできます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* 新規作成エリア */}
          <div className="space-y-2 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              新しいカテゴリを作成
            </label>
            <div className="flex gap-2 min-w-0">
              <input
                type="text"
                maxLength={40}
                placeholder="例: 周回中、苦手克服、受験直前"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleCreate();
                  }
                }}
                className="flex-1 min-w-0 h-[42px] px-3 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
              />
              <button
                type="button"
                disabled={isBusy || !newName.trim()}
                onClick={handleCreate}
                className="h-[42px] px-4 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 flex items-center gap-1"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>作成</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {USER_CATEGORY_COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewColor(hex)}
                  aria-label={`カラー ${hex}`}
                  className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                    newColor === hex ? 'ring-2 ring-zinc-900 dark:ring-zinc-100 scale-105' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {newColor === hex && <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />}
                </button>
              ))}
            </div>
          </div>

          {/* 既存カテゴリリスト */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-mono tabular-nums">
              登録済みマイカテゴリ（{userCategories.length}件）
            </div>

            {userCategories.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                まだマイカテゴリがありません
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                {userCategories.map((cat, index) => {
                  const isEditing = editingId === cat.id;
                  const isConfirmingDelete = confirmDeleteId === cat.id;

                  return (
                    <div key={cat.id} className="p-3 bg-white dark:bg-zinc-900 space-y-2">
                      {isEditing ? (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={40}
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                  e.preventDefault();
                                  handleSaveEdit(cat.id);
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                }
                              }}
                              className="flex-1 min-w-0 h-[40px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 h-[40px] rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveEdit(cat.id)}
                              className="px-3.5 h-[40px] rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                              style={{ backgroundColor: accentColor, color: accentForeground }}
                            >
                              保存
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {USER_CATEGORY_COLOR_PALETTE.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => setEditingColor(hex)}
                                className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                                  editingColor === hex ? 'ring-2 ring-zinc-900 dark:ring-zinc-100' : ''
                                }`}
                                style={{ backgroundColor: hex }}
                              >
                                {editingColor === hex && (
                                  <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Bookmark
                              className="w-4 h-4 shrink-0 fill-current"
                              style={{ color: cat.color }}
                            />
                            <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                              {cat.name}
                            </span>
                            <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                              · {cat.materialIds.length}冊
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy || index === 0}
                              onClick={() => onReorderCategory(cat.id, 'up')}
                              aria-label="上へ移動"
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || index === userCategories.length - 1}
                              onClick={() => onReorderCategory(cat.id, 'down')}
                              aria-label="下へ移動"
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setEditingId(cat.id);
                                setEditingName(cat.name);
                                setEditingColor(cat.color);
                              }}
                              aria-label="カテゴリを編集"
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId((prev) => (prev === cat.id ? null : cat.id))
                              }
                              aria-label="カテゴリを削除"
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}

                      {isConfirmingDelete && (
                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-rose-800 dark:text-rose-200">
                            カテゴリを削除しますか？（教材本体は残ります）
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(cat.id)}
                              className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer whitespace-nowrap"
                            >
                              削除確定
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

interface NdlLookupResult {
  found: boolean;
  isbn: string;
  title: string;
  author?: string;
  publisher?: string;
  publishedDate?: string;
  imageUrl?: string | null;
  source?: 'ndl' | 'openbd' | 'none';
}

interface AddMaterialModalProps {
  isOpen: boolean;
  subjects: Subject[];
  materials: Material[];
  userCategories: UserMaterialCategory[];
  defaultSubjectId: string;
  defaultCategoryIds?: string[];
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onAddMaterial: (input: {
    name: string;
    subjectId: string;
    categoryIds: string[];
    imageUrl?: string;
    isbn?: string;
  }) => Promise<void>;
}

export const AddMaterialModal: React.FC<AddMaterialModalProps> = ({
  isOpen,
  subjects,
  materials,
  userCategories,
  defaultCategoryIds = [],
  accentColor,
  accentForeground,
  onClose,
  onAddMaterial,
}) => {
  const [entryMode, setEntryMode] = useState<'barcode' | 'manual'>('barcode');
  const [name, setName] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [isbn, setIsbn] = useState<string>('');
  const [isbnInput, setIsbnInput] = useState<string>('');
  const [lookupResult, setLookupResult] = useState<NdlLookupResult | null>(null);
  const [isLookingUp, setIsLookingUp] = useState<boolean>(false);
  const [scanHint, setScanHint] = useState<string>('');

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [liveCameraUnavailable, setLiveCameraUnavailable] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');

  // 教科カテゴリはバーコード取得後・手動入力いずれの場合も手動で選択する
  const [subjectId, setSubjectId] = useState<string>('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(defaultCategoryIds);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const manualNameInputRef = useRef<HTMLInputElement | null>(null);
  const scannedNameInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const scanSessionRef = useRef<number>(0);
  const lastScannedCodeRef = useRef<string>('');

  const stopCamera = useCallback(() => {
    scanSessionRef.current += 1;
    try {
      controlsRef.current?.stop();
    } catch {}
    controlsRef.current = null;
    try {
      const videoEl = videoRef.current;
      if (videoEl && videoEl.srcObject) {
        const stream = videoEl.srcObject as MediaStream;
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        videoEl.srcObject = null;
      }
      BrowserCodeReader.releaseAllStreams();
    } catch {}
    setIsCameraActive(false);
  }, []);

  const lookupBookByIsbn = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim();
      if (!cleaned) {
        setErrorMsg('ISBNまたはバーコード番号を入力してください。');
        return;
      }
      setErrorMsg('');
      setScanHint('');
      setIsLookingUp(true);
      try {
        const res = await fetch(`/api/ndl/lookup?isbn=${encodeURIComponent(cleaned)}`);
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data?.error || '書籍情報の取得に失敗しました。');
          return;
        }
        const resolved = data as NdlLookupResult;
        setLookupResult(resolved);
        setIsbn(resolved.isbn);
        setIsbnInput(resolved.isbn);
        setName(resolved.title || '');
        setImageUrl(resolved.imageUrl || undefined);
        stopCamera();
      } catch {
        setErrorMsg('国立国会図書館サーチへの接続に失敗しました。通信状況をご確認ください。');
      } finally {
        setIsLookingUp(false);
      }
    },
    [stopCamera]
  );

  const startCamera = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    stopCamera();
    const sessionId = ++scanSessionRef.current;
    lastScannedCodeRef.current = '';
    setCameraError('');
    setScanHint('');
    setErrorMsg('');

    const hasMediaDevices =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

    if (!hasMediaDevices) {
      setLiveCameraUnavailable(true);
      setCameraError(
        'ライブプレビュー非対応の環境です。「カメラを起動」からバーコードを撮影して読み取れます。'
      );
      return;
    }

    setLiveCameraUnavailable(false);
    setIsCameraActive(true);
    try {
      const hints = new Map<DecodeHintType, any>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 180,
        delayBetweenScanSuccess: 800,
      });

      const controls = await reader.decodeFromConstraints(
        {
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        videoEl,
        (result, _err, ctrl) => {
          if (scanSessionRef.current !== sessionId) {
            ctrl.stop();
            return;
          }
          if (!result) return;
          const code = result.getText().replace(/\D/g, '');
          if (!code) return;

          if (/^192\d{10}$/.test(code)) {
            setScanHint(
              '下段の価格・分類バーコード（192...）を検出しました。上段の「978」から始まるISBNバーコードをかざしてください。'
            );
            return;
          }

          if (/^97[89]\d{10}$/.test(code)) {
            if (lastScannedCodeRef.current === code) return;
            lastScannedCodeRef.current = code;
            try {
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(60);
              }
            } catch {}
            ctrl.stop();
            controlsRef.current = null;
            setIsCameraActive(false);
            setIsbnInput(code);
            void lookupBookByIsbn(code);
          } else {
            setScanHint(`ISBN以外のバーコード（${code}）です。978/979から始まるバーコードをかざしてください。`);
          }
        }
      );

      if (scanSessionRef.current !== sessionId) {
        controls.stop();
        return;
      }
      controlsRef.current = controls;
    } catch (err: any) {
      if (scanSessionRef.current !== sessionId) return;
      setIsCameraActive(false);
      setLiveCameraUnavailable(true);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          'ライブカメラの許可が得られませんでした。「カメラを起動」から撮影して読み取るか、下のISBN検索をご利用ください。'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError(
          'ライブカメラが見つかりませんでした。「カメラを起動」から撮影、または下のISBN検索をご利用ください。'
        );
      } else {
        setCameraError(
          'ライブプレビューを開始できませんでした。「カメラを起動」から撮影して読み取れます。'
        );
      }
    }
  }, [lookupBookByIsbn, stopCamera]);

  const handleLaunchCamera = () => {
    const hasMediaDevices =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

    // iOS/iPadOSやiframe等でライブカメラが使えない環境では同期的にOSカメラ撮影を起動する
    if (!hasMediaDevices || liveCameraUnavailable) {
      cameraCaptureInputRef.current?.click();
      return;
    }
    void startCamera();
  };

  const decodeBarcodeWithFallbacks = async (objectUrl: string): Promise<string> => {
    const hints = new Map<DecodeHintType, any>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    const reader = new BrowserMultiFormatReader(hints);

    try {
      const direct = await reader.decodeFromImageUrl(objectUrl);
      return direct.getText().replace(/\D/g, '');
    } catch {
      // 高解像度スマホ写真向け: リサイズ・回転してリトライ
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = objectUrl;
    });

    const maxSide = 1400;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    for (const deg of [0, 90, 270, 180]) {
      const rotated = deg === 90 || deg === 270;
      canvas.width = rotated ? targetH : targetW;
      canvas.height = rotated ? targetW : targetH;
      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();
      try {
        const res = reader.decodeFromCanvas(canvas);
        const digits = res.getText().replace(/\D/g, '');
        if (digits) return digits;
      } catch {}
    }

    throw new Error('Barcode not found');
  };

  const handleImageFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setScanHint('');
    setIsLookingUp(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const code = await decodeBarcodeWithFallbacks(objectUrl);
      if (/^192\d{10}$/.test(code)) {
        setIsLookingUp(false);
        setScanHint(
          '画像から価格バーコード（192...）が検出されました。「978」から始まる上段バーコードが写るように撮影してください。'
        );
        return;
      }
      setIsbnInput(code);
      await lookupBookByIsbn(code);
    } catch {
      setIsLookingUp(false);
      setErrorMsg('画像からバーコードを読み取れませんでした。バーコードにピントを合わせて再度お試しください。');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setEntryMode('barcode');
      setName('');
      setImageUrl(undefined);
      setIsbn('');
      setIsbnInput('');
      setLookupResult(null);
      setIsLookingUp(false);
      setScanHint('');
      setLiveCameraUnavailable(false);
      setCameraError('');
      setSubjectId('');
      setSelectedCategoryIds(defaultCategoryIds);
      setErrorMsg('');
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, defaultCategoryIds, stopCamera]);

  // 「バーコードを読み取る」モードかつ未取得時は自動でライブカメラを試行
  useEffect(() => {
    if (!isOpen) return;
    if (entryMode === 'barcode' && !lookupResult) {
      const timer = setTimeout(() => {
        void startCamera();
      }, 80);
      return () => {
        clearTimeout(timer);
        stopCamera();
      };
    } else {
      stopCamera();
      if (entryMode === 'manual') {
        setTimeout(() => manualNameInputRef.current?.focus(), 40);
      }
    }
  }, [isOpen, entryMode, lookupResult, startCamera, stopCamera]);

  if (!isOpen) return null;

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleSwitchMode = (nextMode: 'barcode' | 'manual') => {
    if (nextMode === entryMode) return;
    setErrorMsg('');
    setScanHint('');
    if (nextMode === 'manual') {
      stopCamera();
      setLookupResult(null);
      setImageUrl(undefined);
      setIsbn('');
    }
    setEntryMode(nextMode);
  };

  const handleResetBarcodeScan = () => {
    setLookupResult(null);
    setName('');
    setImageUrl(undefined);
    setIsbn('');
    setIsbnInput('');
    setErrorMsg('');
    setScanHint('');
  };

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg(
        entryMode === 'barcode' && !lookupResult
          ? '先にバーコードを読み取るか、ISBN検索で書籍情報を取得してください。'
          : '教材名を入力してください。'
      );
      if (entryMode === 'manual') manualNameInputRef.current?.focus();
      if (entryMode === 'barcode' && lookupResult) scannedNameInputRef.current?.focus();
      return;
    }
    if (!subjectId) {
      setErrorMsg('登録する教科のカテゴリを手動で選択してください。');
      return;
    }
    if (materials.some((m) => m.subjectId === subjectId && m.name.trim() === trimmed)) {
      setErrorMsg('同じ教科内に同名の教材がすでに登録されています。');
      return;
    }
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await onAddMaterial({
        name: trimmed,
        subjectId,
        categoryIds: selectedCategoryIds,
        ...(entryMode === 'barcode' && imageUrl ? { imageUrl } : {}),
        ...(entryMode === 'barcode' && isbn ? { isbn } : {}),
      });
      stopCamera();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '教材の登録に失敗しました。');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit = Boolean(name.trim() && subjectId && !isSubmitting && !isLookingUp);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-material-title"
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-lg sm:rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* モーダルヘッダー */}
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <h2
            id="add-material-title"
            className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
          >
            新しい教材を追加
          </h2>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* 追加方法 2分割タブ（バーコードを読み取る / 手動で追加） */}
          <div className="grid grid-cols-2 p-1 rounded-md bg-zinc-100 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => handleSwitchMode('barcode')}
              className={`min-h-[38px] px-2 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                entryMode === 'barcode'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <ScanBarcode className="w-3.5 h-3.5 shrink-0" />
              <span>バーコードを読み取る</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('manual')}
              className={`min-h-[38px] px-2 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                entryMode === 'manual'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>手動で追加</span>
            </button>
          </div>

          {entryMode === 'barcode' ? (
            <div className="space-y-4">
              {!lookupResult ? (
                <>
                  {/* カメラ撮影用・画像選択用の非表示inputを明確に分離 */}
                  <input
                    ref={cameraCaptureInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleImageFileScan}
                    className="hidden"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileScan}
                    className="hidden"
                  />

                  {/* カメラバーコードリーダー */}
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-950 overflow-hidden">
                    <div className="relative aspect-[16/10] w-full flex items-center justify-center">
                      <video
                        ref={videoRef}
                        muted
                        playsInline
                        autoPlay
                        className={`w-full h-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
                      />

                      {isCameraActive ? (
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4">
                          <div className="w-4/5 max-w-[260px] h-20 border border-white/80 rounded-md relative flex items-center justify-center">
                            <div
                              className="w-[92%] h-[2px]"
                              style={{ backgroundColor: accentColor }}
                            />
                          </div>
                          <span className="mt-2.5 px-2.5 py-1 rounded bg-black/70 text-[11px] font-medium text-white">
                            上段「978」から始まるISBNバーコードを枠内に合わせてください
                          </span>
                        </div>
                      ) : (
                        <div className="p-5 text-center space-y-3 max-w-xs">
                          <div className="w-10 h-10 mx-auto rounded-md border border-zinc-700 bg-zinc-900 flex items-center justify-center text-zinc-400">
                            {liveCameraUnavailable ? (
                              <Camera className="w-5 h-5" />
                            ) : (
                              <VideoOff className="w-5 h-5" />
                            )}
                          </div>
                          <p className="text-xs text-zinc-300 leading-relaxed">
                            {cameraError || 'カメラを起動してバーコードを読み取れます。'}
                          </p>
                          <button
                            type="button"
                            disabled={isLookingUp}
                            onClick={handleLaunchCamera}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            style={{ backgroundColor: accentColor, color: accentForeground }}
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>カメラを起動</span>
                          </button>
                        </div>
                      )}

                      {isLookingUp && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-white">
                          <Loader2 className="w-6 h-6 animate-spin" />
                          <span className="text-xs font-semibold">読み取り・国立国会図書館サーチ照会中...</span>
                        </div>
                      )}
                    </div>

                    {/* カメラ補助アクションバー（重複ボタンを排し、ライブ停止と画像選択を分離） */}
                    <div className="px-3 py-2 bg-zinc-900 border-t border-zinc-800 flex items-center justify-between gap-2">
                      {isCameraActive ? (
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="min-h-[34px] px-2.5 rounded text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <VideoOff className="w-3.5 h-3.5" />
                          <span>カメラを停止</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-400 truncate">
                          {liveCameraUnavailable
                            ? '写真撮影または画像選択に対応'
                            : 'カメラ停止中'}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isLookingUp}
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[34px] px-2.5 rounded text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <ImageUp className="w-3.5 h-3.5" />
                        <span>画像から読み取る</span>
                      </button>
                    </div>
                  </div>

                  {scanHint && (
                    <div className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{scanHint}</span>
                    </div>
                  )}

                  {/* ISBN番号での直接検索フォールバック */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ndl-isbn-input"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      または ISBN番号を直接入力して検索（国立国会図書館サーチ）
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="ndl-isbn-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="例: 9784410105784"
                        value={isbnInput}
                        onChange={(e) => {
                          setIsbnInput(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void lookupBookByIsbn(isbnInput);
                          }
                        }}
                        className="flex-1 min-w-0 h-[42px] px-3 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
                      />
                      <button
                        type="button"
                        disabled={isLookingUp || !isbnInput.trim()}
                        onClick={() => void lookupBookByIsbn(isbnInput)}
                        className="h-[42px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {isLookingUp ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5" />
                        )}
                        <span>検索</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                /* 取得済み書籍プレビュー（表紙画像・編集可能な書名・再スキャン） */
                <div className="space-y-3">
                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 flex gap-3.5 items-start">
                    <div className="w-16 h-22 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={name || lookupResult.title}
                          onError={() => setImageUrl(undefined)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1 text-zinc-400 p-1 text-center">
                          <BookOpen className="w-5 h-5" />
                          <span className="text-[9px] leading-tight">書影なし</span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                          ISBN {lookupResult.isbn}
                        </span>
                        <button
                          type="button"
                          onClick={handleResetBarcodeScan}
                          className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>再スキャン</span>
                        </button>
                      </div>
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
                        {lookupResult.title}
                      </div>
                      {(lookupResult.author || lookupResult.publisher) && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {[lookupResult.author, lookupResult.publisher].filter(Boolean).join(' / ')}
                        </div>
                      )}
                      <div className="text-[10px] text-zinc-400 dark:text-zinc-500">
                        国立国会図書館サーチから取得
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="scanned-material-name"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                    >
                      登録する教材名（編集可）
                    </label>
                    <input
                      ref={scannedNameInputRef}
                      id="scanned-material-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      className="w-full h-[42px] px-3 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* 手動で追加モード */
            <div>
              <label
                htmlFor="new-material-name"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                教材名
              </label>
              <input
                ref={manualNameInputRef}
                id="new-material-name"
                type="text"
                placeholder="例: Focus Gold 数学II+B、古文単語315"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                className="w-full h-[44px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
              />
            </div>
          )}

          {/* 教科カテゴリ（両モード共通で必ず手動選択） */}
          {(entryMode === 'manual' || Boolean(lookupResult)) && (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    教科カテゴリ（手動選択）
                  </span>
                  {!subjectId && (
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      必須 · 1つ選択してください
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {subjects.map((sub) => {
                    const active = subjectId === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSubjectId(sub.id);
                          if (errorMsg) setErrorMsg('');
                        }}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                          active
                            ? 'border-transparent'
                            : 'border-zinc-200 dark:border-zinc-700 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                        }`}
                        style={{
                          backgroundColor: active ? accentColor : undefined,
                          color: active ? accentForeground : undefined,
                        }}
                      >
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {userCategories.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                    マイカテゴリにも追加（任意・複数可）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {userCategories.map((cat) => {
                      const selected = selectedCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                            selected
                              ? 'border-zinc-800 dark:border-zinc-200 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                          }`}
                        >
                          <Bookmark
                            className="w-3.5 h-3.5 fill-current shrink-0"
                            style={{ color: selected ? undefined : cat.color }}
                          />
                          <span>{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </p>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50 dark:bg-zinc-900/80 shrink-0">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-h-[40px] px-4 rounded-md text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="min-h-[40px] px-5 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isSubmitting ? '登録中...' : '登録する'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface AssignMaterialsToCategoryModalProps {
  isOpen: boolean;
  category: UserMaterialCategory | null;
  materials: Material[];
  subjects: Subject[];
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onSaveCategoryMaterials: (categoryId: string, materialIds: string[]) => Promise<void>;
}

export const AssignMaterialsToCategoryModal: React.FC<AssignMaterialsToCategoryModalProps> = ({
  isOpen,
  category,
  materials,
  subjects,
  accentColor,
  accentForeground,
  onClose,
  onSaveCategoryMaterials,
}) => {
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && category) {
      setSelectedMaterialIds(category.materialIds);
    }
  }, [isOpen, category]);

  if (!isOpen || !category) return null;

  const toggleMaterial = (matId: string) => {
    setSelectedMaterialIds((prev) =>
      prev.includes(matId) ? prev.filter((id) => id !== matId) : [...prev, matId]
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveCategoryMaterials(category.id, selectedMaterialIds);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-materials-title"
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-lg sm:rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bookmark
              className="w-4 h-4 shrink-0 fill-current"
              style={{ color: category.color }}
            />
            <h2
              id="assign-materials-title"
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate"
            >
              「{category.name}」に含める教材を選択
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {subjects.map((sub) => {
            const subMaterials = materials.filter((m) => m.subjectId === sub.id);
            if (subMaterials.length === 0) return null;
            return (
              <div key={sub.id} className="space-y-1.5">
                <div className="text-xs font-bold text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: sub.color }}
                  />
                  <span>{sub.name}</span>
                </div>
                <div className="space-y-1">
                  {subMaterials.map((mat) => {
                    const checked = selectedMaterialIds.includes(mat.id);
                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => toggleMaterial(mat.id)}
                        className={`w-full min-h-[42px] px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          checked
                            ? 'border-zinc-400 dark:border-zinc-500 bg-zinc-50 dark:bg-zinc-800/80'
                            : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        }`}
                      >
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {mat.name}
                        </span>
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'border-transparent'
                              : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900'
                          }`}
                          style={{
                            backgroundColor: checked ? accentColor : undefined,
                            color: checked ? accentForeground : undefined,
                          }}
                        >
                          {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50 dark:bg-zinc-900/80">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="min-h-[40px] px-5 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isSaving ? '保存中...' : '保存する'}
          </button>
        </div>
      </div>
    </div>
  );
};
