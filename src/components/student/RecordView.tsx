/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  Edit3,
  FolderCog,
  GripVertical,
  Info,
  Library,
  MoreHorizontal,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Material,
  MaterialCategory,
  Subject,
  UserMaterialCategory,
  canUserDeleteMaterial,
  canUserEditMaterial,
  canUserViewMaterialInRecord,
  getMaterialCategory,
  isTeacherManagedMaterial,
  needsStudentCurriculumSetup,
} from '../../domain/models/index.ts';
import { MaterialCover } from './record/MaterialCover.tsx';
import {
  RecordDraft,
  RecordEntrySheet,
  getLocalTodayIso,
} from './record/RecordEntrySheet.tsx';
import {
  AddMaterialModal,
  AssignMaterialsToCategoryModal,
  EditMaterialModal,
  ManageCategoriesModal,
  MaterialCategoryMembershipModal,
} from './record/CategoryModals.tsx';
import { SchoolMaterialPickerModal } from './record/SchoolMaterialPickerModal.tsx';

interface CatalogSection {
  filterKey: string;
  kind: 'user' | 'subject' | 'uncategorized';
  title: string;
  color: string;
  materials: Material[];
  userCategory?: UserMaterialCategory;
  subject?: Subject;
}

function getCategoryOrderStorageKey(userId?: string): string {
  return `tulips_category_material_order_${userId || 'guest'}`;
}

function readCategoryOrderMap(userId?: string): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getCategoryOrderStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const safe: Record<string, string[]> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (Array.isArray(val)) {
        safe[key] = val.filter((item): item is string => typeof item === 'string');
      }
    }
    return safe;
  } catch {
    return {};
  }
}

function writeCategoryOrderMap(userId: string | undefined, map: Record<string, string[]>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCategoryOrderStorageKey(userId), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function applyOrderedMaterialIds(list: Material[], orderedIds?: string[]): Material[] {
  if (!orderedIds || orderedIds.length === 0) return list;
  const rank = new Map<string, number>();
  orderedIds.forEach((id, idx) => {
    if (!rank.has(id)) rank.set(id, idx);
  });
  return [...list].sort((a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return 0;
  });
}

function createInitialRecordDraft(): RecordDraft {
  return {
    inputMode: 'manual',
    recordDate: getLocalTodayIso(),
    durationHoursInput: '00',
    durationMinutesInput: '30',
    notes: '',
  };
}

export const RecordView: React.FC = () => {
  const {
    currentUser,
    currentJstDate,
    subjects,
    materials,
    materialPresets,
    userMaterialVisibility,
    saveUserMaterialVisibility,
    userCategories,
    accentColor,
    accentForeground,
    setActiveTab,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    createUserCategory,
    updateUserCategory,
    deleteUserCategory,
    setMaterialCategoriesForMaterial,
    reorderUserCategory,
    pendingRecordContext,
    setPendingRecordContext,
    lastRecordedSubjectId,
    setIsRecordSheetOpen,
    isLoading,
    globalTimer,
  } = useApp();

  // フィルター & 並び替え状態
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [categoryOrderMap, setCategoryOrderMap] = useState<Record<string, string[]>>(() =>
    readCategoryOrderMap(currentUser?.id)
  );
  const [reorderingSectionKey, setReorderingSectionKey] = useState<string | null>(null);
  const [draggingMaterial, setDraggingMaterial] = useState<{
    sectionKey: string;
    index: number;
  } | null>(null);

  // 記録入力シート & 教材切替
  const [activeSheetMaterial, setActiveSheetMaterial] = useState<Material | null>(null);
  const [recordDraft, setRecordDraft] = useState<RecordDraft>(createInitialRecordDraft);
  const [sourceTaskTitle, setSourceTaskTitle] = useState<string>('');
  const [isSelectingMaterialToChange, setIsSelectingMaterialToChange] = useState<boolean>(false);

  // モーダル・メニュー状態
  const [isAddMaterialOpen, setIsAddMaterialOpen] = useState<boolean>(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [isSchoolPickerOpen, setIsSchoolPickerOpen] = useState<boolean>(false);
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState<boolean>(false);
  const [membershipTargetMaterial, setMembershipTargetMaterial] = useState<Material | null>(null);
  const [assignTargetCategory, setAssignTargetCategory] = useState<UserMaterialCategory | null>(null);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const [confirmDeleteMaterialId, setConfirmDeleteMaterialId] = useState<string | null>(null);

  // フィードバックメッセージ
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  // アカウント変更時に順序マップを読み込み直す
  useEffect(() => {
    setCategoryOrderMap(readCategoryOrderMap(currentUser?.id));
    setReorderingSectionKey(null);
  }, [currentUser?.id]);

  // 日本時間 00:00 をまたいだ際、下書き日付が前日（自動設定値）のままなら本日へ自動更新
  const prevJstDateRef = React.useRef<string>(currentJstDate);
  useEffect(() => {
    const prevDate = prevJstDateRef.current;
    if (currentJstDate !== prevDate) {
      prevJstDateRef.current = currentJstDate;
      setRecordDraft((prev) =>
        prev.recordDate === prevDate ? { ...prev, recordDate: currentJstDate } : prev
      );
    }
  }, [currentJstDate]);

  // 全画面シート状態を AppContext に反映
  useEffect(() => {
    setIsRecordSheetOpen(Boolean(activeSheetMaterial));
    return () => {
      setIsRecordSheetOpen(false);
    };
  }, [activeSheetMaterial, setIsRecordSheetOpen]);

  // カードメニュー外クリックで閉じる
  useEffect(() => {
    if (!openCardMenuId) return;
    const handleOutside = () => {
      setOpenCardMenuId(null);
      setConfirmDeleteMaterialId(null);
    };
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, [openCardMenuId]);

  // 表示可能な教材（固定プリセット＋生徒の追加・非表示差分＋個人追加ルールを適用）
  const visibleMaterials = useMemo(
    () =>
      materials.filter((m) =>
        canUserViewMaterialInRecord(m, currentUser, materialPresets, userMaterialVisibility)
      ),
    [materials, currentUser, materialPresets, userMaterialVisibility]
  );

  // 生徒の文理または必須選択科目（2・3年の日本史/世界史、生物/物理など）が未設定のために未表示の標準教材があるか判定
  const hasConditionalTeacherMaterialsHidden = useMemo(
    () => needsStudentCurriculumSetup(currentUser, materials, materialPresets),
    [materials, currentUser, materialPresets]
  );

  // タスク管理画面・統計画面・タイマーバーからの遷移インテントを受信して記録シートを開く
  useEffect(() => {
    if (!pendingRecordContext) return;
    if (isLoading && materials.length === 0) return;
    const targetMat =
      visibleMaterials.find((m) => m.id === pendingRecordContext.materialId) ||
      materials.find((m) => m.id === pendingRecordContext.materialId) ||
      null;
    if (targetMat) {
      setRecordDraft({
        ...createInitialRecordDraft(),
        inputMode: pendingRecordContext.initialInputMode || 'manual',
        notes: pendingRecordContext.suggestedNote || '',
      });
      setSourceTaskTitle(pendingRecordContext.sourceTaskTitle || '');
      setActiveSheetMaterial(targetMat);
      setIsSelectingMaterialToChange(false);
    }
    setPendingRecordContext(null);
  }, [pendingRecordContext, isLoading, visibleMaterials, materials, setPendingRecordContext]);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const sortedUserCategories = useMemo(
    () => [...userCategories].sort((a, b) => a.sortOrder - b.sortOrder),
    [userCategories]
  );

  // カタログセクション一覧（マイカテゴリ -> 教科カテゴリ -> 未分類）
  const allSections = useMemo<CatalogSection[]>(() => {
    const matMap = new Map(visibleMaterials.map((m) => [m.id, m]));
    const sections: CatalogSection[] = [];

    for (const cat of sortedUserCategories) {
      const catMats = cat.materialIds
        .map((id) => matMap.get(id))
        .filter((m): m is Material => Boolean(m));
      sections.push({
        filterKey: `user:${cat.id}`,
        kind: 'user',
        title: cat.name,
        color: cat.color || '#22c55e',
        materials: catMats,
        userCategory: cat,
      });
    }

    for (const sub of subjects) {
      const subMats = visibleMaterials.filter((m) => m.subjectId === sub.id);
      if (subMats.length === 0) continue;
      const filterKey = `subject:${sub.id}`;
      sections.push({
        filterKey,
        kind: 'subject',
        title: sub.name,
        color: sub.color || '#64748b',
        materials: applyOrderedMaterialIds(subMats, categoryOrderMap[filterKey]),
        subject: sub,
      });
    }

    const uncategorizedMats = visibleMaterials.filter((m) => !subjectMap.has(m.subjectId));
    if (uncategorizedMats.length > 0) {
      const filterKey = 'uncategorized';
      sections.push({
        filterKey,
        kind: 'uncategorized',
        title: 'その他',
        color: '#64748b',
        materials: applyOrderedMaterialIds(uncategorizedMats, categoryOrderMap[filterKey]),
      });
    }

    return sections;
  }, [visibleMaterials, sortedUserCategories, subjects, subjectMap, categoryOrderMap]);

  // フィルター選択が無効になったら 'all' へ戻す
  useEffect(() => {
    if (selectedFilter === 'all') return;
    const exists = allSections.some((s) => s.filterKey === selectedFilter);
    if (!exists) {
      setSelectedFilter('all');
    }
  }, [selectedFilter, allSections]);

  const displayedSections = useMemo(() => {
    if (selectedFilter === 'all') {
      return allSections;
    }
    return allSections.filter((s) => s.filterKey === selectedFilter);
  }, [allSections, selectedFilter]);

  const handleMoveMaterialInSection = async (
    section: CatalogSection,
    fromIndex: number,
    toIndex: number
  ) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= section.materials.length ||
      toIndex >= section.materials.length
    ) {
      return;
    }

    const reorderedVisibleIds = section.materials.map((m) => m.id);
    const [movedId] = reorderedVisibleIds.splice(fromIndex, 1);
    reorderedVisibleIds.splice(toIndex, 0, movedId);

    if (section.kind === 'user' && section.userCategory) {
      // 表示対象外（他学年等）のIDがあれば保持しつつ、表示中の教材順序を差し替える
      const visibleSet = new Set(reorderedVisibleIds);
      let cursor = 0;
      const mergedIds = section.userCategory.materialIds.map((id) =>
        visibleSet.has(id) ? reorderedVisibleIds[cursor++] : id
      );
      while (cursor < reorderedVisibleIds.length) {
        mergedIds.push(reorderedVisibleIds[cursor++]);
      }
      try {
        await updateUserCategory(section.userCategory.id, { materialIds: mergedIds });
      } catch {
        setErrorMessage('教材の並び替え保存に失敗しました。');
      }
      return;
    }

    setCategoryOrderMap((prev) => {
      const next = {
        ...prev,
        [section.filterKey]: reorderedVisibleIds,
      };
      writeCategoryOrderMap(currentUser?.id, next);
      return next;
    });
  };

  const handleOpenMaterialCard = (mat: Material) => {
    if (isSelectingMaterialToChange) {
      if (recordDraft.inputMode === 'timer' && globalTimer.hasActiveTimer) {
        globalTimer.bindMaterial(mat.id, mat.subjectId || 'other');
      }
      setActiveSheetMaterial(mat);
      setIsSelectingMaterialToChange(false);
      return;
    }
    const shouldResumeTimerTab =
      globalTimer.hasActiveTimer && globalTimer.selectedMaterialId === mat.id;
    setRecordDraft({
      ...createInitialRecordDraft(),
      inputMode: shouldResumeTimerTab ? 'timer' : 'manual',
    });
    setSourceTaskTitle('');
    setActiveSheetMaterial(mat);
  };

  const handleAddMaterialSubmit = async (input: {
    name: string;
    subjectId: string;
    categoryIds: string[];
    imageUrl?: string;
    isbn?: string;
  }) => {
    const created = await addMaterial({
      name: input.name,
      subjectId: input.subjectId,
      isDefault: false,
      materialCategory: 'workbook',
      createdByUserId: currentUser?.id,
      createdByRole: currentUser?.role || 'student',
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      ...(input.isbn ? { isbn: input.isbn } : {}),
    });
    if (input.categoryIds.length > 0) {
      await setMaterialCategoriesForMaterial(created.id, input.categoryIds);
    }
    setSuccessMessage(`教材『${created.name}』を追加しました。`);
    setTimeout(() => setSuccessMessage(''), 3500);
  };

  const handleEditPersonalMaterial = async (
    materialId: string,
    input: {
      name: string;
      subjectId: string;
      materialCategory: MaterialCategory;
      imageUrl?: string;
      isbn?: string;
      categoryIds: string[];
    }
  ) => {
    const target = materials.find((m) => m.id === materialId);
    if (!target) {
      throw new Error('編集対象の教材が見つかりません。');
    }
    if (!canUserEditMaterial(target, currentUser) || isTeacherManagedMaterial(target)) {
      throw new Error('教員・学校が設定した標準教材は編集できません。');
    }
    const updated = await updateMaterial(materialId, {
      name: input.name,
      subjectId: input.subjectId,
      materialCategory: input.materialCategory,
      isDefault: false,
      createdByRole: 'student',
      createdByUserId: target.createdByUserId || currentUser?.id,
      imageUrl: input.imageUrl ? input.imageUrl : '',
      isbn: input.isbn ? input.isbn.trim() : '',
    });
    const prevCategoryIds = userCategories
      .filter((c) => c.materialIds.includes(materialId))
      .map((c) => c.id);
    const prevSet = new Set(prevCategoryIds);
    const nextSet = new Set(input.categoryIds);
    const categoriesChanged =
      prevSet.size !== nextSet.size || [...nextSet].some((id) => !prevSet.has(id));
    if (categoriesChanged) {
      await setMaterialCategoriesForMaterial(materialId, input.categoryIds);
    }
    setActiveSheetMaterial((prev) => (prev?.id === updated.id ? updated : prev));
    setSuccessMessage(`教材『${updated.name}』の情報を更新しました。`);
    setTimeout(() => setSuccessMessage(''), 3500);
  };

  const handleDeletePersonalMaterial = async (mat: Material) => {
    if (!canUserDeleteMaterial(mat, currentUser)) {
      setErrorMessage('教員・学校が設定した標準教材は削除できません。');
      return;
    }
    const ok = await deleteMaterial(mat.id);
    setOpenCardMenuId(null);
    setConfirmDeleteMaterialId(null);
    if (ok) {
      setSuccessMessage(`教材『${mat.name}』を削除しました。`);
      setTimeout(() => setSuccessMessage(''), 3500);
    } else {
      setErrorMessage('教材の削除に失敗しました。');
    }
  };

  const defaultAddCategoryIds = useMemo(() => {
    if (selectedFilter.startsWith('user:')) {
      return [selectedFilter.slice('user:'.length)];
    }
    return [];
  }, [selectedFilter]);

  const defaultAddSubjectId = useMemo(() => {
    if (selectedFilter.startsWith('subject:')) {
      return selectedFilter.slice('subject:'.length);
    }
    return lastRecordedSubjectId || subjects[0]?.id || 'math';
  }, [selectedFilter, lastRecordedSubjectId, subjects]);

  return (
    <div className="space-y-4 text-xs sm:text-sm pb-8">
      {/* ページヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100">
              記録する
            </h1>
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: accentColor }}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>計画・タスク管理へ</span>
            </button>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
            教材を選択して学習時間・ストップウォッチを記録できます（表示中 {visibleMaterials.length}冊）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAddMaterialOpen(true)}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-md text-xs font-bold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            <Plus className="w-4 h-4" />
            <span>新しい教材を追加</span>
          </button>

          {currentUser?.role === 'student' && (
            <button
              type="button"
              onClick={() => setIsSchoolPickerOpen(true)}
              className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Library className="w-3.5 h-3.5" />
              <span>学校教材を選ぶ</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsManageCategoriesOpen(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderCog className="w-3.5 h-3.5" />
            <span>カテゴリ作成・管理</span>
          </button>
        </div>
      </div>

      {/* 教材切替モード案内バナー */}
      {isSelectingMaterialToChange && (
        <div className="px-4 py-3 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 flex items-center justify-between gap-3">
          <div className="text-xs font-bold">
            記録する教材を選択してください（入力中の日付・時間・メモは保持されます）
          </div>
          <button
            type="button"
            onClick={() => {
              setIsSelectingMaterialToChange(false);
              if (!activeSheetMaterial && visibleMaterials[0]) {
                setActiveSheetMaterial(visibleMaterials[0]);
              }
            }}
            className="px-3 py-1 rounded text-xs font-semibold bg-white/15 dark:bg-black/10 hover:opacity-85 cursor-pointer shrink-0"
          >
            キャンセル
          </button>
        </div>
      )}

      {/* 文理・選択科目未設定時の控えめなガイド */}
      {hasConditionalTeacherMaterialsHidden && (
        <div className="px-3.5 py-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
            <Info className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              文理選択や選択科目（日本史/世界史・生物/物理など）を設定すると、該当する標準教材が自動で表示されます。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer shrink-0 self-end sm:self-auto whitespace-nowrap"
            style={{ color: accentColor }}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>設定画面で登録する</span>
          </button>
        </div>
      )}

      {/* 通知バナー */}
      {successMessage && (
        <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage('')}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* カテゴリ＆教科フィルタータブ */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedFilter('all')}
          className={`px-3.5 py-2 rounded-md border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums ${
            selectedFilter === 'all'
              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
          }`}
        >
          <span className="font-sans">すべて</span>{' '}
          <span className="opacity-70">{visibleMaterials.length}</span>
        </button>

        {allSections.map((sec) => {
          const isActive = selectedFilter === sec.filterKey;
          return (
            <button
              key={sec.filterKey}
              type="button"
              onClick={() => setSelectedFilter(sec.filterKey)}
              className={`px-3 py-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-mono tabular-nums ${
                isActive
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              {sec.kind === 'user' ? (
                <Bookmark
                  className="w-3.5 h-3.5 fill-current shrink-0"
                  style={{ color: isActive ? undefined : sec.color }}
                />
              ) : (
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: sec.color }}
                />
              )}
              <span className="font-sans">{sec.title}</span>
              <span className="opacity-70">{sec.materials.length}</span>
            </button>
          );
        })}
      </div>

      {/* セクション別教材グリッド */}
      {displayedSections.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-10 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-zinc-400 mx-auto" />
          <div className="space-y-1">
            <div className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
              表示できる教材がありません
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {currentUser?.role === 'student'
                ? '「学校教材を選ぶ」から学校指定の教材を表示するか、「新しい教材を追加」から市販の参考書・問題集を登録できます。'
                : '「新しい教材を追加」から参考書・問題集を登録できます。'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {currentUser?.role === 'student' && (
              <button
                type="button"
                onClick={() => setIsSchoolPickerOpen(true)}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
              >
                <Library className="w-3.5 h-3.5" />
                <span>学校教材を選ぶ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAddMaterialOpen(true)}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新しい教材を追加</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {displayedSections.map((section) => {
            const isReordering = reorderingSectionKey === section.filterKey;

            return (
              <section key={section.filterKey} className="space-y-2.5">
                {/* セクション見出し */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2 min-w-0">
                    {section.kind === 'user' ? (
                      <Bookmark
                        className="w-4 h-4 fill-current shrink-0"
                        style={{ color: section.color }}
                      />
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: section.color }}
                      />
                    )}
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      {section.title}
                    </h2>
                    <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {section.materials.length}冊
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {section.kind === 'user' && section.userCategory && (
                      <button
                        type="button"
                        onClick={() => setAssignTargetCategory(section.userCategory || null)}
                        className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                      >
                        教材を追加・編集
                      </button>
                    )}

                    {section.materials.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setReorderingSectionKey((prev) =>
                            prev === section.filterKey ? null : section.filterKey
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                          isReordering
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {isReordering ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>並び替え完了</span>
                          </>
                        ) : (
                          <>
                            <ArrowUpDown className="w-3 h-3" />
                            <span>順番変更</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* 教材カードグリッド */}
                {section.materials.length === 0 ? (
                  <div className="p-6 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    このカテゴリにはまだ教材が登録されていません。「教材を追加・編集」から割り当てできます。
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {section.materials.map((mat, idx) => {
                      const sub = subjectMap.get(mat.subjectId);
                      const isTeacherMat = isTeacherManagedMaterial(mat);
                      const canEdit = canUserEditMaterial(mat, currentUser) && !isTeacherMat;
                      const canDelete = canUserDeleteMaterial(mat, currentUser);
                      const isMenuOpen = openCardMenuId === `${section.filterKey}:${mat.id}`;
                      const isDraggingThis =
                        draggingMaterial?.sectionKey === section.filterKey &&
                        draggingMaterial.index === idx;

                      return (
                        <div
                          key={`${section.filterKey}-${mat.id}`}
                          draggable={isReordering}
                          onDragStart={() => {
                            if (!isReordering) return;
                            setDraggingMaterial({ sectionKey: section.filterKey, index: idx });
                          }}
                          onDragOver={(e) => {
                            if (!isReordering) return;
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            if (!isReordering) return;
                            e.preventDefault();
                            if (
                              draggingMaterial &&
                              draggingMaterial.sectionKey === section.filterKey
                            ) {
                              void handleMoveMaterialInSection(
                                section,
                                draggingMaterial.index,
                                idx
                              );
                            }
                            setDraggingMaterial(null);
                          }}
                          onDragEnd={() => setDraggingMaterial(null)}
                          onClick={() => {
                            if (isReordering) return;
                            handleOpenMaterialCard(mat);
                          }}
                          className={`group relative bg-white dark:bg-zinc-900 border rounded-lg p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                            isReordering
                              ? 'border-zinc-400 dark:border-zinc-600 cursor-grab active:cursor-grabbing'
                              : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer'
                          } ${isDraggingThis ? 'opacity-50' : ''}`}
                        >
                          {/* 並び替え操作バー OR カードメニュー */}
                          {isReordering ? (
                            <div
                              className="flex items-center justify-between gap-1 pb-1.5 border-b border-zinc-100 dark:border-zinc-800"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => void handleMoveMaterialInSection(section, idx, idx - 1)}
                                aria-label={`${mat.name} を前へ移動`}
                                className="w-7 h-7 rounded border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </button>
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-zinc-500">
                                <GripVertical className="w-3 h-3" />
                                {idx + 1}/{section.materials.length}
                              </span>
                              <button
                                type="button"
                                disabled={idx === section.materials.length - 1}
                                onClick={() => void handleMoveMaterialInSection(section, idx, idx + 1)}
                                aria-label={`${mat.name} を後ろへ移動`}
                                className="w-7 h-7 rounded border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div
                              className="flex justify-end -mt-1 -mr-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  const key = `${section.filterKey}:${mat.id}`;
                                  setOpenCardMenuId((prev) => (prev === key ? null : key));
                                  setConfirmDeleteMaterialId(null);
                                }}
                                aria-label={`${mat.name} のメニュー`}
                                className="p-1 rounded-md text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {isMenuOpen && (
                                <div className="absolute right-2 top-8 z-20 w-48 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg py-1 text-xs">
                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenCardMenuId(null);
                                        setConfirmDeleteMaterialId(null);
                                        setEditingMaterial(mat);
                                      }}
                                      className="w-full px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>教材情報を編集</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenCardMenuId(null);
                                      setMembershipTargetMaterial(mat);
                                    }}
                                    className="w-full px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Bookmark className="w-3.5 h-3.5" />
                                    <span>所属カテゴリを編集</span>
                                  </button>

                                  {canDelete ? (
                                    confirmDeleteMaterialId === mat.id ? (
                                      <div className="px-3 py-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => void handleDeletePersonalMaterial(mat)}
                                          className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                        >
                                          削除確定
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteMaterialId(null)}
                                          className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                                        >
                                          取消
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteMaterialId(mat.id)}
                                        className="w-full px-3 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 border-t border-zinc-100 dark:border-zinc-800 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>この教材を削除</span>
                                      </button>
                                    )
                                  ) : (
                                    <div className="px-3 py-1.5 text-[11px] text-zinc-400 border-t border-zinc-100 dark:border-zinc-800">
                                      学校設定教材（編集・削除不可）
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* 表紙 */}
                          <div className="py-1">
                            <MaterialCover material={mat} subject={sub} size="md" />
                          </div>

                          {/* 書名 & メタデータ（ピルなし・区切り記号のみ） */}
                          <div className="space-y-1 text-center">
                            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2 min-h-[2rem]">
                              {mat.name}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              <span>{sub?.name || 'その他'}</span>
                              <span className="mx-1" aria-hidden="true">·</span>
                              <span>
                                {getMaterialCategory(mat) === 'textbook' ? '教科書' : '演習'}
                              </span>
                              {isTeacherMat && (
                                <>
                                  <span className="mx-1" aria-hidden="true">·</span>
                                  <span>標準</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* 全画面学習記録シート */}
      {activeSheetMaterial && (
        <RecordEntrySheet
          material={activeSheetMaterial}
          draft={recordDraft}
          onChangeDraft={setRecordDraft}
          sourceTaskTitle={sourceTaskTitle}
          onRequestChangeMaterial={() => {
            setActiveSheetMaterial(null);
            setIsSelectingMaterialToChange(true);
          }}
          onClose={() => {
            setActiveSheetMaterial(null);
            setSourceTaskTitle('');
          }}
          onSaved={(msg) => {
            setActiveSheetMaterial(null);
            setSourceTaskTitle('');
            setSuccessMessage(msg);
            setTimeout(() => setSuccessMessage(''), 4000);
          }}
        />
      )}

      {/* 新しい教材を追加モーダル */}
      <AddMaterialModal
        isOpen={isAddMaterialOpen}
        subjects={subjects}
        materials={visibleMaterials}
        userCategories={sortedUserCategories}
        defaultSubjectId={defaultAddSubjectId}
        defaultCategoryIds={defaultAddCategoryIds}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setIsAddMaterialOpen(false)}
        onAddMaterial={handleAddMaterialSubmit}
      />

      {/* 個人登録教材の編集モーダル */}
      <EditMaterialModal
        isOpen={Boolean(editingMaterial)}
        material={editingMaterial}
        subjects={subjects}
        materials={visibleMaterials}
        userCategories={sortedUserCategories}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setEditingMaterial(null)}
        onSaveMaterial={handleEditPersonalMaterial}
      />

      {/* マイカテゴリ管理モーダル */}
      <ManageCategoriesModal
        isOpen={isManageCategoriesOpen}
        userCategories={sortedUserCategories}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setIsManageCategoriesOpen(false)}
        onCreateCategory={createUserCategory}
        onUpdateCategory={updateUserCategory}
        onDeleteCategory={deleteUserCategory}
        onReorderCategory={reorderUserCategory}
      />

      {/* 個別教材の所属カテゴリ編集モーダル */}
      <MaterialCategoryMembershipModal
        isOpen={Boolean(membershipTargetMaterial)}
        material={membershipTargetMaterial}
        subject={
          membershipTargetMaterial
            ? subjectMap.get(membershipTargetMaterial.subjectId)
            : undefined
        }
        userCategories={sortedUserCategories}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setMembershipTargetMaterial(null)}
        onSaveMembership={setMaterialCategoriesForMaterial}
        onQuickCreateCategory={async (name, color, materialId) => {
          return createUserCategory({ name, color, materialIds: [materialId] });
        }}
      />

      {/* カテゴリ内の教材・順番編集モーダル */}
      <AssignMaterialsToCategoryModal
        isOpen={Boolean(assignTargetCategory)}
        category={assignTargetCategory}
        materials={visibleMaterials}
        subjects={subjects}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setAssignTargetCategory(null)}
        onSaveCategoryMaterials={async (catId, materialIds) => {
          await updateUserCategory(catId, { materialIds });
        }}
      />
      {/* 学校指定教材の表示選択モーダル（生徒向け） */}
      <SchoolMaterialPickerModal
        isOpen={isSchoolPickerOpen}
        user={currentUser}
        materials={materials}
        subjects={subjects}
        presets={materialPresets}
        visibility={userMaterialVisibility}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setIsSchoolPickerOpen(false)}
        onSave={async (next) => {
          await saveUserMaterialVisibility(next);
          setSuccessMessage('表示する学校指定教材を更新しました');
          setTimeout(() => setSuccessMessage(''), 4000);
        }}
      />
    </div>
  );
};