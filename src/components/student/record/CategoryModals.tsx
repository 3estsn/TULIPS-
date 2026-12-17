/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  ScanBarcode,
  Trash2,
  X,
} from 'lucide-react';
import {
  Material,
  MaterialCategory,
  Subject,
  USER_CATEGORY_COLOR_PALETTE,
  UserMaterialCategory,
  getMaterialCategory,
} from '../../../domain/models/index.ts';
import { BarcodeBookScanner, BookLookupResult } from '../../common/BarcodeBookScanner.tsx';
import { MaterialCoverPicker } from '../../common/MaterialCoverPicker.tsx';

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
  const [name, setName] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [isbn, setIsbn] = useState<string>('');
  const [hasResolvedBook, setHasResolvedBook] = useState<boolean>(false);

  // 教科カテゴリはバーコード取得後・手動入力いずれの場合も手動で選択する
  const [subjectId, setSubjectId] = useState<string>('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(defaultCategoryIds);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const manualNameInputRef = useRef<HTMLInputElement | null>(null);
  const subjectPickerRef = useRef<HTMLDivElement | null>(null);
  const prevIsOpenRef = useRef<boolean>(false);

  useEffect(() => {
    const wasOpen = prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (isOpen && !wasOpen) {
      setName('');
      setImageUrl(undefined);
      setIsbn('');
      setHasResolvedBook(false);
      setSubjectId('');
      setSelectedCategoryIds(defaultCategoryIds);
      setErrorMsg('');
    }
  }, [isOpen, defaultCategoryIds]);

  if (!isOpen) return null;

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleBookResolved = (book: BookLookupResult) => {
    setIsbn(book.isbn || '');
    setName(book.title || '');
    setImageUrl(book.imageUrl || undefined);
    setHasResolvedBook(true);
    setErrorMsg('');
  };

  const handleBookCleared = () => {
    setIsbn('');
    setName('');
    setImageUrl(undefined);
    setHasResolvedBook(false);
    setErrorMsg('');
  };

  const handleLookupNotFound = (attemptedIsbn?: string) => {
    if (attemptedIsbn && /^97[89]\d{10}$/.test(attemptedIsbn)) {
      setIsbn(attemptedIsbn);
    } else {
      setIsbn('');
    }
    setImageUrl(undefined);
    setHasResolvedBook(false);
    setTimeout(() => {
      manualNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      manualNameInputRef.current?.focus();
    }, 60);
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('教材名を入力してください。');
      manualNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      manualNameInputRef.current?.focus();
      return;
    }
    if (!subjectId) {
      setErrorMsg('登録する教科のカテゴリを手動で選択してください。');
      subjectPickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
        ...(imageUrl ? { imageUrl } : {}),
        ...(isbn ? { isbn } : {}),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '教材の登録に失敗しました。');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit = !isSubmitting;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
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
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* 1. バーコード比率（7cm × 3.5cm）自動起動カメラ ＋ 「読み込む」ボタン ＋ 4API補完照会 */}
          <BarcodeBookScanner
            isOpen={isOpen}
            accentColor={accentColor}
            accentForeground={accentForeground}
            onBookResolved={handleBookResolved}
            onBookCleared={handleBookCleared}
            onLookupNotFound={handleLookupNotFound}
          />

          {/* 2. 「読み込む」の下に手動で追加できる場所を配置（DBで見つからなかった場合や手入力時にも即入力可） */}
          <div className="pt-3.5 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                {hasResolvedBook ? '教材情報の確認・編集' : '手動で追加'}
              </span>
              {!hasResolvedBook && (
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  DBにない教材はこちらから登録
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="new-material-name"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                {hasResolvedBook ? '登録する教材名（編集可）' : '教材名'}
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
                    void handleSubmit();
                  }
                }}
                className="w-full h-[42px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
              />
            </div>

            <div ref={subjectPickerRef}>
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
          </div>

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
            onClick={onClose}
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

  const moveSelectedMaterial = (index: number, direction: -1 | 1) => {
    setSelectedMaterialIds((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const materialLookup = new Map(materials.map((m) => [m.id, m]));
  const subjectLookup = new Map(subjects.map((s) => [s.id, s]));
  const orderedSelectedMaterials = selectedMaterialIds
    .map((id) => materialLookup.get(id))
    .filter((m): m is Material => Boolean(m));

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
              「{category.name}」の教材・順番を編集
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
          {/* 現在の並び順（上にある教材ほど先に表示） */}
          {orderedSelectedMaterials.length > 0 && (
            <div className="space-y-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  表示順（{orderedSelectedMaterials.length}冊）
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  ↑↓で順番を変更
                </span>
              </div>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
                {orderedSelectedMaterials.map((mat, idx) => {
                  const sub = subjectLookup.get(mat.subjectId);
                  return (
                    <div
                      key={mat.id}
                      className="px-3 py-2 bg-zinc-50/60 dark:bg-zinc-800/40 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                          {idx + 1}.
                        </span>
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: sub?.color || '#64748b' }}
                        />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {mat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSelectedMaterial(idx, -1)}
                          aria-label={`${mat.name} を前へ移動`}
                          className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedSelectedMaterials.length - 1}
                          onClick={() => moveSelectedMaterial(idx, 1)}
                          aria-label={`${mat.name} を後ろへ移動`}
                          className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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

interface EditMaterialModalProps {
  isOpen: boolean;
  material: Material | null;
  subjects: Subject[];
  materials: Material[];
  userCategories: UserMaterialCategory[];
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onSaveMaterial: (
    materialId: string,
    input: {
      name: string;
      subjectId: string;
      materialCategory: MaterialCategory;
      imageUrl?: string;
      isbn?: string;
      categoryIds: string[];
    }
  ) => Promise<void>;
}

export const EditMaterialModal: React.FC<EditMaterialModalProps> = ({
  isOpen,
  material,
  subjects,
  materials,
  userCategories,
  accentColor,
  accentForeground,
  onClose,
  onSaveMaterial,
}) => {
  const [name, setName] = useState<string>('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [materialCategory, setMaterialCategory] = useState<MaterialCategory>('workbook');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [isbn, setIsbn] = useState<string>('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [showScanner, setShowScanner] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const subjectPickerRef = useRef<HTMLDivElement | null>(null);
  const prevOpenKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const openKey = isOpen && material ? material.id : null;
    if (openKey && openKey !== prevOpenKeyRef.current && material) {
      setName(material.name || '');
      setSubjectId(material.subjectId || '');
      setMaterialCategory(getMaterialCategory(material));
      setImageUrl(material.imageUrl || undefined);
      setIsbn(material.isbn || '');
      setSelectedCategoryIds(
        userCategories.filter((c) => c.materialIds.includes(material.id)).map((c) => c.id)
      );
      setShowScanner(false);
      setErrorMsg('');
    } else if (!openKey && prevOpenKeyRef.current !== null) {
      setShowScanner(false);
    }
    prevOpenKeyRef.current = openKey;
  }, [isOpen, material, userCategories]);

  useEffect(() => {
    if (!isOpen || !material) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, material, isSubmitting, onClose]);

  if (!isOpen || !material) return null;

  const activeSubject = subjects.find((s) => s.id === subjectId);

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleBookResolved = (book: BookLookupResult) => {
    if (book.title) setName(book.title);
    if (book.isbn) setIsbn(book.isbn);
    if (book.imageUrl) setImageUrl(book.imageUrl);
    setShowScanner(false);
    setErrorMsg('');
  };

  const handleLookupNotFound = (attemptedIsbn?: string) => {
    if (attemptedIsbn && /^97[89]\d{10}$/.test(attemptedIsbn)) {
      setIsbn(attemptedIsbn);
    }
    setTimeout(() => {
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      nameInputRef.current?.focus();
    }, 60);
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('教材名を入力してください。');
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      nameInputRef.current?.focus();
      return;
    }
    if (!subjectId || (subjects.length > 0 && !subjects.some((s) => s.id === subjectId))) {
      setErrorMsg('教科カテゴリを1つ選択してください。');
      subjectPickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (
      materials.some(
        (m) => m.id !== material.id && m.subjectId === subjectId && m.name.trim() === trimmed
      )
    ) {
      setErrorMsg('同じ教科内に同名の教材がすでに登録されています。');
      return;
    }
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await onSaveMaterial(material.id, {
        name: trimmed,
        subjectId,
        materialCategory,
        imageUrl,
        isbn: isbn.trim(),
        categoryIds: selectedCategoryIds,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '教材情報の更新に失敗しました。');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-material-title"
        className="w-full sm:max-w-lg bg-white dark:bg-zinc-900 rounded-t-lg sm:rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2
              id="edit-material-title"
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate"
            >
              教材情報を編集
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {material.name}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] rounded-md flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* 表紙画像 */}
          <div>
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              表紙画像
            </div>
            <MaterialCoverPicker
              key={material.id}
              imageUrl={imageUrl}
              onChangeImageUrl={setImageUrl}
              titleHint={name.trim() || material.name}
              subjectColor={activeSubject?.color}
              subjectName={activeSubject?.name}
              accentColor={accentColor}
              compact
            />
          </div>

          {/* バーコード・ISBNからの情報再取得（折りたたみ） */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowScanner((prev) => !prev)}
              aria-expanded={showScanner}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-800/40 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <ScanBarcode className="w-4 h-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
                <span className="truncate">バーコード・ISBNから情報を再取得</span>
              </span>
              {showScanner ? (
                <ChevronUp className="w-4 h-4 shrink-0 text-zinc-400" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0 text-zinc-400" />
              )}
            </button>

            {showScanner && (
              <div className="p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/60">
                <BarcodeBookScanner
                  isOpen={isOpen && showScanner}
                  accentColor={accentColor}
                  accentForeground={accentForeground}
                  onBookResolved={handleBookResolved}
                  onLookupNotFound={handleLookupNotFound}
                  compactLayout
                />
              </div>
            )}
          </div>

          {/* 教材名 */}
          <div>
            <label
              htmlFor="edit-material-name"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              教材名 <span className="text-rose-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="edit-material-name"
              type="text"
              maxLength={200}
              placeholder="例: Focus Gold 数学II+B、古文単語315"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              className="w-full h-[42px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
            />
          </div>

          {/* 教科カテゴリ */}
          <div ref={subjectPickerRef}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                教科カテゴリ
              </span>
              {(!subjectId || (subjects.length > 0 && !subjects.some((s) => s.id === subjectId))) && (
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

          {/* 教材種別 */}
          <div>
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              教材種別
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800/70">
              {(
                [
                  { value: 'workbook', label: '演習教材' },
                  { value: 'textbook', label: '教科書' },
                ] as const
              ).map((opt) => {
                const active = materialCategory === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMaterialCategory(opt.value)}
                    className={`min-h-[38px] rounded-xs text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ISBN（任意） */}
          <div>
            <label
              htmlFor="edit-material-isbn"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              ISBN（任意）
            </label>
            <input
              id="edit-material-isbn"
              type="text"
              inputMode="numeric"
              maxLength={30}
              placeholder="978..."
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              className="w-full h-[42px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
            />
          </div>

          {/* マイカテゴリ */}
          {userCategories.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                マイカテゴリ（任意・複数可）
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
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-md text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleSubmit()}
            className="min-h-[40px] px-5 rounded-md text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isSubmitting ? '保存中...' : '保存する'}
          </button>
        </div>
      </div>
    </div>
  );
};
