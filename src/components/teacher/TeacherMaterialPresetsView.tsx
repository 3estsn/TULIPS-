/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  Info,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import {
  MATERIAL_PRESET_DEFINITIONS,
  MAX_PRESET_MATERIAL_IDS,
  Material,
  MaterialPreset,
  MaterialPresetDefinition,
  MaterialPresetGradeScope,
  MaterialPresetId,
  STUDENT_COURSE_PATTERNS,
  Subject,
  formatMaterialPresetsSummary,
  getMaterialCategory,
  getMaterialPresetDefinition,
  getParentPresetIdsForBlock,
} from '../../domain/models/index.ts';
import { MaterialCover } from '../student/record/MaterialCover.tsx';

interface TeacherMaterialPresetsViewProps {
  masterMaterials: Material[];
  subjects: Subject[];
  presets: MaterialPreset[];
  hasSavedPresets: boolean;
  accentColor: string;
  accentForeground: string;
  initialPresetId?: MaterialPresetId | null;
  onSavePreset: (presetId: MaterialPresetId, materialIds: string[]) => Promise<void>;
  onInitializeAllPresets: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onRequestCreateMaterial?: () => void;
}

type PresetViewMode = 'edit' | 'preview';

type PendingNavAction =
  | { type: 'grade'; grade: MaterialPresetGradeScope }
  | { type: 'preset'; presetId: MaterialPresetId }
  | { type: 'mode'; mode: PresetViewMode };

const GRADE_TABS: readonly { id: MaterialPresetGradeScope; label: string }[] = [
  { id: 'all', label: '全学年' },
  { id: 1, label: '1年' },
  { id: 2, label: '2年' },
  { id: 3, label: '3年' },
];

function getDefaultPresetIdForGrade(grade: MaterialPresetGradeScope): MaterialPresetId {
  if (grade === 'all') return 'all_common';
  if (grade === 1) return 'g1_common';
  if (grade === 2) return 'g2_common';
  return 'g3_common';
}

function areStringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const TeacherMaterialPresetsView: React.FC<TeacherMaterialPresetsViewProps> = ({
  masterMaterials,
  subjects,
  presets,
  hasSavedPresets,
  accentColor,
  accentForeground,
  initialPresetId,
  onSavePreset,
  onInitializeAllPresets,
  onDirtyChange,
  onRequestCreateMaterial,
}) => {
  const initialDef = initialPresetId ? getMaterialPresetDefinition(initialPresetId) : null;

  const [selectedGrade, setSelectedGrade] = useState<MaterialPresetGradeScope>(
    initialDef ? initialDef.grade : 2
  );
  const [selectedPresetId, setSelectedPresetId] = useState<MaterialPresetId>(
    initialDef ? initialDef.id : 'g2_common'
  );
  const [viewMode, setViewMode] = useState<PresetViewMode>('edit');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('g2_hum_jh');

  // ブロック内絞り込み
  const [blockSearch, setBlockSearch] = useState<string>('');
  const [blockSubjectFilter, setBlockSubjectFilter] = useState<string>('all');

  // 下書き（明示的な保存ボタンで1回書込）
  const [draftMaterialIds, setDraftMaterialIds] = useState<string[]>([]);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(false);
  const [pendingNav, setPendingNav] = useState<PendingNavAction | null>(null);

  // 通知
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // 一括追加モーダル
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [modalSearch, setModalSearch] = useState<string>('');
  const [modalSubjectFilter, setModalSubjectFilter] = useState<string>('all');
  const [modalUnassignedOnly, setModalUnassignedOnly] = useState<boolean>(false);
  const [modalCheckedIds, setModalCheckedIds] = useState<Set<string>>(new Set());

  const materialMap = useMemo(
    () => new Map(masterMaterials.map((m) => [m.id, m])),
    [masterMaterials]
  );
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );
  const presetMap = useMemo(
    () => new Map(presets.map((p) => [p.id, p])),
    [presets]
  );

  // 外部からの初期ブロック指定（編集パネルの「プリセットで編集 →」など）を反映
  const appliedInitialRef = React.useRef<MaterialPresetId | null | undefined>(undefined);
  useEffect(() => {
    if (!initialPresetId || appliedInitialRef.current === initialPresetId) return;
    appliedInitialRef.current = initialPresetId;
    const def = getMaterialPresetDefinition(initialPresetId);
    setSelectedGrade(def.grade);
    setSelectedPresetId(def.id);
    setViewMode('edit');
    setPendingNav(null);
  }, [initialPresetId]);

  const savedSelectedIds = useMemo(() => {
    const raw = presetMap.get(selectedPresetId)?.materialIds || [];
    return raw.filter((id) => materialMap.has(id));
  }, [presetMap, selectedPresetId, materialMap]);

  // 選択中ブロックが変わった、または未編集の状態で外部からプリセットが更新されたら下書きを同期
  const isDirtyRef = React.useRef(isDirty);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    if (!isDirtyRef.current) {
      setDraftMaterialIds(savedSelectedIds);
    }
  }, [savedSelectedIds]);

  useEffect(() => {
    setDraftMaterialIds(savedSelectedIds);
    setIsDirty(false);
    setBlockSearch('');
    setBlockSubjectFilter('all');
    setErrorMsg('');
    setPendingNav(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPresetId]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => {
      onDirtyChange?.(false);
    };
  }, [isDirty, onDirtyChange]);

  // Escapeキーで一括追加モーダルを閉じる
  useEffect(() => {
    if (!isAddModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isAddModalOpen]);

  const activeDef = useMemo(
    () => getMaterialPresetDefinition(selectedPresetId),
    [selectedPresetId]
  );

  const gradeBlockDefs = useMemo(
    () => MATERIAL_PRESET_DEFINITIONS.filter((d) => d.grade === selectedGrade),
    [selectedGrade]
  );

  // 各ブロックの有効冊数（存在する学校教材のみカウント、編集中ブロックは下書き冊数）
  const blockCountMap = useMemo(() => {
    const map = new Map<MaterialPresetId, number>();
    for (const def of MATERIAL_PRESET_DEFINITIONS) {
      if (def.id === selectedPresetId && isDirty) {
        map.set(def.id, draftMaterialIds.filter((id) => materialMap.has(id)).length);
      } else {
        const ids = presetMap.get(def.id)?.materialIds || [];
        map.set(def.id, ids.filter((id) => materialMap.has(id)).length);
      }
    }
    return map;
  }, [presetMap, selectedPresetId, isDirty, draftMaterialIds, materialMap]);

  // 上位ブロック（生徒画面で自動合算されるブロック）
  const parentBlockInfo = useMemo(() => {
    const parentIds = getParentPresetIdsForBlock(selectedPresetId);
    const parentMaterialOrigin = new Map<string, string[]>();
    const summaries: Array<{ id: MaterialPresetId; shortLabel: string; count: number }> = [];

    for (const pid of parentIds) {
      const def = getMaterialPresetDefinition(pid);
      const ids = (presetMap.get(pid)?.materialIds || []).filter((id) => materialMap.has(id));
      summaries.push({ id: pid, shortLabel: def.shortLabel, count: ids.length });
      for (const mid of ids) {
        const prev = parentMaterialOrigin.get(mid);
        if (prev) {
          prev.push(def.shortLabel);
        } else {
          parentMaterialOrigin.set(mid, [def.shortLabel]);
        }
      }
    }
    return { summaries, parentMaterialOrigin };
  }, [selectedPresetId, presetMap, materialMap]);

  // 下書きを仮想反映した全プリセット（モーダル内の「未割当のみ」判定に使用）
  const effectivePresetsWithDraft = useMemo(() => {
    if (!isDirty) return presets;
    return presets.map((p) =>
      p.id === selectedPresetId ? { ...p, materialIds: draftMaterialIds } : p
    );
  }, [presets, isDirty, selectedPresetId, draftMaterialIds]);

  const draftMaterials = useMemo(() => {
    const list: Material[] = [];
    for (const id of draftMaterialIds) {
      const mat = materialMap.get(id);
      if (mat) list.push(mat);
    }
    return list;
  }, [draftMaterialIds, materialMap]);

  const filteredDraftMaterials = useMemo(() => {
    const q = blockSearch.trim().toLowerCase();
    return draftMaterials.filter((mat) => {
      if (blockSubjectFilter !== 'all' && mat.subjectId !== blockSubjectFilter) return false;
      if (q) {
        const subName = subjectMap.get(mat.subjectId)?.name || '';
        const isbn = mat.isbn || '';
        if (!`${mat.name} ${subName} ${isbn}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [draftMaterials, blockSearch, blockSubjectFilter, subjectMap]);

  const unassignedCount = useMemo(() => {
    const assigned = new Set<string>();
    for (const p of presets) {
      for (const id of p.materialIds) assigned.add(id);
    }
    return masterMaterials.filter((m) => !assigned.has(m.id)).length;
  }, [presets, masterMaterials]);

  const draftIdSet = useMemo(() => new Set(draftMaterialIds), [draftMaterialIds]);

  // 一括追加モーダル候補（現在このブロックに入っていない学校教材）
  const modalCandidates = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return masterMaterials
      .filter((mat) => !draftIdSet.has(mat.id))
      .filter((mat) => {
        if (modalSubjectFilter !== 'all' && mat.subjectId !== modalSubjectFilter) return false;
        if (modalUnassignedOnly) {
          const summary = formatMaterialPresetsSummary(mat.id, effectivePresetsWithDraft);
          if (!summary.isUnassigned) return false;
        }
        if (q) {
          const subName = subjectMap.get(mat.subjectId)?.name || '';
          const isbn = mat.isbn || '';
          if (!`${mat.name} ${subName} ${isbn}`.toLowerCase().includes(q)) return false;
        }
        return true;
      });
  }, [
    masterMaterials,
    draftIdSet,
    modalSearch,
    modalSubjectFilter,
    modalUnassignedOnly,
    effectivePresetsWithDraft,
    subjectMap,
  ]);

  // コース別プレビュー用データ
  const activeCourse = useMemo(
    () => STUDENT_COURSE_PATTERNS.find((c) => c.id === selectedCourseId) || STUDENT_COURSE_PATTERNS[0],
    [selectedCourseId]
  );

  const coursePreviewData = useMemo(() => {
    const seen = new Set<string>();
    let duplicateSkippedCount = 0;
    const sections = activeCourse.presetIds.map((pid) => {
      const def = getMaterialPresetDefinition(pid);
      const rawIds =
        pid === selectedPresetId && isDirty
          ? draftMaterialIds
          : presetMap.get(pid)?.materialIds || [];
      const items: Material[] = [];
      let hiddenDupCount = 0;
      for (const mid of rawIds) {
        const mat = materialMap.get(mid);
        if (!mat) continue;
        if (seen.has(mid)) {
          duplicateSkippedCount += 1;
          hiddenDupCount += 1;
          continue;
        }
        seen.add(mid);
        items.push(mat);
      }
      return { def, items, hiddenDupCount };
    });
    return {
      totalUnique: seen.size,
      duplicateSkippedCount,
      sections,
    };
  }, [activeCourse, presetMap, materialMap, selectedPresetId, isDirty, draftMaterialIds]);

  const updateDraft = (nextIds: string[]) => {
    const deduped = Array.from(new Set(nextIds)).slice(0, MAX_PRESET_MATERIAL_IDS);
    setDraftMaterialIds(deduped);
    setIsDirty(!areStringArraysEqual(deduped, savedSelectedIds));
    setErrorMsg('');
  };

  const handleRemoveFromDraft = (materialId: string) => {
    updateDraft(draftMaterialIds.filter((id) => id !== materialId));
  };

  const handleRevertDraft = () => {
    setDraftMaterialIds(savedSelectedIds);
    setIsDirty(false);
    setErrorMsg('');
    setPendingNav(null);
  };

  const executeSave = async (): Promise<boolean> => {
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onSavePreset(selectedPresetId, draftMaterialIds);
      setIsDirty(false);
      setSuccessMsg(`『${activeDef.label}』を保存しました（生徒画面へリアルタイム反映されます）`);
      setTimeout(() => setSuccessMsg(''), 4000);
      return true;
    } catch (err) {
      console.error(err);
      setErrorMsg(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : '保存中にエラーが発生しました。権限または接続状態を確認してください。'
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleInitializeAll = async () => {
    if (isInitializing || isSaving) return;
    setIsInitializing(true);
    setErrorMsg('');
    try {
      await onInitializeAllPresets();
      setIsDirty(false);
      setSuccessMsg('既存の教材設定から16ブロックの初期プリセットを確定・保存しました');
      setTimeout(() => setSuccessMsg(''), 4500);
    } catch (err) {
      console.error(err);
      setErrorMsg(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : '初期プリセットの保存中にエラーが発生しました。権限または接続状態を確認してください。'
      );
    } finally {
      setIsInitializing(false);
    }
  };

  const applyNavAction = (action: PendingNavAction) => {
    setPendingNav(null);
    if (action.type === 'grade') {
      setSelectedGrade(action.grade);
      setSelectedPresetId(getDefaultPresetIdForGrade(action.grade));
    } else if (action.type === 'preset') {
      const def = getMaterialPresetDefinition(action.presetId);
      setSelectedGrade(def.grade);
      setSelectedPresetId(def.id);
    } else if (action.type === 'mode') {
      setViewMode(action.mode);
      if (action.mode === 'preview' && (selectedGrade === 1 || selectedGrade === 2 || selectedGrade === 3)) {
        const firstForGrade = STUDENT_COURSE_PATTERNS.find((c) => c.grade === selectedGrade);
        if (firstForGrade) setSelectedCourseId(firstForGrade.id);
      }
    }
  };

  const requestNavAction = (action: PendingNavAction) => {
    if (action.type === 'grade' && action.grade === selectedGrade) return;
    if (action.type === 'preset' && action.presetId === selectedPresetId) return;
    if (action.type === 'mode' && action.mode === viewMode) return;

    if (isDirty) {
      setPendingNav(action);
      return;
    }
    applyNavAction(action);
  };

  const handleJumpToBlockFromPreview = (presetId: MaterialPresetId) => {
    const def = getMaterialPresetDefinition(presetId);
    setSelectedGrade(def.grade);
    setSelectedPresetId(def.id);
    setViewMode('edit');
  };

  const handleOpenAddModal = () => {
    setModalSearch('');
    setModalSubjectFilter('all');
    setModalUnassignedOnly(false);
    setModalCheckedIds(new Set());
    setIsAddModalOpen(true);
  };

  const toggleModalCheck = (materialId: string) => {
    setModalCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(materialId)) {
        next.delete(materialId);
      } else {
        if (draftMaterialIds.length + next.size >= MAX_PRESET_MATERIAL_IDS) {
          return prev;
        }
        next.add(materialId);
      }
      return next;
    });
  };

  const handleApplyModalAdditions = () => {
    if (modalCheckedIds.size > 0) {
      const orderedAdditions = masterMaterials
        .filter((m) => modalCheckedIds.has(m.id))
        .map((m) => m.id);
      updateDraft([...draftMaterialIds, ...orderedAdditions]);
    }
    setIsAddModalOpen(false);
  };

  const remainingCapacity = Math.max(0, MAX_PRESET_MATERIAL_IDS - draftMaterialIds.length);
  const hasLeftRail = selectedGrade === 2 || selectedGrade === 3;

  const groupedRailDefs = useMemo(() => {
    if (!hasLeftRail) return [];
    const common = gradeBlockDefs.filter((d) => d.group === 'common');
    const humanities = gradeBlockDefs.filter((d) => d.group === 'humanities');
    const science = gradeBlockDefs.filter((d) => d.group === 'science');
    return [
      { key: 'common', heading: '学年共通', items: common },
      { key: 'humanities', heading: '文系', items: humanities },
      { key: 'science', heading: '理系', items: science },
    ];
  }, [hasLeftRail, gradeBlockDefs]);

  const renderRailButton = (def: MaterialPresetDefinition) => {
    const active = def.id === selectedPresetId;
    const count = blockCountMap.get(def.id) ?? 0;
    const showDirtyDot = active && isDirty;
    return (
      <button
        key={def.id}
        type="button"
        onClick={() => requestNavAction({ type: 'preset', presetId: def.id })}
        aria-current={active ? 'true' : undefined}
        className={`w-full text-left px-3 py-2 rounded-md flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
          active
            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-bold'
            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 font-medium'
        }`}
      >
        <span className="truncate">{def.label}</span>
        <span
          className={`font-mono tabular-nums text-[11px] shrink-0 whitespace-nowrap ${
            active ? 'opacity-85' : 'text-zinc-400 dark:text-zinc-500'
          }`}
        >
          {showDirtyDot ? '未保存 · ' : ''}
          {count}冊
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3.5 text-xs sm:text-sm">
      {/* 初回移行案内（未保存時のみ表示・自動書き込みなし） */}
      {!hasSavedPresets && (
        <div className="px-3.5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-start sm:items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 min-w-0">
            <Info className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              既存の教材設定（学年・文理・選択科目）から初期プリセットを表示しています。内容を確認のうえ確定するとプリセット管理へ切り替わります（未割当 {unassignedCount}冊）。
            </span>
          </div>
          <button
            type="button"
            disabled={isInitializing || isSaving}
            onClick={handleInitializeAll}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 self-end sm:self-auto"
          >
            {isInitializing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>この内容で確定・保存</span>
          </button>
        </div>
      )}

      {/* 通知バナー */}
      {successMsg && (
        <div className="px-3.5 py-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="break-words">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
            aria-label="通知を閉じる"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2 text-xs font-medium">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="break-words">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
            aria-label="エラーを閉じる"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 未保存ガード（アプリ内確認バナー） */}
      {pendingNav && (
        <div className="px-3.5 py-2.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-100 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">未保存の変更があります</div>
              <div className="text-[11px] opacity-90 mt-0.5">
                『{activeDef.label}』の変更を保存してから移動しますか？
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isSaving}
              onClick={async () => {
                const target = pendingNav;
                const ok = await executeSave();
                if (ok && target) applyNavAction(target);
              }}
              className="px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              保存して移動
            </button>
            <button
              type="button"
              onClick={() => {
                const target = pendingNav;
                handleRevertDraft();
                if (target) applyNavAction(target);
              }}
              className="px-2.5 py-1.5 rounded-md border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 bg-white dark:bg-zinc-900 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              破棄して移動
            </button>
            <button
              type="button"
              onClick={() => setPendingNav(null)}
              className="px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              編集を続ける
            </button>
          </div>
        </div>
      )}

      {/* メインワークスペース（単一エレベーション・ヘアライン分割） */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
        {/* 上部コントロールバー：学年セグメント ＋ 編集/プレビュー切替 */}
        <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2.5">
          {viewMode === 'edit' ? (
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs">
              {GRADE_TABS.map((tab) => {
                const active = selectedGrade === tab.id;
                return (
                  <button
                    key={String(tab.id)}
                    type="button"
                    onClick={() => requestNavAction({ type: 'grade', grade: tab.id })}
                    className={`px-3 py-1.5 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              コース別プレビュー（全9通りの自動合算結果を確認）
            </div>
          )}

          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => requestNavAction({ type: 'mode', mode: 'edit' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'edit'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>ブロック編集</span>
            </button>
            <button
              type="button"
              onClick={() => requestNavAction({ type: 'mode', mode: 'preview' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>コース別プレビュー</span>
            </button>
          </div>
        </div>

        {viewMode === 'edit' ? (
          <div className={hasLeftRail ? 'grid grid-cols-1 lg:grid-cols-12' : ''}>
            {/* モバイル／タブレット用ブロック選択セレクト（2・3年のみ） */}
            {hasLeftRail && (
              <div className="lg:hidden px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                  編集するブロック
                </label>
                <select
                  aria-label="編集するブロック"
                  value={selectedPresetId}
                  onChange={(e) =>
                    requestNavAction({
                      type: 'preset',
                      presetId: e.target.value as MaterialPresetId,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold cursor-pointer"
                >
                  {groupedRailDefs.map((group) => (
                    <optgroup key={group.key} label={group.heading}>
                      {group.items.map((def) => (
                        <option key={def.id} value={def.id}>
                          {def.label}（{blockCountMap.get(def.id) ?? 0}冊）
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}

            {/* デスクトップ左レール（2・3年のみ7ブロック表示） */}
            {hasLeftRail && (
              <aside className="hidden lg:block lg:col-span-3 xl:col-span-3 border-r border-zinc-200 dark:border-zinc-800 p-3 space-y-4 bg-zinc-50/30 dark:bg-zinc-900/50">
                {groupedRailDefs.map((group) => (
                  <div key={group.key} className="space-y-1">
                    <div className="px-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      {group.heading}
                    </div>
                    <div className="space-y-0.5">{group.items.map(renderRailButton)}</div>
                  </div>
                ))}
              </aside>
            )}

            {/* 右キャンバス（ブロック詳細・所属教材リスト） */}
            <div className={hasLeftRail ? 'lg:col-span-9 flex flex-col min-w-0' : 'flex flex-col min-w-0'}>
              {/* ブロック見出し & アクション */}
              <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
                      {activeDef.label}
                    </h2>
                    <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {draftMaterials.length}冊
                    </span>
                    {isDirty && (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        · 未保存の変更あり
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {activeDef.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={remainingCapacity <= 0}
                    onClick={handleOpenAddModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>教材を追加</span>
                  </button>

                  {isDirty && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleRevertDraft}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>戻す</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!isDirty || isSaving}
                    onClick={executeSave}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-opacity hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                    style={{ backgroundColor: accentColor, color: accentForeground }}
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{isSaving ? '保存中...' : '変更を保存'}</span>
                  </button>
                </div>
              </div>

              {/* ブロック内絞り込み */}
              {draftMaterials.length > 0 && (
                <div className="px-4 py-2 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center gap-2 bg-zinc-50/30 dark:bg-zinc-900">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={blockSearch}
                      onChange={(e) => setBlockSearch(e.target.value)}
                      placeholder="このブロック内を絞り込み..."
                      className="w-full pl-8 pr-7 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden focus:border-zinc-400 dark:focus:border-zinc-500"
                    />
                    {blockSearch && (
                      <button
                        type="button"
                        onClick={() => setBlockSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        aria-label="検索をクリア"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="ブロック内の教科で絞り込み"
                    value={blockSubjectFilter}
                    onChange={(e) => setBlockSubjectFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium cursor-pointer shrink-0"
                  >
                    <option value="all">全教科</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 ml-auto whitespace-nowrap">
                    {filteredDraftMaterials.length} / {draftMaterials.length}冊
                  </span>
                </div>
              )}

              {/* 所属教材リスト */}
              {draftMaterials.length === 0 ? (
                <div className="px-6 py-14 text-center space-y-3">
                  <BookOpen className="w-7 h-7 text-zinc-300 dark:text-zinc-600 mx-auto" />
                  <div className="space-y-1">
                    <div className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-200">
                      このブロックにはまだ教材が登録されていません
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {masterMaterials.length === 0
                        ? '先に「新規教材を登録」から学校指定教材を作成してください。'
                        : '「教材を追加」から複数の学校指定教材をまとめて割り当てられます。'}
                    </p>
                  </div>
                  {masterMaterials.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>教材を追加</span>
                    </button>
                  ) : onRequestCreateMaterial ? (
                    <button
                      type="button"
                      onClick={onRequestCreateMaterial}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: accentColor, color: accentForeground }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>新規教材を登録</span>
                    </button>
                  ) : null}
                </div>
              ) : filteredDraftMaterials.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    条件に一致する教材がありません。
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBlockSearch('');
                      setBlockSubjectFilter('all');
                    }}
                    className="px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    絞り込みを解除
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredDraftMaterials.map((mat) => {
                    const sub = subjectMap.get(mat.subjectId);
                    const cat = getMaterialCategory(mat);
                    const parentOrigins = parentBlockInfo.parentMaterialOrigin.get(mat.id);
                    return (
                      <li
                        key={mat.id}
                        className="px-4 py-2.5 flex items-center gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors"
                      >
                        <MaterialCover material={mat} subject={sub} size="xs" />
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {mat.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                              <span
                                className="w-1.5 h-1.5 rounded-[2px] shrink-0"
                                style={{ backgroundColor: sub?.color || '#71717a' }}
                                aria-hidden="true"
                              />
                              <span>{sub?.name || 'その他'}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{cat === 'workbook' ? '演習教材' : '教科書'}</span>
                            {parentOrigins && parentOrigins.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-amber-400">
                                  {parentOrigins.join('・')}に含まれています（重複）
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromDraft(mat.id)}
                          aria-label={`${mat.name}をこのブロックから外す`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>外す</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* 上位ブロック自動合算の静かな注記 */}
              {parentBlockInfo.summaries.length > 0 && (
                <div className="mt-auto px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/60 flex items-start gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Info className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                  <span>
                    上位ブロック（
                    {parentBlockInfo.summaries.map((s, idx) => (
                      <React.Fragment key={s.id}>
                        {idx > 0 && ' · '}
                        <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {s.shortLabel} {s.count}冊
                        </span>
                      </React.Fragment>
                    ))}
                    ）は生徒画面で自動的に合算されます。
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* コース別プレビュー（全9通り） */
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <div className="p-4 space-y-2.5 bg-zinc-50/30 dark:bg-zinc-900">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                確認する生徒コース
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STUDENT_COURSE_PATTERNS.map((course) => {
                  const active = course.id === activeCourse.id;
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => setSelectedCourseId(course.id)}
                      className={`px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {course.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
                    {activeCourse.label}
                  </h2>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    生徒個人の追加・非表示設定を除いた標準表示リストです。重複する教材は自動で1冊にまとめられます
                    {coursePreviewData.duplicateSkippedCount > 0
                      ? `（重複 ${coursePreviewData.duplicateSkippedCount}件を省略）`
                      : ''}
                    。
                  </p>
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                  合計 {coursePreviewData.totalUnique}冊
                </div>
              </div>

              <div className="space-y-4">
                {coursePreviewData.sections.map(({ def, items, hiddenDupCount }) => (
                  <section key={def.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-zinc-200 dark:border-zinc-800">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">
                          {def.label}
                        </h3>
                        <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {items.length}冊
                          {hiddenDupCount > 0 ? `（他重複 ${hiddenDupCount}）` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJumpToBlockFromPreview(def.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>ブロックを編集</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    {items.length === 0 ? (
                      <div className="py-2 text-xs text-zinc-400 dark:text-zinc-500">
                        該当する教材はありません
                      </div>
                    ) : (
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                        {items.map((mat) => {
                          const sub = subjectMap.get(mat.subjectId);
                          const cat = getMaterialCategory(mat);
                          return (
                            <li key={mat.id} className="py-2 flex items-center gap-3">
                              <MaterialCover material={mat} subject={sub} size="xs" />
                              <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
                                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {mat.name}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                                  <span
                                    className="w-1.5 h-1.5 rounded-[2px] shrink-0"
                                    style={{ backgroundColor: sub?.color || '#71717a' }}
                                    aria-hidden="true"
                                  />
                                  <span>{sub?.name || 'その他'}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{cat === 'workbook' ? '演習教材' : '教科書'}</span>
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 教材を一括追加モーダル */}
      {isAddModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 text-xs sm:text-sm"
            onClick={() => setIsAddModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="preset-add-materials-title"
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-lg sm:rounded-lg max-w-2xl w-full max-h-[88dvh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* ヘッダー */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3
                    id="preset-add-materials-title"
                    className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate"
                  >
                    『{activeDef.label}』へ教材を追加
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    追加する学校指定教材にチェックを入れて「下書きに反映」を押してください。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer shrink-0"
                  aria-label="閉じる"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 絞り込み */}
              <div className="px-4 sm:px-5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900 flex flex-wrap items-center gap-2 shrink-0">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="教材名・教科・ISBNで検索..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-hidden focus:border-zinc-400"
                  />
                  {modalSearch && (
                    <button
                      type="button"
                      onClick={() => setModalSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                      aria-label="検索をクリア"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="教科で絞り込み"
                  value={modalSubjectFilter}
                  onChange={(e) => setModalSubjectFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium cursor-pointer shrink-0"
                >
                  <option value="all">全教科</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <label className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={modalUnassignedOnly}
                    onChange={(e) => setModalUnassignedOnly(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-zinc-300 dark:border-zinc-600 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                  />
                  <span>未割当のみ</span>
                </label>
              </div>

              {/* 候補一覧 */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                {modalCandidates.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <div>追加できる教材がありません。</div>
                    {(modalSearch || modalSubjectFilter !== 'all' || modalUnassignedOnly) && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalSearch('');
                          setModalSubjectFilter('all');
                          setModalUnassignedOnly(false);
                        }}
                        className="px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        絞り込みを解除
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {modalCandidates.map((mat) => {
                      const sub = subjectMap.get(mat.subjectId);
                      const cat = getMaterialCategory(mat);
                      const checked = modalCheckedIds.has(mat.id);
                      const atCap = !checked && modalCheckedIds.size >= remainingCapacity;
                      const parentOrigins = parentBlockInfo.parentMaterialOrigin.get(mat.id);
                      const summary = formatMaterialPresetsSummary(mat.id, effectivePresetsWithDraft);

                      return (
                        <li key={mat.id}>
                          <button
                            type="button"
                            disabled={atCap}
                            onClick={() => toggleModalCheck(mat.id)}
                            aria-pressed={checked}
                            className={`w-full text-left px-4 sm:px-5 py-2.5 min-h-[56px] flex items-center gap-3 transition-colors ${
                              atCap
                                ? 'opacity-45 cursor-not-allowed'
                                : checked
                                ? 'bg-zinc-100/80 dark:bg-zinc-800/70 cursor-pointer'
                                : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-[3px] border flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                  : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900'
                              }`}
                              aria-hidden="true"
                            >
                              {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </span>
                            <MaterialCover material={mat} subject={sub} size="xs" />
                            <div className="flex-1 min-w-0">
                              <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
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
                                <span>{cat === 'workbook' ? '演習' : '教科書'}</span>
                                <span aria-hidden="true">·</span>
                                {parentOrigins && parentOrigins.length > 0 ? (
                                  <span className="text-amber-600 dark:text-amber-400">
                                    {parentOrigins.join('・')}に含まれています（重複）
                                  </span>
                                ) : (
                                  <span
                                    className={
                                      summary.isUnassigned
                                        ? 'text-zinc-400 dark:text-zinc-500'
                                        : 'text-zinc-600 dark:text-zinc-300'
                                    }
                                    title={summary.title}
                                  >
                                    {summary.text}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* 固定フッター */}
              <div className="px-4 sm:px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
                <div className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                  選択中: <span className="font-bold">{modalCheckedIds.size}</span>冊
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-3.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    disabled={modalCheckedIds.size === 0}
                    onClick={handleApplyModalAdditions}
                    className="px-4 py-2 rounded-md text-xs font-bold transition-opacity hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: accentColor, color: accentForeground }}
                  >
                    下書きに反映
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
