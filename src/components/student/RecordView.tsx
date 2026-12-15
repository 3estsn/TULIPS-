/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  BookPlus,
  CalendarCheck,
  Check,
  CheckCircle,
  Edit3,
  FolderCog,
  Lock,
  MoreHorizontal,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Material,
  Subject,
  UserMaterialCategory,
  canUserDeleteMaterial,
  canUserViewMaterialInRecord,
  isTeacherManagedMaterial,
} from '../../domain/models/index.ts';
import { formatTimerSeconds } from '../../utils/timeFormat.ts';
import { MaterialCover } from './record/MaterialCover.tsx';
import {
  AddMaterialModal,
  AssignMaterialsToCategoryModal,
  ManageCategoriesModal,
  MaterialCategoryMembershipModal,
} from './record/CategoryModals.tsx';
import {
  RecordDraft,
  RecordEntrySheet,
  getLocalTodayIso,
} from './record/RecordEntrySheet.tsx';

interface CatalogSection {
  key: string;
  filterKey: string;
  kind: 'user' | 'subject' | 'uncategorized';
  title: string;
  color: string;
  materials: Material[];
  userCategory?: UserMaterialCategory;
}

const CATEGORY_ORDER_STORAGE_PREFIX = 'tulips_category_material_order_';

function readCategoryOrderMap(userId?: string): Record<string, string[]> {
  if (typeof window === 'undefined' || !userId) return {};
  try {
    const raw = localStorage.getItem(`${CATEGORY_ORDER_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        result[k] = v.filter((id): id is string => typeof id === 'string' && id.length > 0);
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeCategoryOrderMap(userId: string | undefined, map: Record<string, string[]>): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${CATEGORY_ORDER_STORAGE_PREFIX}${userId}`, JSON.stringify(map));
  } catch {}
}

function applyCustomMaterialOrder(items: Material[], orderIds?: string[]): Material[] {
  if (!orderIds || orderIds.length === 0 || items.length <= 1) return items;
  const itemMap = new Map(items.map((m) => [m.id, m]));
  const ordered: Material[] = [];
  const placed = new Set<string>();
  for (const id of orderIds) {
    const found = itemMap.get(id);
    if (found && !placed.has(id)) {
      ordered.push(found);
      placed.add(id);
    }
  }
  for (const item of items) {
    if (!placed.has(item.id)) {
      ordered.push(item);
    }
  }
  return ordered;
}

export const RecordView: React.FC = () => {
  const {
    currentUser,
    subjects,
    materials,
    userCategories,
    studentTasks,
    setActiveTab,
    accentColor,
    accentForeground,
    addMaterial,
    deleteMaterial,
    createUserCategory,
    updateUserCategory,
    deleteUserCategory,
    setMaterialCategoriesForMaterial,
    reorderUserCategory,
    lastRecordedSubjectId,
    pendingRecordContext,
    setPendingRecordContext,
    setIsRecordSheetOpen,
    globalTimer,
  } = useApp();

  const buildDefaultDraft = React.useCallback(
    (suggestedNote = ''): RecordDraft => ({
      inputMode:
        globalTimer.isRunning ||
        globalTimer.timerSeconds > 0 ||
        (globalTimer.timerType === 'countdown' &&
          globalTimer.countdownRemaining < globalTimer.targetMinutes * 60) ||
        globalTimer.countdownFinished
          ? 'timer'
          : 'manual',
      recordDate: getLocalTodayIso(),
      durationHoursInput: '00',
      durationMinutesInput: '45',
      notes: suggestedNote,
    }),
    [
      globalTimer.isRunning,
      globalTimer.timerSeconds,
      globalTimer.timerType,
      globalTimer.countdownRemaining,
      globalTimer.targetMinutes,
      globalTimer.countdownFinished,
    ]
  );

  // 全画面記録入力シート状態
  const [activeEntryMaterialId, setActiveEntryMaterialId] = useState<string | null>(
    () => pendingRecordContext?.materialId || null
  );
  const [entrySourceTaskTitle, setEntrySourceTaskTitle] = useState<string>(
    () => pendingRecordContext?.sourceTaskTitle || ''
  );
  const [isChangingMaterial, setIsChangingMaterial] = useState<boolean>(false);
  const [recordDraft, setRecordDraft] = useState<RecordDraft>(() =>
    buildDefaultDraft(pendingRecordContext?.suggestedNote || '')
  );

  // 一覧フィルター（'all' | `user:${catId}` | `subject:${subId}` | 'uncategorized'）
  const [selectedFilter, setSelectedFilter] = useState<string>('all');

  // メニュー・モーダル状態
  const [openHeaderMenu, setOpenHeaderMenu] = useState<boolean>(false);
  const [openCardMenuKey, setOpenCardMenuKey] = useState<string | null>(null);
  const [confirmDeleteMaterial, setConfirmDeleteMaterial] = useState<Material | null>(null);
  const [isDeletingMaterial, setIsDeletingMaterial] = useState<boolean>(false);

  const [isAddMaterialOpen, setIsAddMaterialOpen] = useState<boolean>(false);
  const [addMaterialDefaultCategoryIds, setAddMaterialDefaultCategoryIds] = useState<string[]>([]);
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState<boolean>(false);
  const [membershipTargetMaterial, setMembershipTargetMaterial] = useState<Material | null>(null);
  const [assignTargetCategory, setAssignTargetCategory] = useState<UserMaterialCategory | null>(null);

  const [bannerMessage, setBannerMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // カテゴリ内の教材並び替え状態
  const [reorderingSectionKey, setReorderingSectionKey] = useState<string | null>(null);
  const [draggingCard, setDraggingCard] = useState<{ sectionKey: string; index: number } | null>(null);
  const [categoryOrderMap, setCategoryOrderMap] = useState<Record<string, string[]>>(() =>
    readCategoryOrderMap(currentUser?.id)
  );

  useEffect(() => {
    setCategoryOrderMap(readCategoryOrderMap(currentUser?.id));
    setReorderingSectionKey(null);
  }, [currentUser?.id]);

  const visibleMaterials = useMemo(
    () => materials.filter((m) => canUserViewMaterialInRecord(m, currentUser)),
    [materials, currentUser]
  );

  // タスク計画画面などから指定教材で遷移してきた場合は自動で全画面記録シートを起動
  useEffect(() => {
    if (pendingRecordContext) {
      const targetExists = materials.some((m) => m.id === pendingRecordContext.materialId);
      const fallbackBySubject = visibleMaterials.find(
        (m) => m.subjectId === pendingRecordContext.subjectId
      );
      const resolvedId = targetExists
        ? pendingRecordContext.materialId
        : fallbackBySubject?.id || visibleMaterials[0]?.id || null;

      setIsChangingMaterial(false);
      setActiveEntryMaterialId(resolvedId);
      setEntrySourceTaskTitle(pendingRecordContext.sourceTaskTitle || '');
      setRecordDraft(buildDefaultDraft(pendingRecordContext.suggestedNote || ''));
      setPendingRecordContext(null);
    }
  }, [pendingRecordContext, materials, visibleMaterials, setPendingRecordContext, buildDefaultDraft]);

  // 外側クリックでカードメニューやヘッダーメニューを閉じる
  useEffect(() => {
    const closeMenus = () => {
      setOpenHeaderMenu(false);
      setOpenCardMenuKey(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const showBanner = (msg: string) => {
    setBannerMessage(msg);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setBannerMessage(''), 4500);
  };

  const subjectMap = useMemo(() => {
    return new Map<string, Subject>(subjects.map((s) => [s.id, s]));
  }, [subjects]);

  const materialMap = useMemo(() => {
    return new Map<string, Material>(visibleMaterials.map((m) => [m.id, m]));
  }, [visibleMaterials]);

  const allMaterialMap = useMemo(() => {
    return new Map<string, Material>(materials.map((m) => [m.id, m]));
  }, [materials]);

  // 教材ごとの所属マイカテゴリ一覧を高速参照
  const categoriesByMaterialId = useMemo(() => {
    const map = new Map<string, UserMaterialCategory[]>();
    for (const cat of userCategories) {
      for (const mid of cat.materialIds) {
        const list = map.get(mid) || [];
        list.push(cat);
        map.set(mid, list);
      }
    }
    return map;
  }, [userCategories]);

  // セクション構成：① ユーザー定義カテゴリ → ② 教科カテゴリ → ③ 未分類（カテゴリなし）
  const sections: CatalogSection[] = useMemo(() => {
    const list: CatalogSection[] = [];

    for (const cat of userCategories) {
      const catMaterials = cat.materialIds
        .map((id) => materialMap.get(id))
        .filter((m): m is Material => Boolean(m));
      list.push({
        key: `user:${cat.id}`,
        filterKey: `user:${cat.id}`,
        kind: 'user',
        title: cat.name,
        color: cat.color,
        materials: catMaterials,
        userCategory: cat,
      });
    }

    for (const sub of subjects) {
      const rawSubMaterials = visibleMaterials.filter((m) => m.subjectId === sub.id);
      if (rawSubMaterials.length === 0 && selectedFilter !== `subject:${sub.id}`) {
        continue;
      }
      const filterKey = `subject:${sub.id}`;
      list.push({
        key: filterKey,
        filterKey,
        kind: 'subject',
        title: sub.name,
        color: sub.color,
        materials: applyCustomMaterialOrder(rawSubMaterials, categoryOrderMap[filterKey]),
      });
    }

    const rawUncategorized = visibleMaterials.filter((m) => !subjectMap.has(m.subjectId));
    if (rawUncategorized.length > 0 || (visibleMaterials.length === 0 && userCategories.length === 0)) {
      list.push({
        key: 'uncategorized',
        filterKey: 'uncategorized',
        kind: 'uncategorized',
        title: 'カテゴリなし',
        color: '#84cc16',
        materials: applyCustomMaterialOrder(rawUncategorized, categoryOrderMap['uncategorized']),
      });
    }

    return list;
  }, [userCategories, subjects, visibleMaterials, materialMap, subjectMap, selectedFilter, categoryOrderMap]);

  const visibleSections = useMemo(() => {
    if (selectedFilter === 'all') return sections;
    return sections.filter((sec) => sec.filterKey === selectedFilter);
  }, [sections, selectedFilter]);

  const activeEntryMaterial = activeEntryMaterialId
    ? materialMap.get(activeEntryMaterialId) || allMaterialMap.get(activeEntryMaterialId) || null
    : null;

  const isSheetVisible = Boolean(activeEntryMaterial && !isChangingMaterial);

  useEffect(() => {
    setIsRecordSheetOpen(isSheetVisible);
    return () => {
      setIsRecordSheetOpen(false);
    };
  }, [isSheetVisible, setIsRecordSheetOpen]);

  const hasActiveTimer =
    globalTimer.isRunning ||
    globalTimer.timerSeconds > 0 ||
    (globalTimer.timerType === 'countdown' &&
      globalTimer.countdownRemaining < globalTimer.targetMinutes * 60) ||
    globalTimer.countdownFinished;

  const timerResumeMaterial =
    materialMap.get(globalTimer.selectedMaterialId) || visibleMaterials[0] || null;

  const openEntryForMaterial = (mat: Material) => {
    setOpenCardMenuKey(null);
    if (isChangingMaterial) {
      setActiveEntryMaterialId(mat.id);
      setIsChangingMaterial(false);
      return;
    }
    setEntrySourceTaskTitle('');
    setRecordDraft(buildDefaultDraft(''));
    setActiveEntryMaterialId(mat.id);
  };

  const handleOpenAddMaterial = () => {
    if (selectedFilter.startsWith('user:')) {
      const catId = selectedFilter.slice('user:'.length);
      setAddMaterialDefaultCategoryIds(catId ? [catId] : []);
    } else {
      setAddMaterialDefaultCategoryIds([]);
    }
    setIsAddMaterialOpen(true);
  };

  const handleCreateMaterial = async (input: {
    name: string;
    subjectId: string;
    categoryIds: string[];
    imageUrl?: string;
    isbn?: string;
  }) => {
    const resolvedCategory =
      input.name.includes('教科書') &&
      !input.name.includes('問題集') &&
      !input.name.includes('ワーク') &&
      !input.name.includes('演習') &&
      !input.name.includes('プリント')
        ? 'textbook'
        : 'workbook';

    const created = await addMaterial({
      name: input.name,
      subjectId: input.subjectId,
      isDefault: false,
      materialCategory: resolvedCategory,
      createdByUserId: currentUser?.id,
      createdByRole: 'student',
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      ...(input.isbn ? { isbn: input.isbn } : {}),
    });
    if (input.categoryIds.length > 0) {
      await setMaterialCategoriesForMaterial(created.id, input.categoryIds);
    }
    showBanner(`「${created.name}」を追加しました。`);
  };

  const handleConfirmDeleteMaterial = async () => {
    if (!confirmDeleteMaterial || isDeletingMaterial) return;
    if (!canUserDeleteMaterial(confirmDeleteMaterial, currentUser)) {
      setErrorMessage('先生・学校が登録した標準教材は生徒側で削除できません。');
      setConfirmDeleteMaterial(null);
      return;
    }
    setIsDeletingMaterial(true);
    setErrorMessage('');
    try {
      const ok = await deleteMaterial(confirmDeleteMaterial.id);
      if (!ok) {
        setErrorMessage('教材の削除に失敗しました。再度お試しください。');
        return;
      }
      if (activeEntryMaterialId === confirmDeleteMaterial.id) {
        setActiveEntryMaterialId(null);
      }
      showBanner(`「${confirmDeleteMaterial.name}」を削除しました。`);
      setConfirmDeleteMaterial(null);
    } catch {
      setErrorMessage('教材の削除に失敗しました。再度お試しください。');
    } finally {
      setIsDeletingMaterial(false);
    }
  };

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

  const defaultAddSubjectId = useMemo(() => {
    if (selectedFilter.startsWith('subject:')) {
      return selectedFilter.slice('subject:'.length);
    }
    return lastRecordedSubjectId || 'math';
  }, [selectedFilter, lastRecordedSubjectId]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs sm:text-sm pb-6">
      {/* 教材変更モード案内バー（通常の教材カタログ画面上で切り替え） */}
      {isChangingMaterial && activeEntryMaterial && (
        <div
          className="px-4 py-3 rounded-lg border flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-zinc-900"
          style={{ borderColor: accentColor }}
        >
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
              変更先の教材を選択してください
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              元の教材「{activeEntryMaterial.name}」の入力内容（日付・時間・メモ）は保持されています
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsChangingMaterial(false)}
            className="min-h-[38px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            元の教材で入力に戻る
          </button>
        </div>
      )}

      {/* 上部バー（記録する ＋ 右上 教材追加 / メニュー） */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            {isChangingMaterial ? '教材を選択' : '記録する'}
          </h1>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline cursor-pointer whitespace-nowrap"
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>計画・タスク管理へ</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={handleOpenAddMaterial}
            title="教材を追加"
            aria-label="教材を追加"
            className="min-w-[42px] min-h-[42px] rounded-md flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <BookPlus className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenCardMenuKey(null);
              setOpenHeaderMenu((prev) => !prev);
            }}
            title="カテゴリ管理・メニュー"
            aria-label="カテゴリ管理・メニュー"
            className="min-w-[42px] min-h-[42px] rounded-md flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {openHeaderMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-11 z-30 w-52 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg py-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  setOpenHeaderMenu(false);
                  setIsManageCategoriesOpen(true);
                }}
                className="w-full min-h-[40px] px-3.5 py-2 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5 cursor-pointer"
              >
                <FolderCog className="w-4 h-4 text-zinc-500 shrink-0" />
                <span>マイカテゴリを管理</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenHeaderMenu(false);
                  handleOpenAddMaterial();
                }}
                className="w-full min-h-[40px] px-3.5 py-2 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-zinc-500 shrink-0" />
                <span>新しい教材を追加</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenHeaderMenu(false);
                  setActiveTab('schedule');
                }}
                className="sm:hidden w-full min-h-[40px] px-3.5 py-2 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5 cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4 text-zinc-500 shrink-0" />
                <span>計画・タスク管理へ</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 計測中タイマー復帰バー */}
      {hasActiveTimer && timerResumeMaterial && !activeEntryMaterial && (
        <div className="px-3.5 py-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Timer className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate font-mono tabular-nums">
              {globalTimer.isRunning ? '計測中' : 'タイマー停止中'}：{timerResumeMaterial.name} ·{' '}
              {globalTimer.timerType === 'countup'
                ? formatTimerSeconds(globalTimer.timerSeconds)
                : formatTimerSeconds(globalTimer.countdownRemaining)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openEntryForMaterial(timerResumeMaterial)}
            className="text-xs font-bold hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            style={{ color: accentColor }}
          >
            <span>計測画面へ戻る</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 完了・エラー通知 */}
      {bannerMessage && (
        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-medium">{bannerMessage}</span>
          </div>
          {studentTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>タスクの完了チェックへ進む</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-lg bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* カテゴリ絞り込みタブバー */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedFilter('all')}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedFilter === 'all'
                ? ''
                : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
            style={{
              backgroundColor: selectedFilter === 'all' ? accentColor : undefined,
              color: selectedFilter === 'all' ? accentForeground : undefined,
            }}
          >
            すべて
          </button>

          {userCategories.map((cat) => {
            const key = `user:${cat.id}`;
            const active = selectedFilter === key;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedFilter(key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? ''
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
                style={{
                  backgroundColor: active ? accentColor : undefined,
                  color: active ? accentForeground : undefined,
                }}
              >
                <Bookmark
                  className="w-3.5 h-3.5 fill-current shrink-0"
                  style={{ color: active ? accentForeground : cat.color }}
                />
                <span>{cat.name}</span>
              </button>
            );
          })}

          {subjects.map((sub) => {
            const key = `subject:${sub.id}`;
            const active = selectedFilter === key;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedFilter(key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? ''
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
                style={{
                  backgroundColor: active ? accentColor : undefined,
                  color: active ? accentForeground : undefined,
                }}
              >
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: active ? accentForeground : sub.color }}
                />
                <span>{sub.name}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsManageCategoriesOpen(true)}
          className="hidden sm:inline-flex items-center gap-1 min-h-[36px] px-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>カテゴリ作成・管理</span>
        </button>
      </div>

      {/* 削除2段階確認バー */}
      {confirmDeleteMaterial && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-rose-900 dark:text-rose-200">
            「{confirmDeleteMaterial.name}」を削除しますか？
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isDeletingMaterial}
              onClick={() => setConfirmDeleteMaterial(null)}
              className="min-h-[36px] px-3 rounded-md text-xs font-semibold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isDeletingMaterial}
              onClick={handleConfirmDeleteMaterial}
              className="min-h-[36px] px-3.5 rounded-md text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer whitespace-nowrap"
            >
              {isDeletingMaterial ? '削除中...' : '削除確定'}
            </button>
          </div>
        </div>
      )}

      {/* カテゴリ別 教材セクション一覧 */}
      <div className="space-y-6 pt-1">
        {visibleSections.map((section) => {
          const isReorderingSection = reorderingSectionKey === section.key;

          return (
            <section key={section.key} className="space-y-3">
              {/* カテゴリ見出し */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Bookmark
                    className="w-4 h-4 shrink-0 fill-current"
                    style={{ color: section.color }}
                  />
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {section.title}
                  </h2>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 font-mono tabular-nums shrink-0">
                    {section.materials.length}冊
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {section.materials.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenCardMenuKey(null);
                        setReorderingSectionKey((prev) =>
                          prev === section.key ? null : section.key
                        );
                      }}
                      className={`min-h-[32px] px-2.5 py-1 rounded-md border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                        isReorderingSection
                          ? 'border-transparent'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                      style={
                        isReorderingSection
                          ? { backgroundColor: accentColor, color: accentForeground }
                          : undefined
                      }
                    >
                      {isReorderingSection ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>並び替え完了</span>
                        </>
                      ) : (
                        <>
                          <ArrowUpDown className="w-3.5 h-3.5" />
                          <span>順番変更</span>
                        </>
                      )}
                    </button>
                  )}

                  {section.kind === 'user' && section.userCategory && (
                    <button
                      type="button"
                      onClick={() => setAssignTargetCategory(section.userCategory!)}
                      className="text-xs font-semibold hover:underline cursor-pointer whitespace-nowrap shrink-0"
                      style={{ color: accentColor }}
                    >
                      教材を編集
                    </button>
                  )}
                </div>
              </div>

              {isReorderingSection && (
                <div className="px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-[11px] text-zinc-600 dark:text-zinc-300 flex items-center justify-between gap-2">
                  <span>カードの ← / → ボタン（またはドラッグ）で表示順を変更できます</span>
                </div>
              )}

              {section.materials.length === 0 ? (
                <div className="py-6 px-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-2">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {section.kind === 'user'
                      ? `「${section.title}」にはまだ教材が登録されていません。`
                      : `「${section.title}」の教材はまだありません。`}
                  </p>
                  {section.kind === 'user' && section.userCategory ? (
                    <button
                      type="button"
                      onClick={() => setAssignTargetCategory(section.userCategory!)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>教材を割り当てる</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenAddMaterial}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>教材を追加</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {section.materials.map((mat, matIdx) => {
                    const sub = subjectMap.get(mat.subjectId);
                    const cardMenuKey = `${section.key}::${mat.id}`;
                    const isMenuOpen = openCardMenuKey === cardMenuKey;
                    const assignedCats = categoriesByMaterialId.get(mat.id) || [];

                    const secondaryLabel =
                      section.kind === 'user'
                        ? sub?.name || 'その他'
                        : assignedCats.length > 0
                        ? assignedCats.map((c) => c.name).join(' · ')
                        : '';

                    const isDragSource =
                      draggingCard?.sectionKey === section.key && draggingCard.index === matIdx;

                    return (
                      <div
                        key={cardMenuKey}
                        role={isReorderingSection ? undefined : 'button'}
                        tabIndex={isReorderingSection ? undefined : 0}
                        draggable={isReorderingSection}
                        onDragStart={() => {
                          if (!isReorderingSection) return;
                          setDraggingCard({ sectionKey: section.key, index: matIdx });
                        }}
                        onDragOver={(e) => {
                          if (!isReorderingSection || draggingCard?.sectionKey !== section.key) return;
                          e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (!isReorderingSection || draggingCard?.sectionKey !== section.key) return;
                          e.preventDefault();
                          void handleMoveMaterialInSection(section, draggingCard.index, matIdx);
                          setDraggingCard(null);
                        }}
                        onDragEnd={() => setDraggingCard(null)}
                        onClick={() => {
                          if (isReorderingSection) return;
                          openEntryForMaterial(mat);
                        }}
                        onKeyDown={(e) => {
                          if (isReorderingSection) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openEntryForMaterial(mat);
                          }
                        }}
                        className={`group relative bg-white dark:bg-zinc-900 border rounded-lg p-3 flex flex-col justify-between gap-2.5 text-left transition-colors ${
                          isReorderingSection
                            ? isDragSource
                              ? 'border-zinc-500 dark:border-zinc-400 opacity-60 cursor-grabbing'
                              : 'border-zinc-300 dark:border-zinc-700 cursor-grab'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-zinc-400'
                        }`}
                      >
                        {/* カード右上 … メニュー or 並び替えバー */}
                        {isReorderingSection ? (
                          <div className="flex items-center justify-between gap-1 -mt-0.5 pb-1 border-b border-zinc-100 dark:border-zinc-800">
                            <button
                              type="button"
                              disabled={matIdx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMoveMaterialInSection(section, matIdx, matIdx - 1);
                              }}
                              aria-label={`${mat.name} を前へ移動`}
                              className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[11px] font-mono font-bold tabular-nums text-zinc-500 dark:text-zinc-400">
                              {matIdx + 1} / {section.materials.length}
                            </span>
                            <button
                              type="button"
                              disabled={matIdx === section.materials.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMoveMaterialInSection(section, matIdx, matIdx + 1);
                              }}
                              aria-label={`${mat.name} を後ろへ移動`}
                              className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex justify-end -mt-1 -mr-1">
                            <button
                              type="button"
                              aria-label={`${mat.name} のメニュー`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenHeaderMenu(false);
                                setOpenCardMenuKey((prev) =>
                                  prev === cardMenuKey ? null : cardMenuKey
                                );
                              }}
                              className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </div>
                        )}

                        {!isReorderingSection && isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-2 top-10 z-20 w-48 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => openEntryForMaterial(mat)}
                              className="w-full min-h-[38px] px-3 py-1.5 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              <span>学習を記録する</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenCardMenuKey(null);
                                setMembershipTargetMaterial(mat);
                              }}
                              className="w-full min-h-[38px] px-3 py-1.5 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                            >
                              <Bookmark className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              <span>所属カテゴリを編集</span>
                            </button>
                            {canUserDeleteMaterial(mat, currentUser) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCardMenuKey(null);
                                  setConfirmDeleteMaterial(mat);
                                }}
                                className="w-full min-h-[38px] px-3 py-1.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>教材を削除</span>
                              </button>
                            ) : isTeacherManagedMaterial(mat) ? (
                              <div className="px-3 py-1.5 mt-1 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center gap-1.5">
                                <Lock className="w-3 h-3 shrink-0" />
                                <span>標準教材（削除不可）</span>
                              </div>
                            ) : null}
                          </div>
                        )}

                        {/* 表紙サムネイル */}
                        <div className="py-1">
                          <MaterialCover material={mat} subject={sub} size="md" />
                        </div>

                        {/* 教材名 ＋ 控えめな所属サブテキスト */}
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                            {mat.name}
                          </div>
                          {secondaryLabel && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {secondaryLabel}
                            </div>
                          )}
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

      {/* 下部中央「教材を追加」ボタン */}
      <div className="pt-4 flex justify-center">
        <button
          type="button"
          onClick={handleOpenAddMaterial}
          className="min-h-[44px] px-6 py-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 text-sm font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <BookPlus className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
          <span>教材を追加</span>
        </button>
      </div>

      {/* 全画面学習記録シート */}
      {isSheetVisible && activeEntryMaterial && (
        <RecordEntrySheet
          material={activeEntryMaterial}
          draft={recordDraft}
          onChangeDraft={setRecordDraft}
          sourceTaskTitle={entrySourceTaskTitle}
          onRequestChangeMaterial={() => setIsChangingMaterial(true)}
          onClose={() => {
            setIsChangingMaterial(false);
            setActiveEntryMaterialId(null);
            setEntrySourceTaskTitle('');
          }}
          onSaved={(msg) => {
            setIsChangingMaterial(false);
            setActiveEntryMaterialId(null);
            setEntrySourceTaskTitle('');
            setRecordDraft(buildDefaultDraft(''));
            showBanner(msg);
          }}
        />
      )}

      {/* 補助モーダル群 */}
      <MaterialCategoryMembershipModal
        isOpen={Boolean(membershipTargetMaterial)}
        material={membershipTargetMaterial}
        subject={
          membershipTargetMaterial
            ? subjectMap.get(membershipTargetMaterial.subjectId)
            : undefined
        }
        userCategories={userCategories}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setMembershipTargetMaterial(null)}
        onSaveMembership={async (matId, catIds) => {
          await setMaterialCategoriesForMaterial(matId, catIds);
          showBanner('所属カテゴリを更新しました。');
        }}
        onQuickCreateCategory={async (name, color, matId) => {
          return createUserCategory({ name, color, materialIds: [matId] });
        }}
      />

      <ManageCategoriesModal
        isOpen={isManageCategoriesOpen}
        userCategories={userCategories}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setIsManageCategoriesOpen(false)}
        onCreateCategory={createUserCategory}
        onUpdateCategory={updateUserCategory}
        onDeleteCategory={deleteUserCategory}
        onReorderCategory={reorderUserCategory}
      />

      <AddMaterialModal
        isOpen={isAddMaterialOpen}
        subjects={subjects}
        materials={visibleMaterials}
        userCategories={userCategories}
        defaultSubjectId={defaultAddSubjectId}
        defaultCategoryIds={addMaterialDefaultCategoryIds}
        accentColor={accentColor}
        accentForeground={accentForeground}
        onClose={() => setIsAddMaterialOpen(false)}
        onAddMaterial={handleCreateMaterial}
      />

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
          showBanner('カテゴリの教材一覧を更新しました。');
        }}
      />
    </div>
  );
};
