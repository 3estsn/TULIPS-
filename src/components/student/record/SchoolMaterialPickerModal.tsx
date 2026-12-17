/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BookOpen,
  Info,
  Library,
  Loader2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  MAX_PRESET_MATERIAL_IDS,
  Material,
  MaterialPreset,
  StudentSchoolMaterialStatus,
  Subject,
  User,
  UserMaterialVisibility,
  getMaterialCategory,
  getPresetMaterialIdSetForStudent,
  getStudentSchoolMaterialStatus,
  isTeacherManagedMaterial,
} from '../../../domain/models/index.ts';
import { MaterialCover } from './MaterialCover.tsx';

interface SchoolMaterialPickerModalProps {
  isOpen: boolean;
  user: User | null;
  materials: Material[];
  subjects: Subject[];
  presets: MaterialPreset[];
  visibility: UserMaterialVisibility;
  accentColor: string;
  accentForeground: string;
  onClose: () => void;
  onSave: (input: {
    addedSchoolMaterialIds: string[];
    hiddenSchoolMaterialIds: string[];
  }) => Promise<void>;
}

type StatusFilter = 'all' | 'visible' | 'preset' | 'added' | 'hidden';

const STATUS_LABELS: Record<StudentSchoolMaterialStatus, string> = {
  preset: 'プリセット',
  added: '追加済',
  hidden_preset: '非表示（プリセット）',
  outside: '対象外',
};

function sameIdSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  if (setA.size !== b.length) return false;
  return b.every((id) => setA.has(id));
}

export const SchoolMaterialPickerModal: React.FC<SchoolMaterialPickerModalProps> = ({
  isOpen,
  user,
  materials,
  subjects,
  presets,
  visibility,
  accentColor,
  accentForeground,
  onClose,
  onSave,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [draftAdded, setDraftAdded] = useState<string[]>([]);
  const [draftHidden, setDraftHidden] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const schoolMaterials = useMemo(
    () => materials.filter((m) => isTeacherManagedMaterial(m)),
    [materials]
  );

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const presetIdSet = useMemo(
    () => getPresetMaterialIdSetForStudent(user, presets),
    [user, presets]
  );

  // モーダルを開いたときに現在の保存済み差分を下書きへ反映
  useEffect(() => {
    if (!isOpen) return;
    setDraftAdded(visibility.addedSchoolMaterialIds);
    setDraftHidden(visibility.hiddenSchoolMaterialIds);
    setSearchQuery('');
    setSubjectFilter('all');
    setStatusFilter('all');
    setErrorMsg('');
  }, [isOpen, visibility.addedSchoolMaterialIds, visibility.hiddenSchoolMaterialIds]);

  // Escapeキー & 背景スクロール抑止
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, isSaving, onClose]);

  const draftVisibility = useMemo(
    () => ({
      addedSchoolMaterialIds: draftAdded,
      hiddenSchoolMaterialIds: draftHidden,
    }),
    [draftAdded, draftHidden]
  );

  const entries = useMemo(
    () =>
      schoolMaterials.map((mat) => {
        const status = getStudentSchoolMaterialStatus(mat.id, presetIdSet, draftVisibility);
        const isVisible = status === 'preset' || status === 'added';
        return { mat, status, isVisible };
      }),
    [schoolMaterials, presetIdSet, draftVisibility]
  );

  const counts = useMemo(() => {
    let visible = 0;
    let preset = 0;
    let added = 0;
    let hidden = 0;
    for (const e of entries) {
      if (e.isVisible) visible += 1;
      if (e.status === 'preset') preset += 1;
      if (e.status === 'added') added += 1;
      if (e.status === 'hidden_preset') hidden += 1;
    }
    return { all: entries.length, visible, preset, added, hidden };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter(({ mat, status, isVisible }) => {
      if (subjectFilter !== 'all' && mat.subjectId !== subjectFilter) return false;
      if (statusFilter === 'visible' && !isVisible) return false;
      if (statusFilter === 'preset' && status !== 'preset') return false;
      if (statusFilter === 'added' && status !== 'added') return false;
      if (statusFilter === 'hidden' && status !== 'hidden_preset') return false;
      if (q) {
        const subName = subjectMap.get(mat.subjectId)?.name || '';
        const isbn = mat.isbn || '';
        if (!`${mat.name} ${subName} ${isbn}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [entries, subjectFilter, statusFilter, searchQuery, subjectMap]);

  const isDirty = useMemo(
    () =>
      !sameIdSet(draftAdded, visibility.addedSchoolMaterialIds) ||
      !sameIdSet(draftHidden, visibility.hiddenSchoolMaterialIds),
    [draftAdded, draftHidden, visibility.addedSchoolMaterialIds, visibility.hiddenSchoolMaterialIds]
  );

  const hasCustomizations = draftAdded.length > 0 || draftHidden.length > 0;

  const handleToggleMaterial = (materialId: string) => {
    setErrorMsg('');
    const inPreset = presetIdSet.has(materialId);
    const currentStatus = getStudentSchoolMaterialStatus(materialId, presetIdSet, draftVisibility);
    const currentlyVisible = currentStatus === 'preset' || currentStatus === 'added';

    if (inPreset) {
      if (currentlyVisible) {
        if (draftHidden.length >= MAX_PRESET_MATERIAL_IDS) return;
        setDraftHidden((prev) => (prev.includes(materialId) ? prev : [...prev, materialId]));
        setDraftAdded((prev) => prev.filter((id) => id !== materialId));
      } else {
        setDraftHidden((prev) => prev.filter((id) => id !== materialId));
      }
    } else {
      if (currentlyVisible) {
        setDraftAdded((prev) => prev.filter((id) => id !== materialId));
      } else {
        if (draftAdded.length >= MAX_PRESET_MATERIAL_IDS) return;
        setDraftAdded((prev) => (prev.includes(materialId) ? prev : [...prev, materialId]));
        setDraftHidden((prev) => prev.filter((id) => id !== materialId));
      }
    }
  };

  const handleResetToPreset = () => {
    setErrorMsg('');
    setDraftAdded([]);
    setDraftHidden([]);
  };

  const handleSave = async () => {
    if (isSaving || !isDirty) return;
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onSave({
        addedSchoolMaterialIds: draftAdded,
        hiddenSchoolMaterialIds: draftHidden,
      });
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : '保存中にエラーが発生しました。接続状態を確認して再度お試しください。'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const statusTabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'すべて', count: counts.all },
    { id: 'visible', label: '表示中', count: counts.visible },
    { id: 'preset', label: 'プリセット', count: counts.preset },
    { id: 'added', label: '追加済', count: counts.added },
    { id: 'hidden', label: '非表示', count: counts.hidden },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 text-xs sm:text-sm"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="school-material-picker-title"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-lg sm:rounded-lg max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 固定ヘッダー */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 shrink-0 bg-white dark:bg-zinc-900">
          <div className="flex items-start gap-2.5 min-w-0">
            <Library className="w-4 h-4 text-zinc-700 dark:text-zinc-300 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3
                id="school-material-picker-title"
                className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate"
              >
                学校指定教材から選ぶ
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                自分の「記録する」「タスク作成」に表示する学校教材を切り替えられます。
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0 disabled:opacity-40"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 検索 & フィルタ */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900 space-y-2 shrink-0">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="教材名・教科で検索..."
                className="w-full pl-8 pr-7 py-2 sm:py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden focus:border-zinc-400 dark:focus:border-zinc-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="教科で絞り込み"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="w-full sm:w-auto px-2.5 py-2 sm:py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium cursor-pointer shrink-0"
            >
              <option value="all">すべての教科</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className="font-sans">{tab.label}</span>{' '}
                  <span className="opacity-75">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* エラーバナー */}
        {errorMsg && (
          <div className="mx-4 sm:mx-5 mt-3 px-3 py-2 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* スクロール可能な教材リスト */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {schoolMaterials.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2">
              <BookOpen className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto" />
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                登録されている学校指定教材がありません。
              </div>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2.5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                条件に一致する教材がありません。
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSubjectFilter('all');
                  setStatusFilter('all');
                }}
                className="px-3.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                絞り込みを解除
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {filteredEntries.map(({ mat, status, isVisible }) => {
                const sub = subjectMap.get(mat.subjectId);
                const cat = getMaterialCategory(mat);
                return (
                  <li key={mat.id}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isVisible}
                      aria-label={`${mat.name}を表示する`}
                      onClick={() => handleToggleMaterial(mat.id)}
                      className="w-full text-left px-4 sm:px-5 py-2.5 min-h-[60px] flex items-center gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 active:bg-zinc-100/80 dark:active:bg-zinc-800/70 transition-colors cursor-pointer"
                    >
                      <MaterialCover material={mat} subject={sub} size="xs" />
                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-[13px] font-semibold truncate ${
                            isVisible
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {mat.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="w-1.5 h-1.5 rounded-[2px] shrink-0"
                              style={{ backgroundColor: sub?.color || '#71717a' }}
                              aria-hidden="true"
                            />
                            <span>{sub?.name || 'その他'}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{cat === 'workbook' ? '演習教材' : '教科書'}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              status === 'added'
                                ? 'font-semibold text-zinc-800 dark:text-zinc-200'
                                : status === 'hidden_preset'
                                ? 'text-amber-600 dark:text-amber-400'
                                : status === 'outside'
                                ? 'text-zinc-400 dark:text-zinc-500'
                                : 'text-zinc-600 dark:text-zinc-300'
                            }
                          >
                            {STATUS_LABELS[status]}
                          </span>
                        </div>
                      </div>

                      {/* スイッチ（44x44px タップ領域） */}
                      <span
                        className="min-w-[44px] min-h-[44px] flex items-center justify-end shrink-0"
                        aria-hidden="true"
                      >
                        <span
                          className={`w-10 h-5.5 rounded-full p-0.5 flex items-center transition-colors ${
                            isVisible
                              ? ''
                              : 'bg-zinc-300 dark:bg-zinc-700'
                          }`}
                          style={isVisible ? { backgroundColor: accentColor } : undefined}
                        >
                          <span
                            className={`w-4.5 h-4.5 rounded-full transition-transform ${
                              isVisible
                                ? 'translate-x-4.5'
                                : 'translate-x-0 bg-white dark:bg-zinc-950'
                            }`}
                            style={isVisible ? { backgroundColor: accentForeground } : undefined}
                          />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* 補助注記 */}
          <div className="px-4 sm:px-5 py-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-start gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            <Info className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
            <span>
              学校指定にない市販の参考書は「新しい教材を追加」から登録できます。非表示にしても過去の学習記録・作成済みタスクは保持されます。
            </span>
          </div>
        </div>

        {/* 固定フッター（親指操作しやすい下端配置） */}
        <div className="px-4 sm:px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!hasCustomizations || isSaving}
            onClick={handleResetToPreset}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0 py-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>プリセット初期状態に戻す</span>
          </button>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <span className="hidden sm:inline text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mr-1 whitespace-nowrap">
              表示中 {counts.visible}冊
            </span>
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[40px] px-3.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap disabled:opacity-40"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={handleSave}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold transition-opacity hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? '保存中...' : '変更を保存'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
