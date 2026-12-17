/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Trash2,
  BookOpen,
  Check,
  CheckCircle2,
  Layers,
  Edit2,
  Users,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Material,
  MaterialChapter,
  MaterialUnitItem,
  RegularTestTargetScope,
  RegularTestTask,
  User,
  calculateTaskPace,
  getMaterialPresetGrades,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import {
  getMaterialStructureStats,
  splitItemLabelForResponsive,
} from '../../utils/materialStructureUtils.ts';
import {
  buildTargetScopeFromSelectedItems,
  extractSelectedItemsByMaterialFromTask,
} from '../../utils/taskScopeResolver.ts';
import { getJstDateOffsetIso } from '../../utils/jstDate.ts';
import { TeacherMaterialStructureEditor } from './TeacherMaterialStructureEditor.tsx';

export const TeacherTasksView: React.FC = () => {
  const {
    tasks,
    subjects,
    materials,
    materialPresets,
    allStudentTasks,
    currentUser,
    currentJstDate,
    accentColor,
    accentForeground,
    refreshData,
    setMaterialEditorIntent,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'tasks' | 'materials'>('tasks');
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  const [title, setTitle] = useState<string>('2学期期末考査');
  const [subjectId, setSubjectId] = useState<string>('math');
  const [targetGrade, setTargetGrade] = useState<number>(() =>
    currentUser?.role === 'teacher' && currentUser?.grade ? currentUser.grade : 2
  );
  const [targetClass, setTargetClass] = useState<string>('全クラス');
  const [scope, setScope] = useState<string>('');
  const [deadline, setDeadline] = useState<string>(() => getJstDateOffsetIso(14));
  const [notes, setNotes] = useState<string>('');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [targetScopes, setTargetScopes] = useState<RegularTestTargetScope[]>([]);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // 演習教材の複数章選択→アコーディオン問題選択用ステート
  const [activePracticeMaterialId, setActivePracticeMaterialId] = useState<string>('');
  const [selectedChapterIdsByMaterial, setSelectedChapterIdsByMaterial] = useState<
    Record<string, string[]>
  >({});
  const [expandedAccordionChapters, setExpandedAccordionChapters] = useState<
    Record<string, boolean>
  >({});
  const [selectedItemIdsByMaterial, setSelectedItemIdsByMaterial] = useState<
    Record<string, Set<string>>
  >({});
  const [teacherSelectionMode, setTeacherSelectionMode] = useState<'range' | 'single'>('range');
  const [teacherRangeAnchorItemId, setTeacherRangeAnchorItemId] = useState<string | null>(null);
  const [scopeManuallyEdited, setScopeManuallyEdited] = useState<boolean>(false);
  const lastAutoPracticeScopeRef = useRef<string>('');

  // 未構造化教材・教科書用の補助数値範囲ステート
  const [rangeMaterialId, setRangeMaterialId] = useState<string>('');
  const [rangeStartNum, setRangeStartNum] = useState<string>('');
  const [rangeEndNum, setRangeEndNum] = useState<string>('');
  const [textbookMaterialId, setTextbookMaterialId] = useState<string>('');
  const [textbookStartPage, setTextbookStartPage] = useState<string>('');
  const [textbookEndPage, setTextbookEndPage] = useState<string>('');

  // 削除確認・進捗展開
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedProgressTaskId, setExpandedProgressTaskId] = useState<string | null>(null);
  const [students, setStudents] = useState<User[]>([]);

  useEffect(() => {
    const DEMO_IDS = new Set(['student-002', 'student-003', 'student-004', 'student-005', 'student-006']);
    const DEMO_NAMES = new Set(['田中 陽翔', '伊藤 葵', '渡辺 蓮', '小林 結衣', '高橋 湊']);
    services.authRepository
      .getStudentsList()
      .then((list) => {
        setStudents(
          list.filter((s) => !DEMO_IDS.has(s.id) && !DEMO_NAMES.has(s.name))
        );
      })
      .catch(() => {});
  }, [tasks]);

  // 教科・対象学年に応じた教材（演習教材 / 教科書 に分離、生徒個人教材は除外）
  const masterMaterials = useMemo(
    () => materials.filter((m) => m.createdByRole !== 'student'),
    [materials]
  );
  const subjectMaterials = useMemo(
    () =>
      masterMaterials.filter((m) => {
        if (m.subjectId !== subjectId) return false;
        if (selectedMaterialIds.includes(m.id) || targetScopes.some((ts) => ts.materialId === m.id)) {
          return true;
        }
        const presetGrades = getMaterialPresetGrades(m.id, materialPresets);
        if (presetGrades.length > 0) {
          return presetGrades.includes(targetGrade);
        }
        return true;
      }),
    [masterMaterials, materialPresets, subjectId, targetGrade, selectedMaterialIds, targetScopes]
  );
  const subjectPracticeMaterials = useMemo(
    () => subjectMaterials.filter((m) => isPracticeMaterial(m)),
    [subjectMaterials]
  );
  const subjectTextbooks = useMemo(
    () => subjectMaterials.filter((m) => !isPracticeMaterial(m)),
    [subjectMaterials]
  );

  // アクティブな演習教材と選択中の章・章内アイテム一覧
  const activePracticeMaterial = useMemo(
    () =>
      subjectPracticeMaterials.find((m) => m.id === activePracticeMaterialId) ||
      subjectPracticeMaterials[0],
    [subjectPracticeMaterials, activePracticeMaterialId]
  );

  const activeMaterialChapters = useMemo(() => {
    if (!activePracticeMaterial) return [];
    const stats = getMaterialStructureStats(activePracticeMaterial);
    if (!stats.isStructured) return [];
    return Array.isArray(activePracticeMaterial.structure?.chapters)
      ? activePracticeMaterial.structure!.chapters
      : [];
  }, [activePracticeMaterial]);

  const activeSelectedChapterIds = useMemo(() => {
    if (!activePracticeMaterial || activeMaterialChapters.length === 0) return [];
    const stored = selectedChapterIdsByMaterial[activePracticeMaterial.id];
    if (stored !== undefined) {
      return stored.filter((id) => activeMaterialChapters.some((ch) => ch.id === id));
    }
    const selSet = selectedItemIdsByMaterial[activePracticeMaterial.id];
    if (selSet && selSet.size > 0) {
      const matched = activeMaterialChapters
        .filter((ch) =>
          ch.sections.some((sec) => sec.items.some((it) => selSet.has(it.id)))
        )
        .map((ch) => ch.id);
      if (matched.length > 0) return matched;
    }
    return activeMaterialChapters[0] ? [activeMaterialChapters[0].id] : [];
  }, [
    activePracticeMaterial,
    activeMaterialChapters,
    selectedChapterIdsByMaterial,
    selectedItemIdsByMaterial,
  ]);

  const activeSelectedChapters = useMemo(() => {
    const idSet = new Set(activeSelectedChapterIds);
    return activeMaterialChapters.filter((ch) => idSet.has(ch.id));
  }, [activeMaterialChapters, activeSelectedChapterIds]);

  const displayedAccordionEntries = useMemo(() => {
    const list: {
      item: MaterialUnitItem;
      chapterId: string;
      chapterTitle: string;
      sectionTitle: string;
    }[] = [];
    for (const ch of activeSelectedChapters) {
      for (const sec of ch.sections || []) {
        for (const it of sec.items || []) {
          list.push({
            item: it,
            chapterId: ch.id,
            chapterTitle: ch.title,
            sectionTitle: sec.title,
          });
        }
      }
    }
    return list;
  }, [activeSelectedChapters]);

  const anchorAccordionEntry = useMemo(() => {
    if (!teacherRangeAnchorItemId) return null;
    return (
      displayedAccordionEntries.find((e) => e.item.id === teacherRangeAnchorItemId) || null
    );
  }, [displayedAccordionEntries, teacherRangeAnchorItemId]);

  const allAccordionsExpanded = useMemo(() => {
    if (activeSelectedChapters.length === 0) return true;
    return activeSelectedChapters.every((ch) => expandedAccordionChapters[ch.id] ?? true);
  }, [activeSelectedChapters, expandedAccordionChapters]);

  // 選択済み問題ID集合から生成される最新テキスト
  const currentAutoPracticeScopeText = useMemo(() => {
    return targetScopes
      .filter((ts) => (ts.itemIds?.length || 0) > 0 && ts.label)
      .map((ts) => {
        const matName =
          ts.materialName ||
          materials.find((m) => m.id === ts.materialId)?.name ||
          ts.materialId;
        return `『${matName}』${ts.label}`;
      })
      .join('、');
  }, [targetScopes, materials]);

  const resetForm = () => {
    setEditingTaskId(null);
    setTitle('2学期期末考査');
    setSubjectId('math');
    setTargetGrade(currentUser?.role === 'teacher' && currentUser?.grade ? currentUser.grade : 2);
    setTargetClass('全クラス');
    setScope('');
    setDeadline(getJstDateOffsetIso(14));
    setNotes('');
    setSelectedMaterialIds([]);
    setTargetScopes([]);
    setSelectedItemIdsByMaterial({});
    setActivePracticeMaterialId('');
    setSelectedChapterIdsByMaterial({});
    setExpandedAccordionChapters({});
    setTeacherRangeAnchorItemId(null);
    setScopeManuallyEdited(false);
    lastAutoPracticeScopeRef.current = '';
    setRangeMaterialId('');
    setRangeStartNum('');
    setRangeEndNum('');
    setTextbookMaterialId('');
    setTextbookStartPage('');
    setTextbookEndPage('');
    setFormError('');
  };

  const openCreateForm = () => {
    if (isFormOpen && !editingTaskId) {
      setIsFormOpen(false);
      return;
    }
    resetForm();
    setIsFormOpen(true);
  };

  const openEditForm = (task: RegularTestTask) => {
    setEditingTaskId(task.id);
    setTitle(task.title);
    setSubjectId(task.subjectId);
    setTargetGrade(task.targetGrade);
    setTargetClass(task.targetClass);
    setScope(task.scope);
    setDeadline(task.deadline);
    setNotes(task.notes || '');

    const restoredMap = extractSelectedItemsByMaterialFromTask(task, materials);
    setSelectedItemIdsByMaterial(restoredMap);
    const restoredMatIds = Object.keys(restoredMap);
    const initialMatId =
      restoredMatIds[0] ||
      task.targetScopes?.[0]?.materialId ||
      task.materialIds?.[0] ||
      '';
    setActivePracticeMaterialId(initialMatId);

    const nextChapterMap: Record<string, string[]> = {};
    const nextExpandMap: Record<string, boolean> = {};
    for (const [matId, itemSet] of Object.entries(restoredMap)) {
      const mat = materials.find((m) => m.id === matId);
      const chs = mat?.structure?.chapters || [];
      const matchedChIds = chs
        .filter((ch) => ch.sections.some((sec) => sec.items.some((it) => itemSet.has(it.id))))
        .map((ch) => ch.id);
      if (matchedChIds.length > 0) {
        nextChapterMap[matId] = matchedChIds;
        matchedChIds.forEach((cid) => {
          nextExpandMap[cid] = true;
        });
      }
    }
    setSelectedChapterIdsByMaterial(nextChapterMap);
    setExpandedAccordionChapters(nextExpandMap);

    const restoredScopes: RegularTestTargetScope[] = [];
    for (const [matId, itemSet] of Object.entries(restoredMap)) {
      const mat = materials.find((m) => m.id === matId);
      if (!mat) continue;
      const built = buildTargetScopeFromSelectedItems(mat, itemSet);
      if (built) restoredScopes.push(built);
    }
    const existingUnstructuredScopes = (task.targetScopes || []).filter(
      (ts) => !restoredMap[ts.materialId]
    );
    const mergedScopes = [...restoredScopes, ...existingUnstructuredScopes];
    setTargetScopes(mergedScopes.length > 0 ? mergedScopes : task.targetScopes ? [...task.targetScopes] : []);
    setSelectedMaterialIds(task.materialIds ? [...task.materialIds] : []);

    const autoStr = restoredScopes
      .filter((ts) => ts.label)
      .map((ts) => `『${ts.materialName}』${ts.label}`)
      .join('、');
    lastAutoPracticeScopeRef.current = autoStr;
    setScopeManuallyEdited(!!task.scope.trim() && autoStr !== task.scope.trim());
    setTeacherRangeAnchorItemId(null);
    setFormError('');
    setIsFormOpen(true);
  };

  const appendScopeText = (textToAppend: string) => {
    setScope((prev) => {
      const cleanPrev = prev.trim();
      if (!cleanPrev) return textToAppend;
      return `${cleanPrev}、${textToAppend}`;
    });
  };

  // 構造化教材の選択問題マップから targetScopes / selectedMaterialIds / scope を同期
  const syncStructuredSelections = (nextMap: Record<string, Set<string>>) => {
    setSelectedItemIdsByMaterial(nextMap);

    const structuredMatIds = new Set(
      materials
        .filter((m) => (m.structure?.chapters?.length || 0) > 0)
        .map((m) => m.id)
    );

    const nextStructuredScopes: RegularTestTargetScope[] = [];
    for (const mat of materials) {
      if (!structuredMatIds.has(mat.id)) continue;
      const itemSet = nextMap[mat.id];
      if (!itemSet || itemSet.size === 0) continue;
      const built = buildTargetScopeFromSelectedItems(mat, itemSet);
      if (built) nextStructuredScopes.push(built);
    }

    const preservedUnstructuredScopes = targetScopes.filter(
      (ts) => !structuredMatIds.has(ts.materialId)
    );
    const nextScopes = [...nextStructuredScopes, ...preservedUnstructuredScopes];

    setTargetScopes(nextScopes);
    setSelectedMaterialIds(Array.from(new Set(nextScopes.map((ts) => ts.materialId))));

    const nextAutoText = nextStructuredScopes
      .filter((ts) => ts.label)
      .map((ts) => `『${ts.materialName}』${ts.label}`)
      .join('、');
    const prevAutoText = lastAutoPracticeScopeRef.current;
    lastAutoPracticeScopeRef.current = nextAutoText;

    setScope((prevScope) => {
      const trimmed = prevScope.trim();
      if (!trimmed) {
        return nextAutoText;
      }
      if (prevAutoText && trimmed.includes(prevAutoText)) {
        const replaced = trimmed
          .replace(prevAutoText, nextAutoText)
          .replace(/、+/g, '、')
          .replace(/^、|、$/g, '')
          .trim();
        return replaced;
      }
      if (!scopeManuallyEdited) {
        return nextAutoText ? `${trimmed}、${nextAutoText}` : trimmed;
      }
      return prevScope;
    });
  };

  // 表示する章の複数選択トグル
  const handleToggleChapterSelection = (chapterId: string) => {
    if (!activePracticeMaterial) return;
    const matId = activePracticeMaterial.id;
    const exists = activeSelectedChapterIds.includes(chapterId);
    const nextIds = exists
      ? activeSelectedChapterIds.filter((id) => id !== chapterId)
      : [...activeSelectedChapterIds, chapterId];

    setSelectedChapterIdsByMaterial((prev) => ({
      ...prev,
      [matId]: nextIds,
    }));
    if (!exists) {
      setExpandedAccordionChapters((prev) => ({
        ...prev,
        [chapterId]: true,
      }));
    }
    setTeacherRangeAnchorItemId(null);
  };

  // 全章の表示選択/解除
  const handleToggleAllChaptersVisibility = () => {
    if (!activePracticeMaterial || activeMaterialChapters.length === 0) return;
    const matId = activePracticeMaterial.id;
    const allDisplayed = activeSelectedChapterIds.length === activeMaterialChapters.length;
    const nextIds = allDisplayed
      ? activeMaterialChapters[0]
        ? [activeMaterialChapters[0].id]
        : []
      : activeMaterialChapters.map((ch) => ch.id);

    setSelectedChapterIdsByMaterial((prev) => ({
      ...prev,
      [matId]: nextIds,
    }));
    if (!allDisplayed) {
      const exp: Record<string, boolean> = {};
      activeMaterialChapters.forEach((ch) => {
        exp[ch.id] = true;
      });
      setExpandedAccordionChapters((prev) => ({ ...prev, ...exp }));
    }
    setTeacherRangeAnchorItemId(null);
  };

  // アコーディオン全開閉
  const handleToggleAllAccordions = () => {
    const nextOpen = !allAccordionsExpanded;
    const nextMap: Record<string, boolean> = {};
    activeSelectedChapters.forEach((ch) => {
      nextMap[ch.id] = nextOpen;
    });
    setExpandedAccordionChapters((prev) => ({ ...prev, ...nextMap }));
  };

  // アコーディオン内の問題クリック（2タップ連続範囲 or 1問トグル）
  const handleTeacherClickItem = (item: MaterialUnitItem) => {
    if (!activePracticeMaterial) return;
    const matId = activePracticeMaterial.id;
    const currentSet = new Set<string>(selectedItemIdsByMaterial[matId] || []);

    if (teacherSelectionMode === 'single') {
      if (currentSet.has(item.id)) {
        currentSet.delete(item.id);
      } else {
        currentSet.add(item.id);
      }
      syncStructuredSelections({
        ...selectedItemIdsByMaterial,
        [matId]: currentSet,
      });
      return;
    }

    if (!teacherRangeAnchorItemId) {
      setTeacherRangeAnchorItemId(item.id);
      return;
    }

    const startIdx = displayedAccordionEntries.findIndex(
      (e) => e.item.id === teacherRangeAnchorItemId
    );
    const endIdx = displayedAccordionEntries.findIndex((e) => e.item.id === item.id);
    if (startIdx === -1 || endIdx === -1) {
      setTeacherRangeAnchorItemId(item.id);
      return;
    }

    const minIdx = Math.min(startIdx, endIdx);
    const maxIdx = Math.max(startIdx, endIdx);
    const slice = displayedAccordionEntries.slice(minIdx, maxIdx + 1);
    const allSelectedInSlice = slice.every((entry) => currentSet.has(entry.item.id));

    for (const entry of slice) {
      if (allSelectedInSlice) {
        currentSet.delete(entry.item.id);
      } else {
        currentSet.add(entry.item.id);
      }
    }

    setTeacherRangeAnchorItemId(null);
    syncStructuredSelections({
      ...selectedItemIdsByMaterial,
      [matId]: currentSet,
    });
  };

  // 指定章内の問題を一括選択・解除
  const handleToggleChapterAll = (ch: MaterialChapter) => {
    if (!activePracticeMaterial) return;
    const chItems = ch.sections.flatMap((sec) => sec.items);
    if (chItems.length === 0) return;
    const matId = activePracticeMaterial.id;
    const currentSet = new Set<string>(selectedItemIdsByMaterial[matId] || []);
    const allSelected = chItems.every((it) => currentSet.has(it.id));

    for (const it of chItems) {
      if (allSelected) {
        currentSet.delete(it.id);
      } else {
        currentSet.add(it.id);
      }
    }

    setTeacherRangeAnchorItemId(null);
    syncStructuredSelections({
      ...selectedItemIdsByMaterial,
      [matId]: currentSet,
    });
  };

  // 未構造化演習教材の番号/ページ範囲を targetScopes + scope テキストへ追加
  const handleAppendPracticeRange = () => {
    const chosenMat =
      subjectPracticeMaterials.find((m) => m.id === rangeMaterialId) ||
      activePracticeMaterial ||
      subjectPracticeMaterials[0];
    if (!chosenMat) return;
    const s = Number(rangeStartNum);
    const e = Number(rangeEndNum);
    if (!rangeStartNum.trim() || !rangeEndNum.trim() || isNaN(s) || isNaN(e)) return;

    const min = Math.min(s, e);
    const max = Math.max(s, e);
    const isNumbered = chosenMat.structure?.itemTypeDefault === 'numbered';
    const prefix = chosenMat.structure?.prefixDefault ?? (isNumbered ? 'No.' : 'p.');
    const suffix = chosenMat.structure?.suffixDefault || '';
    const label = `${prefix}${min}〜${max}${suffix}`;

    appendScopeText(`『${chosenMat.name}』${label}`);
    if (!selectedMaterialIds.includes(chosenMat.id)) {
      setSelectedMaterialIds((prev) => [...prev, chosenMat.id]);
    }

    setTargetScopes((prev) => [
      ...prev.filter((ts) => ts.materialId !== chosenMat.id),
      {
        materialId: chosenMat.id,
        materialName: chosenMat.name,
        rangeStart: min,
        rangeEnd: max,
        label,
      },
    ]);

    setRangeStartNum('');
    setRangeEndNum('');
  };

  // 教科書は参照範囲テキストのみ追加（タスク対象外）
  const handleAppendTextbookScope = () => {
    const chosenTb =
      subjectTextbooks.find((m) => m.id === textbookMaterialId) || subjectTextbooks[0];
    const tbName = chosenTb ? chosenTb.name : '教科書';
    const s = textbookStartPage.trim();
    const e = textbookEndPage.trim();
    if (!s && !e) return;
    const pageText = s && e ? `p.${s}〜p.${e}` : s ? `p.${s}〜` : `〜p.${e}`;
    appendScopeText(`${tbName} ${pageText}`);
    setTextbookStartPage('');
    setTextbookEndPage('');
  };

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!scope.trim()) {
      setFormError('課題範囲テキストを入力してください。');
      return;
    }

    // 教科書が選択されていた場合は演習教材のみに正規化
    const practiceOnlyIds = selectedMaterialIds.filter((id) => {
      const mat = materials.find((m) => m.id === id);
      return !mat || isPracticeMaterial(mat);
    });

    try {
      if (editingTaskId) {
        await services.taskRepository.updateTask(editingTaskId, {
          title: title.trim(),
          subjectId,
          targetGrade,
          targetClass,
          scope: scope.trim(),
          deadline,
          notes: notes.trim() || undefined,
          materialIds: practiceOnlyIds.length > 0 ? practiceOnlyIds : undefined,
          targetScopes: targetScopes.length > 0 ? targetScopes : undefined,
        });
        setSuccessMessage('定期テスト課題の内容を更新しました。');
      } else {
        await services.taskRepository.addTask({
          teacherId: currentUser?.id || 'teacher-001',
          teacherName: currentUser?.name || '担当教諭',
          title: title.trim(),
          subjectId,
          targetGrade,
          targetClass,
          scope: scope.trim(),
          deadline,
          notes: notes.trim() || undefined,
          materialIds: practiceOnlyIds.length > 0 ? practiceOnlyIds : undefined,
          targetScopes: targetScopes.length > 0 ? targetScopes : undefined,
        });
        setSuccessMessage('定期テスト課題の範囲を登録・生徒へ配信しました。');
      }

      await refreshData();
      setIsFormOpen(false);
      resetForm();
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      console.error(err);
      setFormError('保存中にエラーが発生しました。');
    }
  };

  const handleConfirmDeleteTask = async (id: string) => {
    await services.taskRepository.deleteTask(id);
    setConfirmDeleteId(null);
    if (editingTaskId === id) {
      setIsFormOpen(false);
      resetForm();
    }
    await refreshData();
  };

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* サブタブ切り替えバー */}
      <div className="flex border-b border-zinc-200 dark:border-zinc-800 space-x-1 sm:space-x-3">
        <button
          type="button"
          onClick={() => {
            setMaterialEditorIntent(null);
            setActiveSubTab('tasks');
          }}
          className={`flex items-center space-x-2 py-2.5 px-3 border-b-2 text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'tasks'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
          style={{
            borderColor: activeSubTab === 'tasks' ? accentColor : 'transparent',
          }}
        >
          <ClipboardList className="w-4 h-4" />
          <span>課題配信・進捗管理</span>
          <span className="text-[11px] text-zinc-500 font-mono tabular-nums">({tasks.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMaterialEditorIntent(null);
            setActiveSubTab('materials');
          }}
          className={`flex items-center space-x-2 py-2.5 px-3 border-b-2 text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'materials'
              ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
          style={{
            borderColor: activeSubTab === 'materials' ? accentColor : 'transparent',
          }}
        >
          <Layers className="w-4 h-4" />
          <span>教材管理</span>
          <span className="text-[11px] text-zinc-500 font-mono tabular-nums">({masterMaterials.length})</span>
        </button>
      </div>

      {activeSubTab === 'materials' ? (
        <TeacherMaterialStructureEditor
          onReturnToTasks={() => {
            setMaterialEditorIntent(null);
            setActiveSubTab('tasks');
          }}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                教員用タスク管理
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100">
                定期テスト課題の範囲設定と生徒進捗
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                問題集・参考書の範囲を指定して配信すると、生徒は不要な問題を除いて自分の学習タスクを作成できます。教科書範囲は案内文として共有されます。
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-md font-semibold text-xs transition-opacity hover:opacity-95 cursor-pointer shrink-0"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFormOpen && !editingTaskId ? 'フォームを閉じる' : '新規テスト課題を追加'}</span>
            </button>
          </div>

          {successMessage && (
            <div className="p-3 rounded-md bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 flex items-center space-x-2 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* 新規作成 / 編集共通フォーム */}
          {isFormOpen && (
            <form
              onSubmit={handleSubmitTask}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <div className="flex items-center space-x-2">
                  <ClipboardList className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {editingTaskId ? '定期テスト課題の内容を編集' : '新規 定期テスト課題の範囲を入力'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    resetForm();
                  }}
                  className="text-xs text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  閉じる
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    テスト名称
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="例: 2学期期末考査"
                    required
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    教科
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      setRangeMaterialId('');
                      setTextbookMaterialId('');
                      setActivePracticeMaterialId('');
                      setSelectedChapterIdsByMaterial({});
                      setExpandedAccordionChapters({});
                      setTeacherRangeAnchorItemId(null);
                      setSelectedItemIdsByMaterial({});
                      setTargetScopes([]);
                      setSelectedMaterialIds([]);
                      lastAutoPracticeScopeRef.current = '';
                    }}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    対象学年
                  </label>
                  <select
                    value={targetGrade}
                    onChange={(e) => setTargetGrade(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm"
                  >
                    <option value={1}>1年生</option>
                    <option value={2}>2年生</option>
                    <option value={3}>3年生</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    対象クラス
                  </label>
                  <select
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm"
                  >
                    <option value="全クラス">学年全クラス</option>
                    <option value="1組">1組</option>
                    <option value="2組">2組</option>
                    <option value="3組">3組</option>
                    <option value="4組">4組</option>
                  </select>
                </div>
              </div>

              {/* 演習教材の範囲設定（章を選択 → その章内の問題を選択） */}
              <div className="p-3.5 sm:p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center space-x-1.5">
                    <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                    <span>演習教材の範囲指定（章を選択して出題問題を指定）</span>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    参考書・問題集のみ対象
                  </span>
                </div>

                {subjectPracticeMaterials.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      この教科に登録された演習教材はありません。教材管理から登録できます。
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMaterialEditorIntent({ returnToTab: 'teacher_tasks' });
                        setActiveSubTab('materials');
                      }}
                      className="px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      教材を登録する
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* 対象演習教材の選択タブ */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {subjectPracticeMaterials.map((sm) => {
                          const isMatActive = sm.id === activePracticeMaterial?.id;
                          const matSelectedCount = selectedItemIdsByMaterial[sm.id]?.size || 0;
                          return (
                            <button
                              key={sm.id}
                              type="button"
                              onClick={() => {
                                setActivePracticeMaterialId(sm.id);
                                setRangeMaterialId(sm.id);
                                setTeacherRangeAnchorItemId(null);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                                isMatActive
                                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[200px]">{sm.name}</span>
                              {matSelectedCount > 0 && (
                                <span
                                  className="text-[10px] font-mono tabular-nums font-bold"
                                  style={!isMatActive ? { color: accentColor } : undefined}
                                >
                                  · {matSelectedCount}問
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {activePracticeMaterial && (
                        <button
                          type="button"
                          onClick={() => {
                            setMaterialEditorIntent({
                              materialId: activePracticeMaterial.id,
                              returnToTab: 'teacher_tasks',
                            });
                            setActiveSubTab('materials');
                          }}
                          className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer shrink-0"
                        >
                          構造を編集
                        </button>
                      )}
                    </div>

                    {/* 構造化教材：ステップ1 複数章を選択 → ステップ2 各章をアコーディオン表示 */}
                    {activePracticeMaterial && activeMaterialChapters.length > 0 ? (
                      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                        {/* ステップ1: 複数章選択 */}
                        <div className="p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-zinc-700 dark:text-zinc-300">
                              1. 章を選択（複数選択可 · 下のアコーディオンに表示）
                            </span>
                            <div className="flex items-center gap-2.5">
                              <span className="text-zinc-400 font-mono tabular-nums">
                                {activeSelectedChapterIds.length}/{activeMaterialChapters.length}章表示
                              </span>
                              <button
                                type="button"
                                onClick={handleToggleAllChaptersVisibility}
                                className="font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 underline cursor-pointer whitespace-nowrap"
                              >
                                {activeSelectedChapterIds.length === activeMaterialChapters.length
                                  ? '第1章のみに戻す'
                                  : 'すべての章を表示'}
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {activeMaterialChapters.map((ch) => {
                              const isChChecked = activeSelectedChapterIds.includes(ch.id);
                              const chItemIds = ch.sections.flatMap((s) =>
                                s.items.map((it) => it.id)
                              );
                              const matSet = selectedItemIdsByMaterial[activePracticeMaterial.id];
                              const selectedInCh = chItemIds.filter((id) =>
                                matSet?.has(id)
                              ).length;

                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() => handleToggleChapterSelection(ch.id)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    isChChecked
                                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                      : selectedInCh > 0
                                      ? 'bg-zinc-50 dark:bg-zinc-800/80 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-zinc-600'
                                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  {isChChecked && <Check className="w-3 h-3 shrink-0" />}
                                  <span>{ch.title}</span>
                                  <span
                                    className="font-mono tabular-nums text-[10px] opacity-85"
                                    style={
                                      !isChChecked && selectedInCh > 0
                                        ? { color: accentColor, opacity: 1 }
                                        : undefined
                                    }
                                  >
                                    {selectedInCh > 0
                                      ? `${selectedInCh}/${chItemIds.length}問`
                                      : `${chItemIds.length}問`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* ステップ2: 選択した章ごとのアコーディオン */}
                        <div className="p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                              2. 出題する問題を選択
                              <span className="ml-2 font-mono tabular-nums font-normal text-zinc-500 dark:text-zinc-400">
                                （選択合計 {selectedItemIdsByMaterial[activePracticeMaterial.id]?.size || 0}問）
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {activeSelectedChapters.length > 1 && (
                                <button
                                  type="button"
                                  onClick={handleToggleAllAccordions}
                                  className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                                >
                                  {allAccordionsExpanded ? 'すべて閉じる' : 'すべて開く'}
                                </button>
                              )}

                              <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTeacherSelectionMode('range');
                                    setTeacherRangeAnchorItemId(null);
                                  }}
                                  className={`px-2 py-1 rounded font-bold cursor-pointer whitespace-nowrap ${
                                    teacherSelectionMode === 'range'
                                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                                      : 'text-zinc-500 dark:text-zinc-400'
                                  }`}
                                >
                                  2タップ連続範囲
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTeacherSelectionMode('single');
                                    setTeacherRangeAnchorItemId(null);
                                  }}
                                  className={`px-2 py-1 rounded font-bold cursor-pointer whitespace-nowrap ${
                                    teacherSelectionMode === 'single'
                                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                                      : 'text-zinc-500 dark:text-zinc-400'
                                  }`}
                                >
                                  1問ずつ
                                </button>
                              </div>
                            </div>
                          </div>

                          {teacherSelectionMode === 'range' && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-2">
                              {anchorAccordionEntry ? (
                                <>
                                  <span className="font-bold text-amber-700 dark:text-amber-400">
                                    開始点「{anchorAccordionEntry.item.label}
                                    」を選択中 — 終了点をクリックすると間の問題を一括選択/解除します
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setTeacherRangeAnchorItemId(null)}
                                    className="underline text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                                  >
                                    解除
                                  </button>
                                </>
                              ) : (
                                <span>
                                  「最初の問題」→「最後の問題」の順に2回クリックすると連続範囲を一括選択/解除できます
                                </span>
                              )}
                            </div>
                          )}

                          {activeSelectedChapters.length === 0 ? (
                            <div className="py-5 px-3 text-center rounded-md border border-dashed border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                              上の「1. 章を選択」から表示したい章を選択してください（複数選択できます）。
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {activeSelectedChapters.map((ch) => {
                                const isAccordionOpen = expandedAccordionChapters[ch.id] ?? true;
                                const chEntries = ch.sections.flatMap((sec) =>
                                  sec.items.map((it) => ({ item: it, sectionTitle: sec.title }))
                                );
                                const matSet = selectedItemIdsByMaterial[activePracticeMaterial.id];
                                const selectedInCh = chEntries.filter((e) =>
                                  matSet?.has(e.item.id)
                                ).length;
                                const allChSelected =
                                  chEntries.length > 0 && selectedInCh === chEntries.length;

                                return (
                                  <div
                                    key={ch.id}
                                    className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900"
                                  >
                                    <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-800/40 flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedAccordionChapters((prev) => ({
                                            ...prev,
                                            [ch.id]: !isAccordionOpen,
                                          }))
                                        }
                                        className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100 cursor-pointer flex-1 min-w-0 text-left"
                                      >
                                        {isAccordionOpen ? (
                                          <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                                        )}
                                        <span className="truncate">{ch.title}</span>
                                        <span
                                          className="text-[11px] font-mono tabular-nums font-medium shrink-0 ml-1"
                                          style={
                                            selectedInCh > 0 ? { color: accentColor } : undefined
                                          }
                                        >
                                          {selectedInCh}/{chEntries.length}問
                                        </span>
                                      </button>

                                      {chEntries.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => handleToggleChapterAll(ch)}
                                          className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
                                        >
                                          {allChSelected ? 'この章を解除' : 'この章を全選択'}
                                        </button>
                                      )}
                                    </div>

                                    {isAccordionOpen && (
                                      <div className="p-2.5 sm:p-3 border-t border-zinc-200 dark:border-zinc-800">
                                        {chEntries.length === 0 ? (
                                          <div className="py-3 text-center text-[11px] text-zinc-400">
                                            この章には問題が登録されていません。「構造を編集」から登録してください。
                                          </div>
                                        ) : (
                                          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 font-mono tabular-nums">
                                            {chEntries.map(({ item, sectionTitle }) => {
                                              const isSel = !!matSet?.has(item.id);
                                              const isAnchor =
                                                teacherSelectionMode === 'range' &&
                                                teacherRangeAnchorItemId === item.id;
                                              const parts = splitItemLabelForResponsive(item.label);

                                              return (
                                                <button
                                                  key={item.id}
                                                  type="button"
                                                  onClick={() => handleTeacherClickItem(item)}
                                                  title={`${ch.title} › ${sectionTitle} · ${item.label}`}
                                                  className={`relative h-[38px] w-full min-w-0 px-5 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center overflow-hidden whitespace-nowrap ${
                                                    isAnchor
                                                      ? 'border-amber-500 ring-2 ring-amber-400/50 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                                                      : isSel
                                                      ? ''
                                                      : 'bg-zinc-50 dark:bg-zinc-800/40 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                                  }`}
                                                  style={
                                                    !isAnchor && isSel
                                                      ? {
                                                          backgroundColor: accentColor,
                                                          color: accentForeground,
                                                          borderColor: accentColor,
                                                        }
                                                      : undefined
                                                  }
                                                >
                                                  {isSel && (
                                                    <Check className="w-3 h-3 absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                  )}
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
                                                      item.label
                                                    )}
                                                  </span>
                                                </button>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      /* 章構造未登録教材：数値・ページ範囲のフォールバック入力 */
                      activePracticeMaterial && (
                        <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              『{activePracticeMaterial.name}』は章構造が未登録のため、数値/ページ範囲で指定できます
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setMaterialEditorIntent({
                                  materialId: activePracticeMaterial.id,
                                  returnToTab: 'teacher_tasks',
                                });
                                setActiveSubTab('materials');
                              }}
                              className="px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                            >
                              この教材の構造を登録する
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-zinc-500 text-[11px]">開始:</span>
                            <input
                              type="number"
                              placeholder="例: 21"
                              value={rangeStartNum}
                              onChange={(e) => {
                                setRangeMaterialId(activePracticeMaterial.id);
                                setRangeStartNum(e.target.value);
                              }}
                              className="w-16 px-2 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold font-mono text-center tabular-nums"
                            />
                            <span className="text-zinc-400">〜</span>
                            <span className="text-zinc-500 text-[11px]">終了:</span>
                            <input
                              type="number"
                              placeholder="例: 35"
                              value={rangeEndNum}
                              onChange={(e) => {
                                setRangeMaterialId(activePracticeMaterial.id);
                                setRangeEndNum(e.target.value);
                              }}
                              className="w-16 px-2 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold font-mono text-center tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={handleAppendPracticeRange}
                              className="px-3 py-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-bold text-xs cursor-pointer"
                            >
                              ＋ 演習範囲を追加
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* 設定済み構造化スコープ表示 */}
                {targetScopes.length > 0 && (
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700/70 space-y-1.5">
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      生徒タスクへ初期連携される演習範囲:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {targetScopes.map((ts) => (
                        <span
                          key={ts.materialId}
                          className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        >
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {ts.materialName ||
                              materials.find((m) => m.id === ts.materialId)?.name ||
                              ts.materialId}
                          </span>
                          <span className="text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                            {ts.label ||
                              (ts.rangeStart !== undefined && ts.rangeEnd !== undefined
                                ? `${ts.rangeStart}〜${ts.rangeEnd}`
                                : '範囲指定')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedItemIdsByMaterial[ts.materialId]) {
                                const nextMap = { ...selectedItemIdsByMaterial };
                                delete nextMap[ts.materialId];
                                syncStructuredSelections(nextMap);
                              } else {
                                setTargetScopes((prev) =>
                                  prev.filter((item) => item.materialId !== ts.materialId)
                                );
                                setSelectedMaterialIds((prev) =>
                                  prev.filter((id) => id !== ts.materialId)
                                );
                              }
                            }}
                            className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                            title="連携範囲から外す"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 教科書（案内テキストのみ、生徒のタスク対象外） */}
              {subjectTextbooks.length > 0 && (
                <div className="p-3 rounded-lg bg-zinc-50/60 dark:bg-zinc-800/20 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    教科書範囲の追記（案内専用・タスク外）:
                  </span>
                  <select
                    value={textbookMaterialId || subjectTextbooks[0]?.id || ''}
                    onChange={(e) => setTextbookMaterialId(e.target.value)}
                    className="px-2 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs"
                  >
                    {subjectTextbooks.map((tb) => (
                      <option key={tb.id} value={tb.id}>
                        {tb.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="開始p"
                    value={textbookStartPage}
                    onChange={(e) => setTextbookStartPage(e.target.value)}
                    className="w-16 px-2 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-mono text-center tabular-nums"
                  />
                  <span className="text-zinc-400">〜</span>
                  <input
                    type="number"
                    placeholder="終了p"
                    value={textbookEndPage}
                    onChange={(e) => setTextbookEndPage(e.target.value)}
                    className="w-16 px-2 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-mono text-center tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAppendTextbookScope}
                    className="px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-semibold hover:bg-zinc-100 cursor-pointer"
                  >
                    + 案内文に追加
                  </button>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    生徒へ表示するテスト範囲テキスト
                  </label>
                  {scopeManuallyEdited &&
                    currentAutoPracticeScopeText &&
                    !scope.includes(currentAutoPracticeScopeText) && (
                      <button
                        type="button"
                        onClick={() => {
                          appendScopeText(currentAutoPracticeScopeText);
                          lastAutoPracticeScopeRef.current = currentAutoPracticeScopeText;
                        }}
                        className="text-[11px] font-semibold hover:underline cursor-pointer"
                        style={{ color: accentColor }}
                      >
                        + 選択中の演習範囲をテキストへ反映
                      </button>
                    )}
                </div>
                <textarea
                  rows={3}
                  value={scope}
                  onChange={(e) => {
                    setScope(e.target.value);
                    setScopeManuallyEdited(true);
                  }}
                  placeholder="上の章・問題選択から自動入力されます（直接編集や追記も可能です）"
                  required
                  className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    提出期日（考査初日または指定日）
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    注意事項・提出方法（任意）
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="例: 別冊解答で丸付けし間違えた問題は解き直すこと"
                    className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                  {formError}
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    resetForm();
                  }}
                  className="px-4 py-2 rounded-md text-xs font-semibold border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md text-xs font-bold transition-opacity hover:opacity-95 cursor-pointer"
                  style={{ backgroundColor: accentColor, color: accentForeground }}
                >
                  {editingTaskId ? '変更内容を保存する' : '生徒に課題範囲を配信する'}
                </button>
              </div>
            </form>
          )}

          {/* 登録済み定期テスト課題一覧 & 生徒進捗 */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                配信中の定期テスト課題一覧（{tasks.length}件）
              </h2>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                タスク作成状況と完了進捗を自動集計
              </span>
            </div>

            {tasks.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                現在登録されている課題はありません。「新規テスト課題を追加」から入力してください。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tasks.map((task) => {
                  const sub = subjects.find((s) => s.id === task.subjectId);
                  const targetStudents = students.filter(
                    (s) =>
                      (!s.grade || s.grade === task.targetGrade) &&
                      (task.targetClass === '全クラス' || s.classRoom === task.targetClass)
                  );
                  const linkedStudentTasks = allStudentTasks.filter(
                    (st) => st.regularTestTaskId === task.id
                  );
                  const adoptedUserIds = new Set(linkedStudentTasks.map((st) => st.userId));
                  const avgProgress =
                    linkedStudentTasks.length > 0
                      ? Math.round(
                          linkedStudentTasks.reduce((sum, st) => {
                            const pace = calculateTaskPace(st, currentJstDate);
                            const pct =
                              pace.totalItems > 0
                                ? (pace.completedItems / pace.totalItems) * 100
                                : 0;
                            return sum + pct;
                          }, 0) / linkedStudentTasks.length
                        )
                      : 0;
                  const isExpanded = expandedProgressTaskId === task.id;

                  return (
                    <div
                      key={task.id}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800 flex flex-col justify-between"
                    >
                      <div className="p-4 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                              <span
                                className="font-sans font-semibold"
                                style={{ color: sub?.color || undefined }}
                              >
                                {sub?.name || '教科'}
                              </span>
                              <span className="mx-1.5">·</span>
                              <span>
                                {task.targetGrade}年 {task.targetClass}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                              {task.title}
                            </div>
                          </div>

                          <div className="flex items-center space-x-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditForm(task)}
                              className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 p-1 cursor-pointer"
                              title="課題を編集"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            {confirmDeleteId === task.id ? (
                              <div className="flex items-center space-x-1">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeleteTask(task.id)}
                                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  削除
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-[10px] cursor-pointer"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(task.id)}
                                className="text-zinc-400 hover:text-rose-500 p-1 transition-colors cursor-pointer"
                                title="課題を削除"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5">
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">課題範囲</div>
                          <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                            {task.scope}
                          </div>
                        </div>

                        {task.notes && (
                          <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
                            指示: {task.notes}
                          </div>
                        )}
                      </div>

                      {/* 生徒タスク化率 & 平均進捗率サマリー */}
                      <div className="p-3.5 bg-zinc-50/50 dark:bg-zinc-900 space-y-2 font-mono tabular-nums">
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center space-x-1.5 text-zinc-600 dark:text-zinc-300 font-semibold">
                            <Users className="w-3.5 h-3.5 text-zinc-400" />
                            <span>
                              タスク化: {adoptedUserIds.size}
                              {targetStudents.length > 0 ? ` / ${targetStudents.length}名` : '名'}
                            </span>
                          </div>
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">
                            平均消化率 {avgProgress}%
                          </span>
                        </div>

                        <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${avgProgress}%`,
                              backgroundColor: avgProgress === 100 ? '#10b981' : accentColor,
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProgressTaskId(isExpanded ? null : task.id)
                          }
                          className="w-full flex items-center justify-between font-sans text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer pt-0.5"
                        >
                          <span>生徒別の取り組み状況を見る</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 max-h-40 overflow-y-auto">
                            {targetStudents.length === 0 ? (
                              <div className="text-[11px] font-sans text-zinc-400">
                                対象生徒の登録がありません
                              </div>
                            ) : (
                              targetStudents.map((stUser) => {
                                const userTasks = linkedStudentTasks.filter(
                                  (t) => t.userId === stUser.id
                                );
                                const firstTask = userTasks[0];
                                const pace = firstTask ? calculateTaskPace(firstTask, currentJstDate) : null;
                                const pct =
                                  pace && pace.totalItems > 0
                                    ? Math.round((pace.completedItems / pace.totalItems) * 100)
                                    : 0;

                                return (
                                  <div
                                    key={stUser.id}
                                    className="flex items-center justify-between text-[11px] py-0.5"
                                  >
                                    <span className="font-sans font-medium text-zinc-800 dark:text-zinc-200 truncate pr-2">
                                      {stUser.name}
                                      {stUser.classRoom ? ` (${stUser.classRoom})` : ''}
                                    </span>
                                    {pace ? (
                                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                                        {pace.completedItems}/{pace.totalItems} ({pct}%)
                                      </span>
                                    ) : (
                                      <span className="font-sans text-zinc-400 shrink-0">未着手</span>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>

                      <div className="px-4 py-2.5 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                        <span>
                          対象: {task.targetGrade}年 {task.targetClass}
                        </span>
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          提出期限: {task.deadline}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
