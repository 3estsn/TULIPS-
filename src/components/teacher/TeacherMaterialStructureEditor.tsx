/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Eye,
  FileSpreadsheet,
  Info,
  Layers,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  MATERIAL_PRESET_DEFINITIONS,
  Material,
  MaterialCategory,
  MaterialItemType,
  MaterialPresetId,
  MaterialStructure,
  formatMaterialPresetsSummary,
  getMaterialCategory,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import {
  MAX_ITEMS_PER_SECTION,
  MATERIAL_STRUCTURE_TEMPLATES,
  MaterialStructureDraft,
  MaterialStructureTemplate,
  SectionDraft,
  buildItemLabel,
  convertMaterialToStructureDraft,
  convertStructureDraftToMaterialStructure,
  createDefaultChapterDraft,
  formatSectionRangeSummary,
  getMaterialStructureStats,
  getNextContinuousStart,
  getSectionItemCount,
  parseBulkOutlineTextToChapters,
  recomputeDraftRanges,
  splitItemLabelForResponsive,
} from '../../utils/materialStructureUtils.ts';
import { BarcodeBookScanner, BookLookupResult } from '../common/BarcodeBookScanner.tsx';
import { MaterialCoverPicker } from '../common/MaterialCoverPicker.tsx';
import { MaterialCover } from '../student/record/MaterialCover.tsx';
import { TeacherMaterialPresetsView } from './TeacherMaterialPresetsView.tsx';

interface TeacherMaterialStructureEditorProps {
  onReturnToTasks?: () => void;
}

type IndexFilterOption =
  | 'all'
  | 'workbook'
  | 'textbook'
  | 'structured'
  | 'unstructured';

type EditorMode = 'table' | 'bulk';

const NUMBERED_PREFIX_PRESETS = ['例題 ', 'No.', '問 ', 'Step '];
const PAGE_PREFIX_PRESETS = ['p.', 'P.'];

const DEFAULT_BULK_SAMPLE = `第1章 基礎事項
  式の計算・二項定理 10
  等式・不等式の証明 10
第2章 標準応用
  複素数と2次方程式 12
  剰余の定理・高次方程式 10`;

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function serializeDraftToBulkText(draft: MaterialStructureDraft): string {
  if (draft.chapters.length === 0) return DEFAULT_BULK_SAMPLE;
  return draft.chapters
    .map((ch) => {
      const secs = ch.sections
        .map((s) => `  ${s.title} ${getSectionItemCount(s)}`)
        .join('\n');
      return `${ch.title}\n${secs}`;
    })
    .join('\n');
}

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
  const [indexFilter, setIndexFilter] = useState<IndexFilterOption>('all');

  // 選択中教材 & スライド編集パネル
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const handledIntentRef = React.useRef<string | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('table');
  const [bulkText, setBulkText] = useState<string>(DEFAULT_BULK_SAMPLE);
  const [showLiveStudentDrawer, setShowLiveStudentDrawer] = useState<boolean>(true);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState<boolean>(false);
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState<boolean>(false);

  // 編集ドラフト
  const [bookTitle, setBookTitle] = useState<string>('');
  const [bookSubjectId, setBookSubjectId] = useState<string>('math');
  const [bookCategory, setBookCategory] = useState<MaterialCategory>('workbook');
  const [bookImageUrl, setBookImageUrl] = useState<string | undefined>(undefined);
  const [bookIsbn, setBookIsbn] = useState<string>('');
  const [isStructureEditingEnabled, setIsStructureEditingEnabled] = useState<boolean>(false);
  const [draft, setDraft] = useState<MaterialStructureDraft>({
    itemType: 'numbered',
    prefix: '例題 ',
    suffix: '',
    initialStartNumber: 1,
    chapters: [],
  });
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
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
  const newNameInputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedMaterial = useMemo(
    () => masterMaterials.find((m) => m.id === selectedMaterialId) || null,
    [masterMaterials, selectedMaterialId]
  );

  // 教材データをドラフトへ読み込み
  const loadMaterialIntoDraft = React.useCallback(
    (mat: Material, enableStructureByDefault = false) => {
      const converted = convertMaterialToStructureDraft(mat);

      setSelectedMaterialId(mat.id);
      setBookTitle(mat.name || '');
      setBookSubjectId(mat.subjectId || 'math');
      setBookCategory(getMaterialCategory(mat));
      setBookImageUrl(mat.imageUrl || undefined);
      setBookIsbn(mat.isbn || '');
      setIsStructureEditingEnabled(enableStructureByDefault);
      setDraft(converted);
      setBulkText(serializeDraftToBulkText(converted));
      setIsDirty(false);
      setEditorMode('table');
      setShowSettingsDrawer(false);
      setShowTemplatesDrawer(false);
      setConfirmDeleteId(null);
      setFeedbackWarning('');
      setPendingSwitchAction(null);

      const expands: Record<string, boolean> = {};
      converted.chapters.forEach((ch) => {
        expands[ch.id] = true;
      });
      setExpandedChapters(expands);
    },
    []
  );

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
      loadMaterialIntoDraft(target, true);
      setIsDrawerOpen(true);
    }
  }, [materialEditorIntent, masterMaterials, loadMaterialIntoDraft, setMaterialEditorIntent]);

  useEffect(() => {
    if (selectedMaterialId && !masterMaterials.some((m) => m.id === selectedMaterialId)) {
      setIsDrawerOpen(false);
      setSelectedMaterialId(null);
      setIsDirty(false);
      setConfirmDeleteId(null);
      setPendingSwitchAction(null);
    }
  }, [masterMaterials, selectedMaterialId]);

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
    const structured = masterMaterials.filter((m) => getMaterialStructureStats(m).isStructured).length;
    const unassigned = masterMaterials.filter(
      (m) => presetSummaryMap.get(m.id)?.isUnassigned
    ).length;
    return { total, workbooks, textbooks, structured, unassigned };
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
      const stats = getMaterialStructureStats(m);
      if (indexFilter === 'workbook' && cat !== 'workbook') return false;
      if (indexFilter === 'textbook' && cat !== 'textbook') return false;
      if (indexFilter === 'structured' && !stats.isStructured) return false;
      if (indexFilter === 'unstructured' && stats.isStructured) return false;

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
    indexFilter,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSubjectFilter !== 'all' ||
    selectedPresetFilter !== 'all' ||
    indexFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSubjectFilter('all');
    setSelectedPresetFilter('all');
    setIndexFilter('all');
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
      setFeedbackSuccess('');
      setShowAssignPresetLink(false);
      setPendingPresetExit(null);
      if (presetId) {
        setPresetInitialTargetId(presetId);
      } else {
        setPresetInitialTargetId(null);
      }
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
    loadMaterialIntoDraft(mat, false);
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

  // Escapeキー & 背景スクロール制御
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
    if (!isCreatingModalOpen && !(isDrawerOpen && isStructureEditingEnabled)) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isDrawerOpen, isStructureEditingEnabled, isCreatingModalOpen]);

  // ドラフト集計
  const draftStats = useMemo(() => {
    const chapterCount = draft.chapters.length;
    let sectionCount = 0;
    let itemCount = 0;
    for (const ch of draft.chapters) {
      sectionCount += ch.sections.length;
      for (const sec of ch.sections) {
        itemCount += getSectionItemCount(sec);
      }
    }
    return { chapterCount, sectionCount, itemCount };
  }, [draft]);

  const allChaptersExpanded = useMemo(() => {
    if (draft.chapters.length === 0) return true;
    return draft.chapters.every((ch) => expandedChapters[ch.id] ?? true);
  }, [draft.chapters, expandedChapters]);

  const toggleAllChapters = () => {
    const nextState = !allChaptersExpanded;
    const nextMap: Record<string, boolean> = {};
    draft.chapters.forEach((ch) => {
      nextMap[ch.id] = nextState;
    });
    setExpandedChapters(nextMap);
  };

  // プレビュー構造
  const compiledPreviewStructure = useMemo<MaterialStructure>(() => {
    return convertStructureDraftToMaterialStructure(draft, bookCategory, selectedMaterial);
  }, [draft, bookCategory, selectedMaterial]);

  // テキスト一括取込プレビュー
  const parsedBulkResult = useMemo(
    () => parseBulkOutlineTextToChapters(bulkText, draft.initialStartNumber),
    [bulkText, draft.initialStartNumber]
  );

  const parsedBulkItemTotal = useMemo(
    () =>
      parsedBulkResult.chapters.reduce(
        (sum, ch) =>
          sum + ch.sections.reduce((ss, sec) => ss + getSectionItemCount(sec), 0),
        0
      ),
    [parsedBulkResult]
  );

  // ドラフト更新ヘルパー（常に開始番号と各節の例題数から連続番号を再計算）
  const updateChaptersWithRecompute = (
    updater: (chapters: MaterialStructureDraft['chapters']) => MaterialStructureDraft['chapters'],
    nextInitialStart?: number
  ) => {
    setDraft((prev) => {
      const startNum =
        nextInitialStart !== undefined
          ? Math.max(1, Math.floor(nextInitialStart || 1))
          : prev.initialStartNumber;
      const updated = updater(prev.chapters);
      return {
        ...prev,
        initialStartNumber: startNum,
        chapters: recomputeDraftRanges(updated, startNum),
      };
    });
    setIsDirty(true);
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
      const normalizedDraft: MaterialStructureDraft = {
        ...draft,
        initialStartNumber: Math.max(1, Math.floor(draft.initialStartNumber || 1)),
        chapters: recomputeDraftRanges(draft.chapters, draft.initialStartNumber),
      };
      const compiled = convertStructureDraftToMaterialStructure(
        normalizedDraft,
        bookCategory,
        selectedMaterial
      );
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
        structure: compiled,
      });
      setDraft(normalizedDraft);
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
      loadMaterialIntoDraft(action.material, false);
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
      loadMaterialIntoDraft(action.material, false);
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
    loadMaterialIntoDraft(selectedMaterial, isStructureEditingEnabled);
    setFeedbackSuccess('変更を保存前の状態に戻しました');
    setTimeout(() => setFeedbackSuccess(''), 3000);
  };

  // テンプレート適用
  const handleApplyTemplate = (tpl: MaterialStructureTemplate) => {
    const nextChapters = tpl.buildChapters();
    const startNum = tpl.initialStartNumber ?? 1;
    const nextDraft: MaterialStructureDraft = {
      itemType: tpl.itemType,
      prefix: tpl.prefix,
      suffix: tpl.suffix,
      initialStartNumber: startNum,
      chapters: recomputeDraftRanges(nextChapters, startNum),
    };
    setDraft(nextDraft);
    setBulkText(serializeDraftToBulkText(nextDraft));
    setBookCategory(tpl.recommendedCategory);
    const expands: Record<string, boolean> = {};
    nextChapters.forEach((ch) => {
      expands[ch.id] = true;
    });
    setExpandedChapters(expands);
    setIsDirty(true);
    setShowTemplatesDrawer(false);
    setEditorMode('table');
    setFeedbackWarning('');
    setFeedbackSuccess(`テンプレート「${tpl.name}」を反映しました（「保存する」で確定）`);
    setTimeout(() => setFeedbackSuccess(''), 4000);
  };

  const handleApplyBulkImport = () => {
    if (parsedBulkResult.chapters.length === 0) {
      setFeedbackWarning('章・節のテキストを入力してください。');
      return;
    }
    const nextChapters = parsedBulkResult.chapters;
    const expands: Record<string, boolean> = {};
    nextChapters.forEach((ch) => {
      expands[ch.id] = true;
    });
    setDraft((prev) => ({
      ...prev,
      initialStartNumber: parsedBulkResult.initialStartNumber,
      chapters: recomputeDraftRanges(nextChapters, parsedBulkResult.initialStartNumber),
    }));
    setExpandedChapters(expands);
    setEditorMode('table');
    setIsDirty(true);
    setFeedbackWarning('');
    setFeedbackSuccess(
      `${nextChapters.length}章（合計${parsedBulkItemTotal}項目）を反映しました（「保存する」で確定）`
    );
    setTimeout(() => setFeedbackSuccess(''), 4000);
  };

  const handleApplyFormatPreset = (nextType: MaterialItemType, nextPrefix: string) => {
    setDraft((prev) => ({
      ...prev,
      itemType: nextType,
      prefix: nextPrefix,
    }));
    setIsDirty(true);
  };

  // 章操作
  const handleAddChapter = () => {
    setFeedbackWarning('');
    const nextIdx = draft.chapters.length + 1;
    const nextStart = getNextContinuousStart(draft.chapters, draft.initialStartNumber);
    const newChap = createDefaultChapterDraft(nextIdx, nextStart, 10);
    updateChaptersWithRecompute((chs) => [...chs, newChap]);
    setExpandedChapters((prev) => ({ ...prev, [newChap.id]: true }));
  };

  const handleUpdateChapterTitle = (chapterId: string, title: string) => {
    setDraft((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch) =>
        ch.id === chapterId ? { ...ch, title } : ch
      ),
    }));
    setIsDirty(true);
  };

  const handleMoveChapter = (chapterIndex: number, direction: -1 | 1) => {
    const targetIdx = chapterIndex + direction;
    if (targetIdx < 0 || targetIdx >= draft.chapters.length) return;
    updateChaptersWithRecompute((chs) => {
      const next = [...chs];
      const [moved] = next.splice(chapterIndex, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveChapter = (chapterId: string) => {
    setFeedbackWarning('');
    updateChaptersWithRecompute((chs) => chs.filter((ch) => ch.id !== chapterId));
  };

  // 節操作
  const handleAddSection = (chapterId: string, defaultCount: number = 10) => {
    setFeedbackWarning('');
    updateChaptersWithRecompute((chs) =>
      chs.map((ch) => {
        if (ch.id !== chapterId) return ch;
        const nextSecIdx = ch.sections.length + 1;
        const newSec: SectionDraft = {
          id: makeLocalId(`sec_${chapterId}`),
          title: `第${nextSecIdx}節`,
          itemCount: defaultCount,
          startNumber: 1,
          endNumber: defaultCount,
        };
        return { ...ch, sections: [...ch.sections, newSec] };
      })
    );
    setExpandedChapters((prev) => ({ ...prev, [chapterId]: true }));
  };

  const handleDuplicateSection = (chapterId: string, sec: SectionDraft) => {
    setFeedbackWarning('');
    const count = getSectionItemCount(sec);
    updateChaptersWithRecompute((chs) =>
      chs.map((ch) => {
        if (ch.id !== chapterId) return ch;
        const idx = ch.sections.findIndex((s) => s.id === sec.id);
        const clone: SectionDraft = {
          id: makeLocalId(`sec_${chapterId}`),
          title: `${sec.title} (複製)`,
          itemCount: count,
          startNumber: 1,
          endNumber: count,
        };
        const nextSecs = [...ch.sections];
        nextSecs.splice(idx >= 0 ? idx + 1 : nextSecs.length, 0, clone);
        return { ...ch, sections: nextSecs };
      })
    );
  };

  const handleUpdateSectionTitle = (
    chapterId: string,
    sectionId: string,
    title: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch) =>
        ch.id === chapterId
          ? {
              ...ch,
              sections: ch.sections.map((sec) =>
                sec.id === sectionId ? { ...sec, title } : sec
              ),
            }
          : ch
      ),
    }));
    setIsDirty(true);
  };

  const handleUpdateSectionCount = (
    chapterId: string,
    sectionId: string,
    nextCountRaw: number
  ) => {
    const safeCount = Math.min(
      MAX_ITEMS_PER_SECTION,
      Math.max(1, Math.floor(Number.isFinite(nextCountRaw) ? nextCountRaw : 1))
    );
    updateChaptersWithRecompute((chs) =>
      chs.map((ch) =>
        ch.id === chapterId
          ? {
              ...ch,
              sections: ch.sections.map((sec) =>
                sec.id === sectionId ? { ...sec, itemCount: safeCount } : sec
              ),
            }
          : ch
      )
    );
  };

  const handleMoveSection = (
    chapterId: string,
    sectionIndex: number,
    direction: -1 | 1
  ) => {
    updateChaptersWithRecompute((chs) =>
      chs.map((ch) => {
        if (ch.id !== chapterId) return ch;
        const targetIdx = sectionIndex + direction;
        if (targetIdx < 0 || targetIdx >= ch.sections.length) return ch;
        const nextSecs = [...ch.sections];
        const [moved] = nextSecs.splice(sectionIndex, 1);
        nextSecs.splice(targetIdx, 0, moved);
        return { ...ch, sections: nextSecs };
      })
    );
  };

  const handleRemoveSection = (chapterId: string, sectionId: string) => {
    const targetChap = draft.chapters.find((c) => c.id === chapterId);
    if (targetChap && targetChap.sections.length <= 1) {
      setFeedbackWarning(
        '各章には最低1つの節が必要です（章ごと削除する場合は章ヘッダーの削除ボタンをご利用ください）。'
      );
      return;
    }
    setFeedbackWarning('');
    updateChaptersWithRecompute((chs) =>
      chs.map((ch) =>
        ch.id === chapterId
          ? { ...ch, sections: ch.sections.filter((s) => s.id !== sectionId) }
          : ch
      )
    );
  };

  // 新規作成モーダル
  const openCreateModalImmediately = () => {
    setNewName('');
    setNewSubjectId(
      selectedSubjectFilter !== 'all'
        ? selectedSubjectFilter
        : subjects[0]?.id || 'math'
    );
    setNewCategory(indexFilter === 'textbook' ? 'textbook' : 'workbook');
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
      const compiled: MaterialStructure = {
        materialCategory: newCategory,
        itemTypeDefault: newCategory === 'textbook' ? 'page' : 'numbered',
        prefixDefault: newCategory === 'textbook' ? 'p.' : '例題 ',
        suffixDefault: '',
        chapters: [],
      };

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
        structure: compiled,
      });

      setIsCreatingModalOpen(false);
      setFeedbackSuccess(
        `新規教材『${created.name}』を登録しました。プリセットに割り当てると生徒へ自動表示されます。`
      );
      setShowAssignPresetLink(true);
      if (activeMainView === 'list') {
        loadMaterialIntoDraft(created, false);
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
    await deleteMaterial(matId);
    setConfirmDeleteId(null);
    setIsDirty(false);
    setPendingSwitchAction(null);
    setIsDrawerOpen(false);
    setSelectedMaterialId(null);
    setShowAssignPresetLink(false);
    setFeedbackSuccess('教材を削除しました');
    setTimeout(() => setFeedbackSuccess(''), 3500);
  };

  const showReturnToTasksBtn =
    Boolean(onReturnToTasks) || materialEditorIntent?.returnToTab === 'teacher_tasks';

  const prefixPresets =
    draft.itemType === 'numbered' ? NUMBERED_PREFIX_PRESETS : PAGE_PREFIX_PRESETS;

  const activeSubjectName =
    subjects.find((s) => s.id === bookSubjectId)?.name || 'その他';
  const activeSubjectColor =
    subjects.find((s) => s.id === bookSubjectId)?.color || accentColor;

  const countUnitLabel = draft.itemType === 'page' ? '頁' : '問';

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
            <span>構造済 {summaryCounts.structured}</span>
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

          {/* 種別・構造セレクト */}
          <select
            aria-label="種別・構造で絞り込み"
            value={indexFilter}
            onChange={(e) => setIndexFilter(e.target.value as IndexFilterOption)}
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium shrink-0 cursor-pointer"
          >
            <option value="all">種別・構造</option>
            <option value="workbook">演習教材のみ</option>
            <option value="textbook">教科書のみ</option>
            <option value="structured">構造済のみ</option>
            <option value="unstructured">未構造のみ</option>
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
                    <th scope="col" className="py-2.5 pl-4 pr-3 font-semibold">
                      教材
                    </th>
                    <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      教科
                    </th>
                    <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      種別
                    </th>
                    <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      所属プリセット
                    </th>
                    <th scope="col" className="py-2.5 pl-3 pr-4 font-semibold text-right whitespace-nowrap">
                      構造
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredMaterials.map((mat) => {
                    const sub = subjects.find((s) => s.id === mat.subjectId);
                    const cat = getMaterialCategory(mat);
                    const stats = getMaterialStructureStats(mat);
                    const presetSummary =
                      presetSummaryMap.get(mat.id) ||
                      formatMaterialPresetsSummary(mat.id, materialPresets);
                    const isActiveRow = isDrawerOpen && mat.id === selectedMaterialId;

                    return (
                      <tr
                        key={mat.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`${mat.name}を編集`}
                        onClick={() => handleSelectMaterial(mat)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectMaterial(mat);
                          }
                        }}
                        aria-current={isActiveRow ? 'true' : undefined}
                        className={`transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${
                          isActiveRow
                            ? 'text-zinc-900 dark:text-zinc-100'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        }`}
                        style={isActiveRow ? { backgroundColor: `${accentColor}16` } : undefined}
                      >
                        <td className="py-2.5 pl-4 pr-3">
                          <div className="flex items-center gap-3 min-w-[200px] max-w-[420px]">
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
                          className={`py-2.5 px-3 text-xs max-w-[260px] ${
                            presetSummary.isUnassigned
                              ? 'text-zinc-400 dark:text-zinc-500'
                              : 'text-zinc-700 dark:text-zinc-300'
                          }`}
                          title={presetSummary.title}
                        >
                          <span className="block truncate">{presetSummary.text}</span>
                        </td>

                        <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap text-xs font-mono tabular-nums">
                          {stats.isStructured ? (
                            <span className="text-zinc-700 dark:text-zinc-300">
                              {stats.chapterCount}章 · {stats.itemCount}
                              {stats.itemType === 'page' ? '頁' : '問'}
                            </span>
                          ) : (
                            <span className="text-zinc-300 dark:text-zinc-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* モバイル：フラット分割リスト */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {filteredMaterials.map((mat) => {
                const sub = subjects.find((s) => s.id === mat.subjectId);
                const cat = getMaterialCategory(mat);
                const stats = getMaterialStructureStats(mat);
                const presetSummary =
                  presetSummaryMap.get(mat.id) ||
                  formatMaterialPresetsSummary(mat.id, materialPresets);
                const isActiveRow = isDrawerOpen && mat.id === selectedMaterialId;

                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => handleSelectMaterial(mat)}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                      isActiveRow
                        ? 'text-zinc-900 dark:text-zinc-100'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                    style={isActiveRow ? { backgroundColor: `${accentColor}12` } : undefined}
                  >
                    <MaterialCover material={mat} subject={sub} size="xs" />
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {mat.name}
                        </span>
                        {stats.isStructured && (
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                            {stats.chapterCount}章
                          </span>
                        )}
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
                );
              })}
            </div>
          </>
        )}
      </div>
      )}

      {/* 右スライドオーバー編集ドロワー（構造編集ON時はワイド幅へ拡張） */}
      {isDrawerOpen &&
        selectedMaterial &&
        createPortal(
          <div
            className={`fixed inset-0 z-[900] flex justify-end text-xs sm:text-sm ${
              isStructureEditingEnabled ? '' : 'md:pointer-events-none'
            }`}
          >
            {/* 背景バックドロップ（通常パネル時はmd以上で非表示にし、一覧テーブルを直接選択可能に） */}
            <div
              className={`fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-[1px] ${
                isStructureEditingEnabled ? '' : 'md:hidden'
              }`}
              onClick={handleRequestCloseDrawer}
              aria-hidden="true"
            />

            {/* ドロワー本体 */}
            <div
              role="dialog"
              aria-modal={isStructureEditingEnabled ? true : undefined}
              aria-labelledby="teacher-material-drawer-title"
              className={`pointer-events-auto relative z-[901] w-full h-full bg-white dark:bg-zinc-900 border-l flex flex-col overflow-hidden transition-[max-width] duration-200 motion-reduce:transition-none ${
                isStructureEditingEnabled
                  ? 'border-zinc-200 dark:border-zinc-800 sm:max-w-[min(1200px,calc(100vw-2rem))]'
                  : 'border-zinc-300 dark:border-zinc-700 md:shadow-[-8px_0_24px_-12px_rgba(0,0,0,0.14)] dark:md:shadow-[-8px_0_24px_-12px_rgba(0,0,0,0.55)] sm:max-w-[460px] xl:max-w-[540px]'
              }`}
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
                        className="inline-flex items-center gap-0.5 px-1.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
                        aria-label="前の教材へ"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        {isStructureEditingEnabled && (
                          <span className="hidden sm:inline pr-0.5">前へ</span>
                        )}
                      </button>
                      <span className="w-px h-4 bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
                      <button
                        type="button"
                        disabled={currentNavIndex < 0 || currentNavIndex >= navList.length - 1}
                        onClick={handleSelectNextMaterial}
                        title="次の教材へ"
                        className="inline-flex items-center gap-0.5 px-1.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
                        aria-label="次の教材へ"
                      >
                        {isStructureEditingEnabled && (
                          <span className="hidden sm:inline pl-0.5">次へ</span>
                        )}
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
                        className={`min-w-[100px] flex-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium truncate cursor-pointer focus:outline-hidden focus:border-zinc-400 dark:focus:border-zinc-500 ${
                          isStructureEditingEnabled ? 'max-w-[320px]' : 'max-w-[190px] xl:max-w-[230px]'
                        }`}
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
                  {/* コンパクト見出し（表紙サムネイルは下のピッカー1箇所に統一） */}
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

                  {/* 表紙画像 & 基本情報（ワイド時は横並び） */}
                  <div
                    className={`pt-4 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 gap-5 ${
                      isStructureEditingEnabled ? 'lg:grid-cols-12 lg:items-start' : ''
                    }`}
                  >
                    <div className={isStructureEditingEnabled ? 'lg:col-span-5' : ''}>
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

                    <div
                      className={`space-y-3.5 ${
                        isStructureEditingEnabled ? 'lg:col-span-7' : ''
                      }`}
                    >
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

                {/* 構造化機能オン/オフ 小さなチェックボックスバー（デフォルト非表示） */}
                <div className="px-4 sm:px-5 py-3 bg-zinc-50/70 dark:bg-zinc-800/30 border-y border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isStructureEditingEnabled}
                      onChange={(e) => setIsStructureEditingEnabled(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-zinc-300 dark:border-zinc-600 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      教材の構造（章・節・問題番号）を設定・編集する
                    </span>
                  </label>

                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {draftStats.chapterCount > 0
                      ? `現在: ${draftStats.chapterCount}章 ${draftStats.sectionCount}節 · ${draftStats.itemCount}${countUnitLabel}`
                      : '構造未設定'}
                  </span>
                </div>

              {/* 構造設定ツールバー（チェックボックスON時のみ表示） */}
              {isStructureEditingEnabled && (
                <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-white dark:bg-zinc-900">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* 表記プリセット */}
                    <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px]">
                      {[
                        { label: '例題 ○', type: 'numbered' as const, prefix: '例題 ' },
                        { label: 'No.○', type: 'numbered' as const, prefix: 'No.' },
                        { label: '問 ○', type: 'numbered' as const, prefix: '問 ' },
                        { label: 'p.○', type: 'page' as const, prefix: 'p.' },
                      ].map((preset) => {
                        const isActive =
                          draft.itemType === preset.type && draft.prefix === preset.prefix;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleApplyFormatPreset(preset.type, preset.prefix)}
                            className={`px-2 py-1 rounded font-bold cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* 開始番号（教科書 p.8 等） */}
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 font-medium">
                      <span>開始番号:</span>
                      <input
                        type="number"
                        min={1}
                        aria-label="全体の開始番号"
                        value={draft.initialStartNumber || 1}
                        onChange={(e) => {
                          const v = Math.max(1, parseInt(e.target.value, 10) || 1);
                          updateChaptersWithRecompute((chs) => chs, v);
                        }}
                        className="w-14 px-1.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold font-mono text-center text-zinc-900 dark:text-zinc-100 tabular-nums"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowSettingsDrawer((v) => !v)}
                      className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        showSettingsDrawer
                          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>接頭辞・接尾辞詳細</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowLiveStudentDrawer((v) => !v)}
                      className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        showLiveStudentDrawer
                          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>生徒プレビュー</span>
                    </button>

                    {/* 入力モード切替（表編集 / 一括取込） */}
                    <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] ml-auto">
                      <button
                        type="button"
                        onClick={() => setEditorMode('table')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold cursor-pointer whitespace-nowrap ${
                          editorMode === 'table'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>表で高速編集</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (draft.chapters.length > 0 && !isDirty) {
                            setBulkText(serializeDraftToBulkText(draft));
                          }
                          setEditorMode('bulk');
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold cursor-pointer whitespace-nowrap ${
                          editorMode === 'bulk'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>テキスト一括取込</span>
                      </button>
                    </div>
                  </div>

                  {/* カスタム接頭辞・接尾辞詳細 */}
                  {showSettingsDrawer && (
                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                              カスタム接頭辞
                            </label>
                            <div className="flex items-center gap-1">
                              {prefixPresets.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    setDraft((prev) => ({ ...prev, prefix: preset }));
                                    setIsDirty(true);
                                  }}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                                    draft.prefix === preset
                                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                      : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                                  }`}
                                >
                                  {preset.trim()}
                                </button>
                              ))}
                            </div>
                          </div>
                          <input
                            type="text"
                            value={draft.prefix}
                            onChange={(e) => {
                              setDraft((prev) => ({ ...prev, prefix: e.target.value }));
                              setIsDirty(true);
                            }}
                            placeholder="例: 例題 / No. / p."
                            className="w-full px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-medium"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                            接尾辞（任意）
                          </label>
                          <input
                            type="text"
                            value={draft.suffix}
                            onChange={(e) => {
                              setDraft((prev) => ({ ...prev, suffix: e.target.value }));
                              setIsDirty(true);
                            }}
                            placeholder="例: 番 / 問"
                            className="w-full px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-medium"
                          />
                        </div>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                        表示例: {buildItemLabel(draft.itemType, draft.prefix, draft.suffix, draft.initialStartNumber || 1)} 〜{' '}
                        {buildItemLabel(
                          draft.itemType,
                          draft.prefix,
                          draft.suffix,
                          (draft.initialStartNumber || 1) + 9
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* テンプレート選択ドロワー */}
              {isStructureEditingEnabled && showTemplatesDrawer && (
                <div className="px-4 sm:px-5 py-3.5 bg-zinc-50 dark:bg-zinc-800/40 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        構成テンプレートを一括適用
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        適用後、「保存する」を押すまで本番データは変更されません。
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowTemplatesDrawer(false)}
                      className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      閉じる
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {MATERIAL_STRUCTURE_TEMPLATES.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-3 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {tpl.name}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {tpl.description}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-bold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          適用
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* メイン編集エリア ＋ ライブ生徒プレビュー並置（チェックボックスON時のみ表示） */}
              {isStructureEditingEnabled && (
              <div
                className={`flex-1 grid ${
                  showLiveStudentDrawer ? 'lg:grid-cols-12' : 'grid-cols-1'
                }`}
              >
                {/* 編集ペイン */}
                <div
                  className={`${
                    showLiveStudentDrawer
                      ? 'lg:col-span-8 lg:border-r border-zinc-200 dark:border-zinc-800'
                      : ''
                  } flex flex-col min-w-0`}
                >
                  {editorMode === 'bulk' ? (
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                            シラバス・目次テキストをそのまま貼り付け
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            「節タイトル 例題数」（例: 式の計算・二項定理 10）の形式で複数章を一括生成できます
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setBulkText(serializeDraftToBulkText(draft))}
                            className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                          >
                            現在の構成を読込
                          </button>
                          <button
                            type="button"
                            onClick={handleApplyBulkImport}
                            className="px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap"
                            style={{ backgroundColor: accentColor, color: accentForeground }}
                          >
                            {parsedBulkResult.chapters.length}章（{parsedBulkItemTotal}
                            {countUnitLabel}）を反映
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={11}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={DEFAULT_BULK_SAMPLE}
                        className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 font-mono text-xs text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-hidden"
                      />
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col">
                      {/* 1行ツールバー */}
                      <div className="px-4 sm:px-5 py-2.5 bg-zinc-50/70 dark:bg-zinc-800/20 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          各節の「{draft.itemType === 'page' ? 'ページ数' : '例題数'}
                          」を入力すると番号が自動連番で割り振られます（Enterで次の節を追加）
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {draft.chapters.length > 0 && (
                            <button
                              type="button"
                              onClick={toggleAllChapters}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                            >
                              {allChaptersExpanded ? (
                                <ChevronsDownUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronsUpDown className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {allChaptersExpanded ? 'すべて閉じる' : 'すべて開く'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setShowTemplatesDrawer((prev) => !prev)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5" style={{ color: accentColor }} />
                            <span>テンプレート</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleAddChapter}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>章を追加</span>
                          </button>
                        </div>
                      </div>

                      {/* 章・節アウトラインツリー */}
                      {draft.chapters.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
                          <BookOpen className="w-8 h-8 text-zinc-400" />
                          <div className="space-y-1">
                            <div className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
                              章・節がまだ登録されていません
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
                              「章を追加」から各節の{draft.itemType === 'page' ? 'ページ数' : '例題数'}
                              を登録するか、「テンプレート」から一括生成できます。
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleAddChapter}
                              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap"
                              style={{ backgroundColor: accentColor, color: accentForeground }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>最初の章を追加</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowTemplatesDrawer(true)}
                              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>テンプレートから作成</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
                          {draft.chapters.map((chapter, cIdx) => {
                            const isExpanded = expandedChapters[chapter.id] ?? true;
                            const chapterItemCount = chapter.sections.reduce(
                              (acc, sec) => acc + getSectionItemCount(sec),
                              0
                            );
                            const chFirstStart = chapter.sections[0]?.startNumber;
                            const chLastEnd =
                              chapter.sections[chapter.sections.length - 1]?.endNumber;
                            const chRangeLabel =
                              chFirstStart && chLastEnd
                                ? `${buildItemLabel(
                                    draft.itemType,
                                    draft.prefix,
                                    draft.suffix,
                                    chFirstStart
                                  )}〜${buildItemLabel(
                                    draft.itemType,
                                    draft.prefix,
                                    draft.suffix,
                                    chLastEnd
                                  )}`
                                : '';
                            const nextSectionStart = getNextContinuousStart(
                              draft.chapters,
                              draft.initialStartNumber
                            );

                            return (
                              <div
                                key={chapter.id}
                                className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900"
                              >
                                {/* 章ヘッダー */}
                                <div className="px-3.5 py-2.5 bg-zinc-50/90 dark:bg-zinc-800/40 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedChapters((prev) => ({
                                          ...prev,
                                          [chapter.id]: !isExpanded,
                                        }))
                                      }
                                      className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 cursor-pointer shrink-0"
                                      aria-label={
                                        isExpanded ? '章を折りたたむ' : '章を展開する'
                                      }
                                    >
                                      {isExpanded ? (
                                        <ChevronDown className="w-4 h-4" />
                                      ) : (
                                        <ChevronRight className="w-4 h-4" />
                                      )}
                                    </button>

                                    <span className="text-[11px] font-bold font-mono text-zinc-400 tabular-nums shrink-0 w-10">
                                      第{cIdx + 1}章
                                    </span>

                                    <input
                                      type="text"
                                      value={chapter.title}
                                      onChange={(e) =>
                                        handleUpdateChapterTitle(chapter.id, e.target.value)
                                      }
                                      placeholder={`第${cIdx + 1}章 タイトル`}
                                      className="flex-1 min-w-0 px-2 py-1 rounded-md text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 bg-transparent border border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 focus:border-zinc-400 dark:focus:border-zinc-600 focus:bg-white dark:focus:bg-zinc-800 focus:outline-hidden"
                                    />
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                                    <span className="hidden sm:inline text-[11px] text-zinc-500 dark:text-zinc-400 mr-1">
                                      {chapterItemCount}
                                      {countUnitLabel}
                                      {chRangeLabel ? ` (${chRangeLabel})` : ''}
                                    </span>

                                    <button
                                      type="button"
                                      onClick={() => handleAddSection(chapter.id)}
                                      className="font-sans px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                                      title="この章に節を追加"
                                    >
                                      + 節
                                    </button>

                                    <button
                                      type="button"
                                      disabled={cIdx === 0}
                                      onClick={() => handleMoveChapter(cIdx, -1)}
                                      className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                                      title="章を上へ"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      disabled={cIdx === draft.chapters.length - 1}
                                      onClick={() => handleMoveChapter(cIdx, 1)}
                                      className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                                      title="章を下へ"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleRemoveChapter(chapter.id)}
                                      className="p-1 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                      title="章を削除"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* 節テーブル行 */}
                                {isExpanded && (
                                  <div className="border-t border-zinc-200 dark:border-zinc-800">
                                    <div className="hidden xl:flex items-center justify-between gap-3 px-4 py-1.5 text-[11px] font-medium text-zinc-400 border-b border-zinc-100 dark:border-zinc-800/70">
                                      <div className="flex-1 min-w-0 pl-8">節タイトル</div>
                                      <div className="flex items-center gap-3 shrink-0">
                                        <div className="w-[158px] text-center">
                                          節内の{draft.itemType === 'page' ? 'ページ数' : '例題数'}
                                        </div>
                                        <div className="w-28 text-right">自動連番</div>
                                        <div className="w-[96px] text-right">操作</div>
                                      </div>
                                    </div>

                                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                                      {chapter.sections.map((section, sIdx) => {
                                        const itemCount = getSectionItemCount(section);
                                        const rangeText = formatSectionRangeSummary(
                                          section,
                                          draft.itemType,
                                          draft.prefix,
                                          draft.suffix
                                        );

                                        return (
                                          <div
                                            key={section.id}
                                            className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3 gap-y-2 px-3.5 sm:px-4 py-2 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/20 transition-colors"
                                          >
                                            {/* 節タイトル */}
                                            <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                                              <span className="text-[11px] font-semibold font-mono text-zinc-400 tabular-nums shrink-0 w-7">
                                                {cIdx + 1}.{sIdx + 1}
                                              </span>
                                              <input
                                                type="text"
                                                value={section.title}
                                                onChange={(e) =>
                                                  handleUpdateSectionTitle(
                                                    chapter.id,
                                                    section.id,
                                                    e.target.value
                                                  )
                                                }
                                                placeholder="節のタイトルを入力"
                                                className="w-full min-w-0 px-2 py-1 rounded-md text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-transparent border border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 focus:border-zinc-400 dark:focus:border-zinc-600 focus:bg-white dark:focus:bg-zinc-800 focus:outline-hidden"
                                              />
                                            </div>

                                            {/* 例題数コントロール・自動連番範囲・操作 */}
                                            <div className="flex items-center justify-between sm:justify-end gap-3 w-full xl:w-auto pl-9 xl:pl-0 shrink-0 font-mono tabular-nums">
                                              <div className="flex items-center gap-1 w-[158px] shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleUpdateSectionCount(
                                                      chapter.id,
                                                      section.id,
                                                      itemCount - 1
                                                    )
                                                  }
                                                  disabled={itemCount <= 1}
                                                  aria-label={`${section.title} の数を1減らす`}
                                                  className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                                                >
                                                  <Minus className="w-3 h-3" />
                                                </button>
                                                <input
                                                  type="number"
                                                  min={1}
                                                  max={MAX_ITEMS_PER_SECTION}
                                                  aria-label={`${section.title} の${
                                                    draft.itemType === 'page' ? 'ページ数' : '例題数'
                                                  }`}
                                                  value={section.itemCount || ''}
                                                  onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                      e.preventDefault();
                                                      handleAddSection(chapter.id, itemCount);
                                                    }
                                                  }}
                                                  onChange={(e) => {
                                                    const val = parseInt(e.target.value, 10);
                                                    handleUpdateSectionCount(
                                                      chapter.id,
                                                      section.id,
                                                      Number.isFinite(val) ? val : 1
                                                    );
                                                  }}
                                                  className="w-14 px-1.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center text-zinc-900 dark:text-zinc-100 tabular-nums"
                                                  title="Enterキーで次の節を連続追加"
                                                />
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleUpdateSectionCount(
                                                      chapter.id,
                                                      section.id,
                                                      itemCount + 1
                                                    )
                                                  }
                                                  className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
                                                  aria-label={`${section.title} の数を1増やす`}
                                                >
                                                  <Plus className="w-3 h-3" />
                                                </button>
                                                <span className="font-sans text-[11px] text-zinc-500 dark:text-zinc-400 pl-0.5">
                                                  {countUnitLabel}
                                                </span>
                                              </div>

                                              <div className="w-28 text-right text-[11px] truncate shrink-0 text-zinc-600 dark:text-zinc-300 font-medium">
                                                {rangeText}
                                              </div>

                                              <div className="flex items-center justify-end gap-0.5 w-[96px] shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleDuplicateSection(chapter.id, section)
                                                  }
                                                  className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                                  title="同じ数で節を複製"
                                                >
                                                  <Copy className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={sIdx === 0}
                                                  onClick={() =>
                                                    handleMoveSection(chapter.id, sIdx, -1)
                                                  }
                                                  className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                                                  title="節を上へ"
                                                >
                                                  <ArrowUp className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={sIdx === chapter.sections.length - 1}
                                                  onClick={() =>
                                                    handleMoveSection(chapter.id, sIdx, 1)
                                                  }
                                                  className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                                                  title="節を下へ"
                                                >
                                                  <ArrowDown className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleRemoveSection(chapter.id, section.id)
                                                  }
                                                  className="p-1 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                                  title="節を削除"
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>

                                    {/* 節追加インライン行 */}
                                    <button
                                      type="button"
                                      onClick={() => handleAddSection(chapter.id)}
                                      className="w-full text-left px-4 py-2 border-t border-zinc-100 dark:border-zinc-800/60 text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors cursor-pointer font-mono tabular-nums flex items-center space-x-1.5"
                                    >
                                      <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                                      <span className="font-sans">
                                        『{chapter.title}』に節を追加（次の連番:{' '}
                                        <span className="font-mono">
                                          {buildItemLabel(
                                            draft.itemType,
                                            draft.prefix,
                                            draft.suffix,
                                            nextSectionStart
                                          )}
                                          〜
                                        </span>
                                        ）
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 右ペイン：ライブ生徒表示イメージ（タブ切替不要） */}
                {showLiveStudentDrawer && (
                  <aside className="lg:col-span-4 p-4 bg-zinc-50/70 dark:bg-zinc-900/60 border-t lg:border-t-0 border-zinc-200 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        生徒側の表示イメージ
                      </span>
                      <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {bookCategory === 'textbook'
                          ? '範囲案内のみ'
                          : `${draftStats.itemCount}${countUnitLabel}`}
                      </span>
                    </div>

                    {bookCategory === 'textbook' ? (
                      <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        教科書区分のため、生徒のタスク範囲編集には表示されず、テスト範囲案内文に「
                        {bookTitle || selectedMaterial.name}{' '}
                        {buildItemLabel(
                          draft.itemType,
                          draft.prefix,
                          draft.suffix,
                          draft.initialStartNumber || 1
                        )}
                        〜」のように表示されます。
                      </div>
                    ) : compiledPreviewStructure.chapters.length === 0 ? (
                      <div className="p-4 rounded-lg bg-white dark:bg-zinc-900 border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-[11px] text-zinc-400">
                        章・節を追加するとここに生徒側の問題タイル表示イメージがリアルタイムで反映されます。
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
                        {compiledPreviewStructure.chapters.map((ch) => (
                          <div
                            key={ch.id}
                            className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                              <span className="truncate">{ch.title}</span>
                              <span className="font-mono tabular-nums font-normal text-zinc-400 shrink-0">
                                {ch.sections.reduce((acc, s) => acc + s.items.length, 0)}
                                {countUnitLabel}
                              </span>
                            </div>

                            {ch.sections.map((sec) => {
                              const visibleItems = sec.items.slice(0, 6);
                              const remaining = sec.items.length - visibleItems.length;
                              return (
                                <div key={sec.id} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500 tabular-nums">
                                    <span className="truncate">{sec.title}</span>
                                    <span className="font-mono shrink-0">
                                      {sec.items[0]?.label}〜
                                      {sec.items[sec.items.length - 1]?.label}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-1 font-mono tabular-nums">
                                    {visibleItems.map((it) => {
                                      const parts = splitItemLabelForResponsive(it.label);
                                      return (
                                        <span
                                          key={it.id}
                                          title={it.label}
                                          className="h-[28px] px-1.5 rounded border text-[10px] font-semibold flex items-center justify-center overflow-hidden whitespace-nowrap"
                                          style={{
                                            backgroundColor: `${accentColor}16`,
                                            color: accentColor,
                                            borderColor: `${accentColor}40`,
                                          }}
                                        >
                                          <span className="truncate">
                                            {parts.hasPrefix ? (
                                              <>
                                                <span className="hidden sm:inline">
                                                  {parts.prefix}
                                                </span>
                                                <span>{parts.core}</span>
                                                {parts.suffix && (
                                                  <span className="hidden sm:inline">
                                                    {parts.suffix}
                                                  </span>
                                                )}
                                              </>
                                            ) : (
                                              it.label
                                            )}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                  {remaining > 0 && (
                                    <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                                      …ほか {remaining}
                                      {countUnitLabel}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </aside>
                )}
              </div>
              )}
                {/* 最下部：静かな削除アクション */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 mt-auto shrink-0 bg-white dark:bg-zinc-900">
                  {confirmDeleteId === selectedMaterial.id ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-[11px] text-zinc-600 dark:text-zinc-400 mr-1">
                        この教材を削除しますか？
                      </span>
                      <button
                        type="button"
                        onClick={() => handleConfirmDeleteSelected(selectedMaterial.id)}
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

      {/* 新規教材登録モーダル（案B準拠 2カラム・固定ヘッダー/フッター構成） */}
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

                  {/* 右カラム: 基本情報・配信対象（学年 / 文理 / 選択科目） */}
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
