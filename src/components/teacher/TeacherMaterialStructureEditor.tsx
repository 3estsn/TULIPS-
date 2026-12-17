/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  MATERIAL_PRESET_DEFINITIONS,
  Material,
  MaterialCategory,
  MaterialPresetId,
  formatMaterialPresetsSummary,
  getMaterialCategory,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import { BarcodeBookScanner, BookLookupResult } from '../common/BarcodeBookScanner.tsx';
import { MaterialCoverPicker } from '../common/MaterialCoverPicker.tsx';
import { MaterialCover } from '../student/record/MaterialCover.tsx';
import { TeacherMaterialPresetsView } from './TeacherMaterialPresetsView.tsx';

interface TeacherMaterialStructureEditorProps {
  onReturnToTasks?: () => void;
}

type CategoryFilterOption = 'all' | 'workbook' | 'textbook';

export const TeacherMaterialStructureEditor: React.FC<
  TeacherMaterialStructureEditorProps
> = ({ onReturnToTasks }) => {
  const {
    currentUser,
    materials,
    materialPresets,
    hasSavedMaterialPresets,
    saveMaterialPreset,
    initializeAllMaterialPresetsFromCurrent,
    subjects,
    accentColor,
    accentForeground,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    deleteMaterials,
    materialEditorIntent,
    setMaterialEditorIntent,
    setActiveTab,
  } = useApp();

  // 教員・学校管理対象の教材のみ抽出（生徒が個人追加した私物教材は除外）
  const masterMaterials = useMemo(
    () => materials.filter((m) => m.createdByRole !== 'student'),
    [materials]
  );

  // メインビュー切替（教材一覧 / プリセット）
  const [activeMainView, setActiveMainView] = useState<'list' | 'presets'>('list');
  const [presetInitialTargetId, setPresetInitialTargetId] = useState<MaterialPresetId | null>(null);
  const [isPresetViewDirty, setIsPresetViewDirty] = useState<boolean>(false);
  const [pendingPresetExit, setPendingPresetExit] = useState<
    'list' | 'return_to_tasks' | null
  >(null);

  // 絞り込み
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [selectedPresetFilter, setSelectedPresetFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterOption>('all');

  // 一括選択・削除
  const [selectedDeleteIds, setSelectedDeleteIds] = useState<Set<string>>(() => new Set());
  const [isConfirmingBulkDelete, setIsConfirmingBulkDelete] = useState<boolean>(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState<boolean>(false);
  const selectAllDesktopRef = useRef<HTMLInputElement | null>(null);
  const selectAllMobileRef = useRef<HTMLInputElement | null>(null);

  // 選択中教材 & スライド編集パネル
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const handledIntentRef = useRef<string | null>(null);

  // 編集ドラフト
  const [bookTitle, setBookTitle] = useState<string>('');
  const [bookSubjectId, setBookSubjectId] = useState<string>('math');
  const [bookCategory, setBookCategory] = useState<MaterialCategory>('workbook');
  const [bookImageUrl, setBookImageUrl] = useState<string | undefined>(undefined);
  const [bookIsbn, setBookIsbn] = useState<string>('');
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // 通知・確認
  const [feedbackSuccess, setFeedbackSuccess] = useState<string>('');
  const [showAssignPresetLink, setShowAssignPresetLink] = useState<boolean>(false);
  const [feedbackWarning, setFeedbackWarning] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingSwitchAction, setPendingSwitchAction] = useState<
    | { type: 'select_material'; material: Material }
    | { type: 'return_to_tasks' }
    | { type: 'close_drawer' }
    | { type: 'open_create_modal' }
    | { type: 'switch_to_presets'; presetId?: MaterialPresetId }
    | null
  >(null);

  // 新規教材モーダル
  const [isCreatingModalOpen, setIsCreatingModalOpen] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newSubjectId, setNewSubjectId] = useState<string>('math');
  const [newCategory, setNewCategory] = useState<MaterialCategory>('workbook');
  const [newImageUrl, setNewImageUrl] = useState<string | undefined>(undefined);
  const [newIsbn, setNewIsbn] = useState<string>('');
  const [hasResolvedCreateBook, setHasResolvedCreateBook] = useState<boolean>(false);
  const [isCreatingSubmitting, setIsCreatingSubmitting] = useState<boolean>(false);
  const [createErrorMsg, setCreateErrorMsg] = useState<string>('');
  const newNameInputRef = useRef<HTMLInputElement | null>(null);

  const selectedMaterial = useMemo(
    () => masterMaterials.find((m) => m.id === selectedMaterialId) || null,
    [masterMaterials, selectedMaterialId]
  );

  // 教材データをドラフトへ読み込み
  const loadMaterialIntoDraft = React.useCallback((mat: Material) => {
    setSelectedMaterialId(mat.id);
    setBookTitle(mat.name || '');
    setBookSubjectId(mat.subjectId || 'math');
    setBookCategory(getMaterialCategory(mat));
    setBookImageUrl(mat.imageUrl || undefined);
    setBookIsbn(mat.isbn || '');
    setIsDirty(false);
    setConfirmDeleteId(null);
    setFeedbackWarning('');
    setPendingSwitchAction(null);
  }, []);

  // 外部遷移インテント処理（通常マウント時は一覧テーブルのまま開く）
  useEffect(() => {
    if (materialEditorIntent?.initialView === 'presets') {
      setActiveMainView('presets');
      if (materialEditorIntent.presetId) {
        setPresetInitialTargetId(materialEditorIntent.presetId);
      }
      setMaterialEditorIntent(null);
      return;
    }
    const intentId = materialEditorIntent?.materialId || null;
    if (!intentId) {
      handledIntentRef.current = null;
      return;
    }
    if (handledIntentRef.current === intentId) return;
    const target = masterMaterials.find((m) => m.id === intentId);
    if (target) {
      handledIntentRef.current = target.id;
      setActiveMainView('list');
      loadMaterialIntoDraft(target);
      setIsDrawerOpen(true);
    }
  }, [materialEditorIntent, masterMaterials, loadMaterialIntoDraft, setMaterialEditorIntent]);

  // 削除などで存在しなくなった教材IDを編集パネル・一括選択状態から除外
  useEffect(() => {
    const validIds = new Set(masterMaterials.map((m) => m.id));
    if (selectedMaterialId && !validIds.has(selectedMaterialId)) {
      setIsDrawerOpen(false);
      setSelectedMaterialId(null);
      setIsDirty(false);
      setConfirmDeleteId(null);
      setPendingSwitchAction(null);
    }
    setSelectedDeleteIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [masterMaterials, selectedMaterialId]);

  useEffect(() => {
    if (selectedDeleteIds.size === 0 && isConfirmingBulkDelete) {
      setIsConfirmingBulkDelete(false);
    }
  }, [selectedDeleteIds.size, isConfirmingBulkDelete]);

  // 所属プリセット要約のメモ化マップ
  const presetSummaryMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof formatMaterialPresetsSummary>>();
    for (const m of masterMaterials) {
      map.set(m.id, formatMaterialPresetsSummary(m.id, materialPresets));
    }
    return map;
  }, [masterMaterials, materialPresets]);

  // サマリー集計
  const summaryCounts = useMemo(() => {
    const total = masterMaterials.length;
    const workbooks = masterMaterials.filter((m) => isPracticeMaterial(m)).length;
    const textbooks = total - workbooks;
    const unassigned = masterMaterials.filter(
      (m) => presetSummaryMap.get(m.id)?.isUnassigned
    ).length;
    return { total, workbooks, textbooks, unassigned };
  }, [masterMaterials, presetSummaryMap]);

  // 絞り込みリスト
  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterMaterials.filter((m) => {
      if (selectedSubjectFilter !== 'all' && m.subjectId !== selectedSubjectFilter) {
        return false;
      }
      if (selectedPresetFilter !== 'all') {
        const summary = presetSummaryMap.get(m.id);
        if (selectedPresetFilter === 'unassigned') {
          if (!summary?.isUnassigned) return false;
        } else if (!summary?.defs.some((d) => d.id === selectedPresetFilter)) {
          return false;
        }
      }
      const cat = getMaterialCategory(m);
      if (categoryFilter === 'workbook' && cat !== 'workbook') return false;
      if (categoryFilter === 'textbook' && cat !== 'textbook') return false;

      if (q) {
        const subName = subjects.find((s) => s.id === m.subjectId)?.name || '';
        const isbn = m.isbn || '';
        if (!`${m.name} ${subName} ${isbn}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [
    masterMaterials,
    subjects,
    presetSummaryMap,
    searchQuery,
    selectedSubjectFilter,
    selectedPresetFilter,
    categoryFilter,
  ]);

  // 表示中の選択状況（ヘッダー全選択チェックボックス用）
  const selectedVisibleCount = useMemo(
    () => filteredMaterials.filter((m) => selectedDeleteIds.has(m.id)).length,
    [filteredMaterials, selectedDeleteIds]
  );
  const allVisibleSelected =
    filteredMaterials.length > 0 && selectedVisibleCount === filteredMaterials.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllDesktopRef.current) {
      selectAllDesktopRef.current.indeterminate = someVisibleSelected;
    }
    if (selectAllMobileRef.current) {
      selectAllMobileRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected, filteredMaterials.length]);

  const handleToggleSelectOne = (matId: string) => {
    if (isBulkDeleting) return;
    setSelectedDeleteIds((prev) => {
      const next = new Set(prev);
      if (next.has(matId)) {
        next.delete(matId);
      } else {
        next.add(matId);
      }
      return next;
    });
    setIsConfirmingBulkDelete(false);
  };

  const handleToggleSelectAllVisible = () => {
    if (isBulkDeleting || filteredMaterials.length === 0) return;
    setSelectedDeleteIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filteredMaterials.forEach((m) => next.delete(m.id));
      } else {
        filteredMaterials.forEach((m) => next.add(m.id));
      }
      return next;
    });
    setIsConfirmingBulkDelete(false);
  };

  const handleClearSelection = () => {
    if (isBulkDeleting) return;
    setSelectedDeleteIds(new Set());
    setIsConfirmingBulkDelete(false);
  };

  const handleExecuteBulkDelete = async () => {
    const targetIds = Array.from(selectedDeleteIds);
    if (targetIds.length === 0 || isBulkDeleting) return;
    setIsBulkDeleting(true);
    setFeedbackWarning('');
    setShowAssignPresetLink(false);
    try {
      const deletedCount = await deleteMaterials(targetIds);
      const targetSet = new Set(targetIds);
      if (selectedMaterialId && targetSet.has(selectedMaterialId)) {
        setIsDrawerOpen(false);
        setSelectedMaterialId(null);
        setIsDirty(false);
        setConfirmDeleteId(null);
        setPendingSwitchAction(null);
      }
      setSelectedDeleteIds(new Set());
      setIsConfirmingBulkDelete(false);
      if (deletedCount === targetIds.length) {
        setFeedbackSuccess(`${deletedCount}件の教材を削除しました`);
        setTimeout(() => setFeedbackSuccess(''), 4000);
      } else if (deletedCount > 0) {
        setFeedbackSuccess(`${deletedCount}件の教材を削除しました`);
        setFeedbackWarning(
          `${targetIds.length - deletedCount}件の教材は削除できませんでした。通信状況をご確認ください。`
        );
      } else {
        setFeedbackWarning('選択した教材の削除に失敗しました。通信状況をご確認ください。');
      }
    } catch (err) {
      console.error(err);
      setFeedbackWarning('教材の一括削除中にエラーが発生しました。');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSubjectFilter !== 'all' ||
    selectedPresetFilter !== 'all' ||
    categoryFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSubjectFilter('all');
    setSelectedPresetFilter('all');
    setCategoryFilter('all');
  };

  // 課題配信へ戻る
  const executeReturnToTasks = React.useCallback(() => {
    setIsDrawerOpen(false);
    setMaterialEditorIntent(null);
    setPendingSwitchAction(null);
    if (onReturnToTasks) {
      onReturnToTasks();
    } else {
      setActiveTab('teacher_tasks');
    }
  }, [onReturnToTasks, setActiveTab, setMaterialEditorIntent]);

  const closeDrawerImmediately = React.useCallback(() => {
    setIsDrawerOpen(false);
    setIsDirty(false);
    setConfirmDeleteId(null);
    setFeedbackWarning('');
    setPendingSwitchAction(null);
  }, []);

  const handleRequestCloseDrawer = React.useCallback(() => {
    if (isDrawerOpen && isDirty) {
      setPendingSwitchAction({ type: 'close_drawer' });
      return;
    }
    closeDrawerImmediately();
  }, [isDrawerOpen, isDirty, closeDrawerImmediately]);

  const handleRequestReturnToTasks = () => {
    if (activeMainView === 'presets' && isPresetViewDirty) {
      setPendingPresetExit('return_to_tasks');
      return;
    }
    if (isDrawerOpen && isDirty) {
      setPendingSwitchAction({ type: 'return_to_tasks' });
      return;
    }
    executeReturnToTasks();
  };

  const openPresetsViewImmediately = React.useCallback(
    (presetId?: MaterialPresetId) => {
      closeDrawerImmediately();
      setIsConfirmingBulkDelete(false);
      setFeedbackSuccess('');
      setShowAssignPresetLink(false);
      setPendingPresetExit(null);
      setPresetInitialTargetId(presetId || null);
      setActiveMainView('presets');
    },
    [closeDrawerImmediately]
  );

  const handleSwitchMainView = (nextView: 'list' | 'presets', presetId?: MaterialPresetId) => {
    if (nextView === activeMainView && !presetId) return;
    if (nextView === 'presets') {
      if (isDrawerOpen && isDirty) {
        setPendingSwitchAction({ type: 'switch_to_presets', presetId });
        return;
      }
      openPresetsViewImmediately(presetId);
      return;
    }
    if (activeMainView === 'presets' && isPresetViewDirty) {
      setPendingPresetExit('list');
      return;
    }
    setPendingPresetExit(null);
    setActiveMainView('list');
  };

  const handleSelectMaterial = (mat: Material) => {
    if (isDrawerOpen && mat.id === selectedMaterialId) {
      return;
    }
    if (isDrawerOpen && isDirty) {
      setPendingSwitchAction({ type: 'select_material', material: mat });
      return;
    }
    setFeedbackSuccess('');
    setShowAssignPresetLink(false);
    loadMaterialIntoDraft(mat);
    setIsDrawerOpen(true);
  };

  // パネル内の前へ / 次へナビゲーション
  const navList = useMemo(() => {
    if (selectedMaterialId && filteredMaterials.some((m) => m.id === selectedMaterialId)) {
      return filteredMaterials;
    }
    return masterMaterials;
  }, [filteredMaterials, masterMaterials, selectedMaterialId]);

  const currentNavIndex = useMemo(() => {
    if (!selectedMaterialId) return -1;
    return navList.findIndex((m) => m.id === selectedMaterialId);
  }, [navList, selectedMaterialId]);

  const handleSelectPrevMaterial = () => {
    if (currentNavIndex > 0) {
      handleSelectMaterial(navList[currentNavIndex - 1]);
    }
  };

  const handleSelectNextMaterial = () => {
    if (currentNavIndex >= 0 && currentNavIndex < navList.length - 1) {
      handleSelectMaterial(navList[currentNavIndex + 1]);
    }
  };

  // Escapeキー & 新規作成モーダル時の背景スクロール制御
  useEffect(() => {
    if (!isDrawerOpen && !isCreatingModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCreatingModalOpen) {
        if (!isCreatingSubmitting) setIsCreatingModalOpen(false);
        return;
      }
      if (isDrawerOpen) {
        handleRequestCloseDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, isCreatingModalOpen, isCreatingSubmitting, handleRequestCloseDrawer]);

  useEffect(() => {
    if (!isCreatingModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isCreatingModalOpen]);

  // 新規作成モーダル
  const openCreateModalImmediately = () => {
    setNewName('');
    setNewSubjectId(
      selectedSubjectFilter !== 'all'
        ? selectedSubjectFilter
        : subjects[0]?.id || 'math'
    );
    setNewCategory(categoryFilter === 'textbook' ? 'textbook' : 'workbook');
    setNewImageUrl(undefined);
    setNewIsbn('');
    setHasResolvedCreateBook(false);
    setCreateErrorMsg('');
    setIsCreatingModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    if (activeMainView === 'list' && isDrawerOpen && isDirty) {
      setPendingSwitchAction({ type: 'open_create_modal' });
      return;
    }
    openCreateModalImmediately();
  };

  // 保存
  const saveCurrentDraft = async (): Promise<boolean> => {
    if (!selectedMaterial) return false;
    if (!bookTitle.trim()) {
      setFeedbackWarning('教材名を入力してください。');
      return false;
    }
    setIsSaving(true);
    setFeedbackWarning('');
    try {
      await updateMaterial(selectedMaterial.id, {
        name: bookTitle.trim(),
        subjectId: bookSubjectId,
        isDefault: true,
        materialCategory: bookCategory,
        createdByUserId: selectedMaterial.createdByUserId || currentUser?.id,
        createdByRole:
          selectedMaterial.createdByRole ||
          (currentUser?.role === 'system' ? 'system' : 'teacher'),
        imageUrl: bookImageUrl || '',
        isbn: bookIsbn.trim(),
        ...(selectedMaterial.targetGrades !== undefined
          ? { targetGrades: selectedMaterial.targetGrades }
          : {}),
        ...(selectedMaterial.targetTracks !== undefined
          ? { targetTracks: selectedMaterial.targetTracks }
          : {}),
        ...(selectedMaterial.targetElectiveSubjects !== undefined
          ? { targetElectiveSubjects: selectedMaterial.targetElectiveSubjects }
          : {}),
      });
      setIsDirty(false);
      setShowAssignPresetLink(false);
      setFeedbackSuccess(`『${bookTitle.trim()}』の教材情報を保存しました`);
      setTimeout(() => setFeedbackSuccess(''), 4000);
      return true;
    } catch (err) {
      console.error(err);
      setFeedbackWarning('保存中にエラーが発生しました。接続状態を確認してください。');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndContinueSwitch = async () => {
    const action = pendingSwitchAction;
    const ok = await saveCurrentDraft();
    if (!ok || !action) return;
    if (action.type === 'select_material') {
      loadMaterialIntoDraft(action.material);
      setIsDrawerOpen(true);
    } else if (action.type === 'return_to_tasks') {
      executeReturnToTasks();
    } else if (action.type === 'close_drawer') {
      closeDrawerImmediately();
    } else if (action.type === 'open_create_modal') {
      closeDrawerImmediately();
      openCreateModalImmediately();
    } else if (action.type === 'switch_to_presets') {
      openPresetsViewImmediately(action.presetId);
    }
  };

  const handleDiscardAndContinueSwitch = () => {
    const action = pendingSwitchAction;
    if (!action) return;
    if (action.type === 'select_material') {
      loadMaterialIntoDraft(action.material);
      setIsDrawerOpen(true);
    } else if (action.type === 'return_to_tasks') {
      setIsDirty(false);
      executeReturnToTasks();
    } else if (action.type === 'close_drawer') {
      closeDrawerImmediately();
    } else if (action.type === 'open_create_modal') {
      closeDrawerImmediately();
      openCreateModalImmediately();
    } else if (action.type === 'switch_to_presets') {
      openPresetsViewImmediately(action.presetId);
    }
  };

  const handleRevertDraft = () => {
    if (!selectedMaterial) return;
    loadMaterialIntoDraft(selectedMaterial);
    setFeedbackSuccess('変更を保存前の状態に戻しました');
    setTimeout(() => setFeedbackSuccess(''), 3000);
  };

  const handleTeacherBookResolved = (book: BookLookupResult) => {
    const resolvedTitle = book.title || '';
    setNewName(resolvedTitle);
    setNewImageUrl(book.imageUrl || undefined);
    setNewIsbn(book.isbn || '');
    setHasResolvedCreateBook(true);
    setCreateErrorMsg('');
    if (
      resolvedTitle.includes('教科書') &&
      !resolvedTitle.includes('問題集') &&
      !resolvedTitle.includes('ワーク') &&
      !resolvedTitle.includes('演習') &&
      !resolvedTitle.includes('プリント')
    ) {
      setNewCategory('textbook');
    }
  };

  const handleTeacherBookCleared = () => {
    setNewName('');
    setNewImageUrl(undefined);
    setNewIsbn('');
    setHasResolvedCreateBook(false);
    setCreateErrorMsg('');
  };

  const handleTeacherBookNotFound = (attemptedIsbn?: string) => {
    if (attemptedIsbn && /^97[89]\d{10}$/.test(attemptedIsbn)) {
      setNewIsbn(attemptedIsbn);
    } else {
      setNewIsbn('');
    }
    setNewImageUrl(undefined);
    setHasResolvedCreateBook(false);
    setTimeout(() => {
      newNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      newNameInputRef.current?.focus();
    }, 60);
  };

  const handleCreateMaterialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingSubmitting) return;
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setCreateErrorMsg('教材名を入力してください。');
      newNameInputRef.current?.focus();
      return;
    }
    const resolvedSubjectId = newSubjectId || subjects[0]?.id || 'math';
    setCreateErrorMsg('');
    setIsCreatingSubmitting(true);
    try {
      const created = await addMaterial({
        name: trimmedName,
        subjectId: resolvedSubjectId,
        isDefault: true,
        materialCategory: newCategory,
        targetGrades: [],
        targetTracks: [],
        targetElectiveSubjects: [],
        createdByUserId: currentUser?.id,
        createdByRole: currentUser?.role === 'system' ? 'system' : 'teacher',
        ...(newImageUrl ? { imageUrl: newImageUrl } : {}),
        ...(newIsbn ? { isbn: newIsbn } : {}),
      });

      setIsCreatingModalOpen(false);
      setFeedbackSuccess(
        `新規教材『${created.name}』を登録しました。プリセットに割り当てると生徒へ自動表示されます。`
      );
      setShowAssignPresetLink(true);
      if (activeMainView === 'list') {
        loadMaterialIntoDraft(created);
        setIsDrawerOpen(true);
      }
    } catch (err) {
      console.error(err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : '新規教材の登録中にエラーが発生しました。';
      setCreateErrorMsg(msg);
      setFeedbackWarning(msg);
    } finally {
      setIsCreatingSubmitting(false);
    }
  };

  const handleConfirmDeleteSelected = async (matId: string) => {
    const ok = await deleteMaterial(matId);
    setConfirmDeleteId(null);
    if (ok) {
      setIsDirty(false);
      setPendingSwitchAction(null);
      setIsDrawerOpen(false);
      setSelectedMaterialId(null);
      setShowAssignPresetLink(false);
      setFeedbackSuccess('教材を削除しました');
      setTimeout(() => setFeedbackSuccess(''), 3500);
    } else {
      setFeedbackWarning('教材の削除に失敗しました。通信状況をご確認ください。');
    }
  };

  const showReturnToTasksBtn =
    Boolean(onReturnToTasks) || materialEditorIntent?.returnToTab === 'teacher_tasks';

  const activeSubjectName =
    subjects.find((s) => s.id === bookSubjectId)?.name || 'その他';
  const activeSubjectColor =
    subjects.find((s) => s.id === bookSubjectId)?.color || accentColor;

  const selectedMaterialPresetSummary = useMemo(
    () =>
      selectedMaterial
        ? presetSummaryMap.get(selectedMaterial.id) ||
          formatMaterialPresetsSummary(selectedMaterial.id, materialPresets)
        : null,
    [selectedMaterial, presetSummaryMap, materialPresets]
  );

  const renderUnsavedGuardBanner = () => {
    if (!pendingSwitchAction) return null;
    const isClose = pendingSwitchAction.type === 'close_drawer';
    const isCreate = pendingSwitchAction.type === 'open_create_modal';
    const saveLabel = isClose ? '保存して閉じる' : isCreate ? '保存して新規登録' : '保存して移動';
    const discardLabel = isClose ? '破棄して閉じる' : isCreate ? '破棄して新規登録' : '破棄して移動';
    const promptText = isClose
      ? `『${bookTitle || selectedMaterial?.name}』の変更を保存してから閉じますか？`
      : isCreate
      ? `『${bookTitle || selectedMaterial?.name}』の変更を保存してから新規登録を開きますか？`
      : `『${bookTitle || selectedMaterial?.name}』の変更を保存してから移動しますか？`;

    return (
      <div className="px-3.5 py-2.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start space-x-2 text-xs text-amber-900 dark:text-amber-100 min-w-0">
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-bold">未保存の変更があります</div>
            <div className="text-[11px] opacity-90 mt-0.5 break-words">{promptText}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSaveAndContinueSwitch}
            className="px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {saveLabel}
          </button>
          <button
            type="button"
            onClick={handleDiscardAndContinueSwitch}
            className="px-2.5 py-1.5 rounded-md border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 bg-white dark:bg-zinc-900 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap shrink-0"
          >
            {discardLabel}
          </button>
          <button
            type="button"
            onClick={() => setPendingSwitchAction(null)}
            className="px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            編集を続ける
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 text-xs sm:text-sm pb-20 lg:pb-6">
      {/* 1行トップヘッダー */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            教材管理
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
            <span>全 {summaryCounts.total}冊</span>
            <span aria-hidden="true">·</span>
            <span>演習 {summaryCounts.workbooks}</span>
            <span aria-hidden="true">·</span>
            <span>教科書 {summaryCounts.textbooks}</span>
            <span aria-hidden="true">·</span>
            <span>未割当 {summaryCounts.unassigned}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showReturnToTasksBtn && (
            <button
              type="button"
              onClick={handleRequestReturnToTasks}
              className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>課題配信へ戻る</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md text-xs font-bold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新規教材を登録</span>
          </button>
        </div>
      </div>

      {/* ビュー切替タブ（教材一覧 / プリセット） */}
      <div className="flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => handleSwitchMainView('list')}
          aria-current={activeMainView === 'list' ? 'page' : undefined}
          className={`px-3.5 py-2 -mb-px border-b-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeMainView === 'list'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100'
              : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          教材一覧
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMainView('presets')}
          aria-current={activeMainView === 'presets' ? 'page' : undefined}
          className={`px-3.5 py-2 -mb-px border-b-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            activeMainView === 'presets'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100'
              : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <span>プリセット</span>
          {!hasSavedMaterialPresets && (
            <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
              · 未確定
            </span>
          )}
        </button>
      </div>

      {/* 通知バナー（編集パネルが閉じているとき） */}
      {!isDrawerOpen && feedbackSuccess && (
        <div className="px-3.5 py-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center space-x-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="break-words">{feedbackSuccess}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {showAssignPresetLink && activeMainView === 'list' && (
              <button
                type="button"
                onClick={() => handleSwitchMainView('presets')}
                className="inline-flex items-center gap-1 font-bold underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>プリセットに割り当てる</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFeedbackSuccess('');
                setShowAssignPresetLink(false);
              }}
              className="text-emerald-700/60 hover:text-emerald-900 dark:text-emerald-300/60 dark:hover:text-emerald-100 cursor-pointer"
              aria-label="通知を閉じる"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {!isDrawerOpen && feedbackWarning && (
        <div className="px-3.5 py-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{feedbackWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackWarning('')}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            aria-label="警告を閉じる"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* プリセット編集の未保存離脱確認バナー */}
      {pendingPresetExit && activeMainView === 'presets' && (
        <div className="px-3.5 py-2.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-start space-x-2 text-xs text-amber-900 dark:text-amber-100 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">プリセットに未保存の変更があります</div>
              <div className="text-[11px] opacity-90 mt-0.5">
                変更を破棄して移動しますか？保存する場合は下の「変更を保存」を押してください。
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const target = pendingPresetExit;
                setPendingPresetExit(null);
                setIsPresetViewDirty(false);
                if (target === 'list') {
                  setActiveMainView('list');
                } else if (target === 'return_to_tasks') {
                  executeReturnToTasks();
                }
              }}
              className="px-2.5 py-1.5 rounded-md border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 bg-white dark:bg-zinc-900 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              破棄して移動
            </button>
            <button
              type="button"
              onClick={() => setPendingPresetExit(null)}
              className="px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              編集を続ける
            </button>
          </div>
        </div>
      )}

      {!isDrawerOpen && activeMainView === 'list' && renderUnsavedGuardBanner()}

      {activeMainView === 'presets' ? (
        <TeacherMaterialPresetsView
          masterMaterials={masterMaterials}
          subjects={subjects}
          presets={materialPresets}
          hasSavedPresets={hasSavedMaterialPresets}
          accentColor={accentColor}
          accentForeground={accentForeground}
          initialPresetId={presetInitialTargetId}
          onSavePreset={saveMaterialPreset}
          onInitializeAllPresets={initializeAllMaterialPresetsFromCurrent}
          onDirtyChange={setIsPresetViewDirty}
          onRequestCreateMaterial={handleOpenCreateModal}
        />
      ) : (
        /* 全幅単一エレベーション・テーブルビュー */
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
          {/* 水平1行フィルタバー */}
          <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900 flex flex-wrap xl:flex-nowrap items-center gap-2">
            {/* 検索 */}
            <div className="relative flex-1 min-w-[200px] w-full sm:w-auto">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="教材名・教科・ISBNで検索..."
                className="w-full pl-8 pr-7 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden focus:border-zinc-400 dark:focus:border-zinc-500"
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

            {/* 教科セレクト */}
            <select
              aria-label="教科で絞り込み"
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium shrink-0 cursor-pointer"
            >
              <option value="all">全教科</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {/* 所属プリセットセレクト */}
            <select
              aria-label="所属プリセットで絞り込み"
              value={selectedPresetFilter}
              onChange={(e) => setSelectedPresetFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium shrink-0 cursor-pointer max-w-[190px]"
            >
              <option value="all">全プリセット</option>
              <option value="unassigned">未割当のみ</option>
              {(
                [
                  { grade: 'all', label: '全学年' },
                  { grade: 1, label: '1年' },
                  { grade: 2, label: '2年' },
                  { grade: 3, label: '3年' },
                ] as const
              ).map((grp) => (
                <optgroup key={String(grp.grade)} label={grp.label}>
                  {MATERIAL_PRESET_DEFINITIONS.filter((d) => d.grade === grp.grade).map((def) => (
                    <option key={def.id} value={def.id}>
                      {def.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {/* 種別セレクト */}
            <select
              aria-label="種別で絞り込み"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilterOption)}
              className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium shrink-0 cursor-pointer"
            >
              <option value="all">全種別</option>
              <option value="workbook">演習教材のみ</option>
              <option value="textbook">教科書のみ</option>
            </select>

            {/* 件数・リセット */}
            <div className="flex items-center gap-2 ml-auto shrink-0 pl-1">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                {filteredMaterials.length}件
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  リセット
                </button>
              )}
            </div>
          </div>

          {/* 一括選択アクションバー */}
          {selectedDeleteIds.size > 0 && (
            <div
              role="region"
              aria-label="選択中の教材操作"
              className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/70 flex flex-wrap items-center justify-between gap-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="font-bold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums whitespace-nowrap">
                  {selectedDeleteIds.size}件選択中
                </span>
                {selectedDeleteIds.size > selectedVisibleCount && (
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    （絞り込み外 {selectedDeleteIds.size - selectedVisibleCount}件を含む）
                  </span>
                )}
                <button
                  type="button"
                  disabled={isBulkDeleting}
                  onClick={handleClearSelection}
                  className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  選択を解除
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
                {isConfirmingBulkDelete ? (
                  <>
                    <span className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                      選択した{selectedDeleteIds.size}件を削除しますか？（プリセットからも除外されます）
                    </span>
                    <button
                      type="button"
                      disabled={isBulkDeleting}
                      onClick={() => void handleExecuteBulkDelete()}
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {isBulkDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isBulkDeleting ? '削除中...' : `${selectedDeleteIds.size}件を削除する`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isBulkDeleting}
                      onClick={() => setIsConfirmingBulkDelete(false)}
                      className="min-h-[34px] px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                    >
                      キャンセル
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isBulkDeleting}
                    onClick={() => setIsConfirmingBulkDelete(true)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-md border border-rose-300 dark:border-rose-700 bg-white dark:bg-zinc-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>選択した教材を削除</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* コンテンツ本体：空状態 / デスクトップテーブル / モバイルリスト */}
          {masterMaterials.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-3">
              <Layers className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
                  登録された教材がまだありません
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  バーコード読取または手入力で教材を追加すると、生徒の画面へ配信できます。
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md text-xs font-bold cursor-pointer hover:opacity-95 whitespace-nowrap"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新規教材を登録</span>
              </button>
            </div>
          ) : filteredMaterials.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2.5">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                条件に一致する教材がありません。
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
              >
                絞り込みを解除
              </button>
            </div>
          ) : (
            <>
              {/* デスクトップ：コンパクト全幅テーブル */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      <th scope="col" className="w-11 pl-3 pr-1 py-0">
                        <label className="w-9 h-9 flex items-center justify-center cursor-pointer">
                          <input
                            ref={selectAllDesktopRef}
                            type="checkbox"
                            checked={allVisibleSelected}
                            disabled={isBulkDeleting}
                            onChange={handleToggleSelectAllVisible}
                            aria-label="表示中の教材をすべて選択"
                            className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                          />
                        </label>
                      </th>
                      <th scope="col" className="py-2.5 pl-1 pr-3 font-semibold">
                        教材
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        教科
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        種別
                      </th>
                      <th scope="col" className="py-2.5 pl-3 pr-4 font-semibold whitespace-nowrap">
                        所属プリセット
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {filteredMaterials.map((mat) => {
                      const sub = subjects.find((s) => s.id === mat.subjectId);
                      const cat = getMaterialCategory(mat);
                      const presetSummary =
                        presetSummaryMap.get(mat.id) ||
                        formatMaterialPresetsSummary(mat.id, materialPresets);
                      const isActiveRow = isDrawerOpen && mat.id === selectedMaterialId;
                      const isChecked = selectedDeleteIds.has(mat.id);

                      return (
                        <tr
                          key={mat.id}
                          tabIndex={0}
                          role="button"
                          aria-label={`${mat.name}を編集`}
                          aria-selected={isChecked}
                          aria-current={isActiveRow ? 'true' : undefined}
                          onClick={() => handleSelectMaterial(mat)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectMaterial(mat);
                            }
                          }}
                          className={`transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                            isActiveRow
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : isChecked
                              ? 'bg-zinc-50 dark:bg-zinc-800/50'
                              : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                          }`}
                          style={isActiveRow ? { backgroundColor: `${accentColor}16` } : undefined}
                        >
                          <td
                            className="pl-3 pr-1 py-0"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <label className="w-9 h-12 flex items-center justify-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={isBulkDeleting}
                                onChange={() => handleToggleSelectOne(mat.id)}
                                aria-label={`${mat.name}を選択`}
                                className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                              />
                            </label>
                          </td>

                          <td className="py-2.5 pl-1 pr-3">
                            <div className="flex items-center gap-3 min-w-[200px] max-w-[460px]">
                              <MaterialCover material={mat} subject={sub} size="xs" />
                              <div className="min-w-0">
                                <div
                                  className={`text-[13px] text-zinc-900 dark:text-zinc-100 truncate ${
                                    isActiveRow ? 'font-bold' : 'font-semibold'
                                  }`}
                                >
                                  {mat.name}
                                </div>
                                {mat.isbn && (
                                  <div className="text-[10px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                                    {mat.isbn}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                              <span
                                className="w-2 h-2 rounded-[2px] shrink-0"
                                style={{ backgroundColor: sub?.color || '#71717a' }}
                                aria-hidden="true"
                              />
                              <span>{sub?.name || 'その他'}</span>
                            </span>
                          </td>

                          <td className="py-2.5 px-3 whitespace-nowrap text-xs text-zinc-600 dark:text-zinc-400">
                            {cat === 'workbook' ? '演習' : '教科書'}
                          </td>

                          <td
                            className={`py-2.5 pl-3 pr-4 text-xs max-w-[320px] ${
                              presetSummary.isUnassigned
                                ? 'text-zinc-400 dark:text-zinc-500'
                                : 'text-zinc-700 dark:text-zinc-300'
                            }`}
                            title={presetSummary.title}
                          >
                            <span className="block truncate">{presetSummary.text}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* モバイル：フラット分割リスト */}
              <div className="md:hidden">
                <div className="px-1.5 py-1 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-2 cursor-pointer select-none text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    <input
                      ref={selectAllMobileRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={isBulkDeleting}
                      onChange={handleToggleSelectAllVisible}
                      aria-label="表示中の教材をすべて選択"
                      className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                    />
                    <span className="font-mono tabular-nums">
                      表示中の {filteredMaterials.length}件をすべて選択
                    </span>
                  </label>
                </div>

                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredMaterials.map((mat) => {
                    const sub = subjects.find((s) => s.id === mat.subjectId);
                    const cat = getMaterialCategory(mat);
                    const presetSummary =
                      presetSummaryMap.get(mat.id) ||
                      formatMaterialPresetsSummary(mat.id, materialPresets);
                    const isActiveRow = isDrawerOpen && mat.id === selectedMaterialId;
                    const isChecked = selectedDeleteIds.has(mat.id);

                    return (
                      <div
                        key={mat.id}
                        className={`flex items-stretch transition-colors ${
                          isActiveRow
                            ? 'text-zinc-900 dark:text-zinc-100'
                            : isChecked
                            ? 'bg-zinc-50 dark:bg-zinc-800/50'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        }`}
                        style={isActiveRow ? { backgroundColor: `${accentColor}12` } : undefined}
                      >
                        <label
                          className="w-11 min-h-[44px] flex items-center justify-center shrink-0 cursor-pointer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isBulkDeleting}
                            onChange={() => handleToggleSelectOne(mat.id)}
                            aria-label={`${mat.name}を選択`}
                            className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSelectMaterial(mat)}
                          className="flex-1 min-w-0 text-left pl-1 pr-3.5 py-3 flex items-center gap-3 cursor-pointer"
                        >
                          <MaterialCover material={mat} subject={sub} size="xs" />
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {mat.name}
                            </div>
                            <div className="flex items-center gap-x-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <span
                                  className="w-1.5 h-1.5 rounded-[2px] shrink-0"
                                  style={{ backgroundColor: sub?.color || '#71717a' }}
                                  aria-hidden="true"
                                />
                                <span>{sub?.name || 'その他'}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">{cat === 'workbook' ? '演習' : '教科書'}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`truncate ${
                                  presetSummary.isUnassigned
                                    ? 'text-zinc-400 dark:text-zinc-500'
                                    : 'text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                {presetSummary.text}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 shrink-0" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* 右スライドオーバー編集ドロワー（md以上はモードレスで一覧に重ねて表示） */}
      {isDrawerOpen &&
        selectedMaterial &&
        createPortal(
          <div className="fixed inset-0 z-[900] flex justify-end text-xs sm:text-sm md:pointer-events-none">
            {/* 背景バックドロップ（md以上は非表示にし、一覧テーブルを直接選択可能に） */}
            <div
              className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-[1px] md:hidden"
              onClick={handleRequestCloseDrawer}
              aria-hidden="true"
            />

            {/* ドロワー本体 */}
            <div
              role="dialog"
              aria-labelledby="teacher-material-drawer-title"
              className="pointer-events-auto relative z-[901] w-full h-full bg-white dark:bg-zinc-900 border-l border-zinc-300 dark:border-zinc-700 md:shadow-[-8px_0_24px_-12px_rgba(0,0,0,0.14)] dark:md:shadow-[-8px_0_24px_-12px_rgba(0,0,0,0.55)] sm:max-w-[460px] xl:max-w-[540px] flex flex-col overflow-hidden"
            >
              {/* 固定ヘッダー */}
              <div className="shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                <div className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  {/* 左：前へ / 次へ ＋ 教材クイック切替 */}
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <div className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 overflow-hidden shrink-0">
                      <button
                        type="button"
                        disabled={currentNavIndex <= 0}
                        onClick={handleSelectPrevMaterial}
                        title="前の教材へ"
                        className="inline-flex items-center px-1.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
                        aria-label="前の教材へ"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
                      <button
                        type="button"
                        disabled={currentNavIndex < 0 || currentNavIndex >= navList.length - 1}
                        onClick={handleSelectNextMaterial}
                        title="次の教材へ"
                        className="inline-flex items-center px-1.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
                        aria-label="次の教材へ"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {navList.length > 0 && (
                      <select
                        aria-label="編集する教材を切り替え"
                        value={selectedMaterial.id}
                        onChange={(e) => {
                          const target = navList.find((m) => m.id === e.target.value);
                          if (target) handleSelectMaterial(target);
                        }}
                        className="min-w-[100px] max-w-[190px] xl:max-w-[230px] flex-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium truncate cursor-pointer focus:outline-hidden focus:border-zinc-400 dark:focus:border-zinc-500"
                      >
                        {navList.map((mat) => {
                          const subName = subjects.find((s) => s.id === mat.subjectId)?.name;
                          return (
                            <option key={mat.id} value={mat.id}>
                              {subName ? `${subName} · ${mat.name}` : mat.name}
                            </option>
                          );
                        })}
                      </select>
                    )}
                    {currentNavIndex >= 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
                        {currentNavIndex + 1}/{navList.length}
                      </span>
                    )}
                  </div>

                  {/* 右：状態・保存・閉じる */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[11px] font-semibold mr-0.5 whitespace-nowrap ${
                        isDirty
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {isDirty ? '未保存' : '保存済'}
                    </span>

                    {isDirty && (
                      <button
                        type="button"
                        onClick={handleRevertDraft}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>戻す</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isSaving || !bookTitle.trim() || (!isDirty && !showReturnToTasksBtn)}
                      onClick={saveCurrentDraft}
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-opacity cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 ${
                        showReturnToTasksBtn || !isDirty
                          ? 'border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                          : 'hover:opacity-95'
                      }`}
                      style={
                        !showReturnToTasksBtn && isDirty
                          ? { backgroundColor: accentColor, color: accentForeground }
                          : undefined
                      }
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>保存する</span>
                    </button>

                    {showReturnToTasksBtn && (
                      <button
                        type="button"
                        disabled={isSaving || !bookTitle.trim()}
                        onClick={async () => {
                          const ok = isDirty ? await saveCurrentDraft() : true;
                          if (ok) executeReturnToTasks();
                        }}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-bold hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        style={{ backgroundColor: accentColor, color: accentForeground }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>保存して課題配信へ戻る</span>
                      </button>
                    )}

                    <span
                      className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-0.5"
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      onClick={handleRequestCloseDrawer}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors shrink-0"
                      aria-label="編集パネルを閉じる"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* ドロワー内インライン通知・未保存ガード */}
                {(feedbackSuccess || feedbackWarning || pendingSwitchAction) && (
                  <div className="px-4 sm:px-5 pb-3 space-y-2">
                    {feedbackSuccess && (
                      <div className="px-3 py-2 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                        <div className="flex items-center space-x-2 min-w-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="break-words">{feedbackSuccess}</span>
                        </div>
                        {showAssignPresetLink && (
                          <button
                            type="button"
                            onClick={() => handleSwitchMainView('presets')}
                            className="inline-flex items-center gap-1 font-bold underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0 ml-auto"
                          >
                            <span>プリセットに割り当てる</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                    {feedbackWarning && (
                      <div className="px-3 py-2 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 text-xs font-medium">
                        <div className="flex items-center space-x-2">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{feedbackWarning}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFeedbackWarning('')}
                          className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                          aria-label="警告を閉じる"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {renderUnsavedGuardBanner()}
                  </div>
                )}
              </div>

              {/* スクロール本文 */}
              <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
                <div className="p-4 sm:p-5 space-y-5">
                  {/* コンパクト見出し */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-zinc-700 dark:text-zinc-300">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: activeSubjectColor }}
                          aria-hidden="true"
                        />
                        <span>{activeSubjectName}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">
                        {bookCategory === 'workbook' ? '演習教材' : '教科書'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-sans ${
                          selectedMaterialPresetSummary?.isUnassigned
                            ? 'text-zinc-400 dark:text-zinc-500'
                            : 'font-semibold text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {selectedMaterialPresetSummary?.text || '未割当'}
                      </span>
                    </div>
                    <h2
                      id="teacher-material-drawer-title"
                      className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 leading-snug break-words mt-1"
                    >
                      {bookTitle || selectedMaterial.name}
                    </h2>
                  </div>

                  {/* 表紙画像 & 基本情報 */}
                  <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-5">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                        表紙画像
                      </label>
                      <MaterialCoverPicker
                        key={selectedMaterial.id}
                        imageUrl={bookImageUrl}
                        onChangeImageUrl={(nextUrl) => {
                          setBookImageUrl(nextUrl);
                          setIsDirty(true);
                        }}
                        titleHint={bookTitle || selectedMaterial.name}
                        subjectColor={activeSubjectColor}
                        subjectName={activeSubjectName}
                        accentColor={accentColor}
                        compact
                      />
                    </div>

                    <div className="space-y-3.5">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                          教材名 *
                        </label>
                        <input
                          type="text"
                          value={bookTitle}
                          onChange={(e) => {
                            setBookTitle(e.target.value);
                            setIsDirty(true);
                          }}
                          className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-semibold focus:outline-hidden focus:border-zinc-500"
                        />
                      </div>

                      <div className="grid grid-cols-12 gap-2.5">
                        <div className="col-span-5 space-y-1">
                          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                            教科
                          </label>
                          <select
                            value={bookSubjectId}
                            onChange={(e) => {
                              setBookSubjectId(e.target.value);
                              setIsDirty(true);
                            }}
                            className="w-full px-2.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-semibold"
                          >
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-7 space-y-1">
                          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                            ISBN（任意）
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={bookIsbn}
                            onChange={(e) => {
                              setBookIsbn(e.target.value);
                              setIsDirty(true);
                            }}
                            placeholder="978..."
                            className="w-full px-2.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-mono tabular-nums focus:outline-hidden focus:border-zinc-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                          教材種別
                        </label>
                        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setBookCategory('workbook');
                              setIsDirty(true);
                            }}
                            className={`py-1.5 px-2 rounded font-bold cursor-pointer whitespace-nowrap transition-colors ${
                              bookCategory === 'workbook'
                                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                            }`}
                          >
                            演習教材
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBookCategory('textbook');
                              setIsDirty(true);
                            }}
                            className={`py-1.5 px-2 rounded font-bold cursor-pointer whitespace-nowrap transition-colors ${
                              bookCategory === 'textbook'
                                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                            }`}
                          >
                            教科書
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 所属プリセット（読み取り専用・プリセットタブへ導線） */}
                  <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                        所属プリセット
                      </div>
                      <div
                        className={`text-xs break-words ${
                          selectedMaterialPresetSummary?.isUnassigned
                            ? 'text-zinc-400 dark:text-zinc-500'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {selectedMaterialPresetSummary?.isUnassigned
                          ? '未割当（いずれのプリセットにも含まれていません）'
                          : selectedMaterialPresetSummary?.defs.map((d) => d.label).join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleSwitchMainView(
                          'presets',
                          selectedMaterialPresetSummary?.defs[0]?.id
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>プリセットで編集</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 最下部：静かな削除アクション */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 mt-auto shrink-0 bg-white dark:bg-zinc-900">
                  {confirmDeleteId === selectedMaterial.id ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-[11px] text-zinc-600 dark:text-zinc-400 mr-1">
                        この教材を削除しますか？
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleConfirmDeleteSelected(selectedMaterial.id)}
                        className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                      >
                        削除する
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap transition-colors"
                      >
                        キャンセル
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedMaterial.id)}
                      className="inline-flex items-center space-x-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>この教材を削除</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 新規教材登録モーダル（2カラム・固定ヘッダー/フッター構成） */}
      {isCreatingModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 text-xs sm:text-sm"
            onClick={() => {
              if (!isCreatingSubmitting) setIsCreatingModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="teacher-add-material-title"
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-lg sm:rounded-lg max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 固定ヘッダー */}
              <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-zinc-900">
                <div className="flex items-center space-x-2 min-w-0">
                  <BookOpen className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                  <h3
                    id="teacher-add-material-title"
                    className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate"
                  >
                    新規教材の登録
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isCreatingSubmitting) setIsCreatingModalOpen(false);
                  }}
                  className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer p-1 shrink-0"
                  aria-label="閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleCreateMaterialSubmit}
                className="flex-1 min-h-0 flex flex-col"
              >
                {/* スクロール可能な2カラム本文 */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                    {/* 左カラム: バーコード読取 & 表紙画像ピッカー */}
                    <div className="md:col-span-5 space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                            バーコード読取・書誌照会
                          </span>
                          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                            4つのDBから取得
                          </span>
                        </div>
                        <BarcodeBookScanner
                          compactLayout
                          isOpen={isCreatingModalOpen}
                          accentColor={accentColor}
                          accentForeground={accentForeground}
                          onBookResolved={handleTeacherBookResolved}
                          onBookCleared={handleTeacherBookCleared}
                          onLookupNotFound={handleTeacherBookNotFound}
                        />
                      </div>

                      <div className="pt-3.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                        <label className="block text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          表紙画像（任意）
                        </label>
                        <MaterialCoverPicker
                          imageUrl={newImageUrl}
                          onChangeImageUrl={setNewImageUrl}
                          titleHint={newName}
                          subjectColor={subjects.find((s) => s.id === newSubjectId)?.color || accentColor}
                          subjectName={subjects.find((s) => s.id === newSubjectId)?.name || '教材'}
                          accentColor={accentColor}
                          compact
                        />
                      </div>
                    </div>

                    {/* 右カラム: 基本情報 */}
                    <div className="md:col-span-7 md:border-l md:border-zinc-200 md:dark:border-zinc-800 md:pl-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {hasResolvedCreateBook ? '教材情報の確認・詳細設定' : '手動で追加・詳細設定'}
                        </span>
                        {!hasResolvedCreateBook && (
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            DBにない教材は直接入力
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            教科
                          </label>
                          <select
                            value={newSubjectId}
                            onChange={(e) => setNewSubjectId(e.target.value)}
                            className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                          >
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            {hasResolvedCreateBook ? '教材名（編集可） *' : '教材名 *'}
                          </label>
                          <input
                            ref={newNameInputRef}
                            type="text"
                            required
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="例: 4STEP 数学II+B"
                            className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                          />
                        </div>
                      </div>

                      {/* 教材種別 */}
                      <div>
                        <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          教材種別
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setNewCategory('workbook')}
                            className={`px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                              newCategory === 'workbook'
                                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <div className="font-bold whitespace-nowrap">演習教材（問題集・参考書）</div>
                            <div className="text-[10px] opacity-80 mt-0.5">
                              生徒の学習タスク登録対象
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewCategory('textbook')}
                            className={`px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                              newCategory === 'textbook'
                                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <div className="font-bold whitespace-nowrap">教科書</div>
                            <div className="text-[10px] opacity-80 mt-0.5">
                              テスト範囲の案内専用
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* プリセット割り当て案内 */}
                      <div className="pt-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-start gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <Info className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                        <span>
                          登録後は「プリセット」タブから学年・選択ブロックへ割り当てると、該当する生徒へ自動で表示されます（生徒自身も「学校教材を選ぶ」から追加できます）。
                        </span>
                      </div>
                    </div>
                  </div>

                  {createErrorMsg && (
                    <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{createErrorMsg}</span>
                    </div>
                  )}
                </div>

                {/* 固定フッター */}
                <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
                  <div className="hidden sm:block text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    登録時は「未割当」（登録後にプリセットで割り当て）
                  </div>
                  <div className="flex items-center space-x-2 ml-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCreatingSubmitting) setIsCreatingModalOpen(false);
                      }}
                      className="px-4 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      キャンセル
                    </button>
                    <button
                      type="submit"
                      disabled={isCreatingSubmitting}
                      className="px-4 py-2 rounded-md font-bold cursor-pointer transition-opacity hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0"
                      style={{ backgroundColor: accentColor, color: accentForeground }}
                    >
                      {isCreatingSubmitting ? '登録中...' : '教材を登録する'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
