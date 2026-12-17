/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import { TaskEditorIntent, useApp } from '../../context/AppContext.tsx';
import {
  Material,
  MaterialChapter,
  MaterialUnitItem,
  RegularTestTask,
  StudentTask,
  StudentTaskItem,
  calculateTaskPace,
  canUserViewMaterialInRecord,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import { splitItemLabelForResponsive } from '../../utils/materialStructureUtils.ts';
import { diffIsoDays, getJstDateOffsetIso } from '../../utils/jstDate.ts';
import {
  buildDefaultSelectedItemsForMaterial,
  buildSelectedMapFromExistingTask,
  mergeStudentTaskItemsWithCompletion,
  resolveAssignedChapterIdsForTask,
  resolvePracticeMaterialsForRegularTask,
} from '../../utils/taskScopeResolver.ts';

interface TaskScopeEditorProps {
  intent: TaskEditorIntent;
  onClose: () => void;
  onSaved: (savedTask: StudentTask) => void;
}

interface OrderedStructuredEntry {
  index: number;
  item: MaterialUnitItem;
  chapterId: string;
  chapterTitle: string;
  sectionId: string;
  sectionTitle: string;
  numericValue?: number;
}

export const TaskScopeEditor: React.FC<TaskScopeEditorProps> = ({
  intent,
  onClose,
  onSaved,
}) => {
  const {
    currentUser,
    currentJstDate,
    subjects,
    materials,
    materialPresets,
    userMaterialVisibility,
    tasks,
    studentTasks,
    accentColor,
    accentForeground,
    addStudentTask,
    updateStudentTask,
  } = useApp();

  const isEditMode = intent.mode === 'edit' && !!intent.editingTask;
  const editingTask: StudentTask | undefined = intent.editingTask;
  const regularTask: RegularTestTask | undefined = useMemo(() => {
    if (intent.regularTask) return intent.regularTask;
    if (editingTask?.regularTestTaskId) {
      return tasks.find((t) => t.id === editingTask.regularTestTaskId);
    }
    return undefined;
  }, [intent.regularTask, editingTask, tasks]);

  // 演習教材のみ抽出（教科書・非表示/対象外の学校教材・他生徒の個人教材は除外）
  const practiceMaterials = useMemo(
    () =>
      materials.filter(
        (m) =>
          isPracticeMaterial(m) &&
          canUserViewMaterialInRecord(m, currentUser, materialPresets, userMaterialVisibility)
      ),
    [materials, currentUser, materialPresets, userMaterialVisibility]
  );

  // 定期テスト課題から推奨される演習教材リスト
  const recommendedPracticeMaterials = useMemo(() => {
    if (!regularTask) return [];
    return resolvePracticeMaterialsForRegularTask(regularTask, materials);
  }, [regularTask, materials]);

  // 初期選択値の決定
  const initialSubjectId = useMemo(() => {
    if (isEditMode && editingTask) return editingTask.subjectId;
    if (regularTask) return regularTask.subjectId;
    return subjects[0]?.id || 'math';
  }, [isEditMode, editingTask, regularTask, subjects]);

  const initialMaterialId = useMemo(() => {
    if (isEditMode && editingTask) return editingTask.materialId;
    if (intent.initialMaterialId) {
      const target = practiceMaterials.find((m) => m.id === intent.initialMaterialId);
      if (target) return target.id;
    }
    if (recommendedPracticeMaterials.length > 0) {
      return recommendedPracticeMaterials[0].id;
    }
    const firstInSub = practiceMaterials.find((m) => m.subjectId === initialSubjectId);
    return firstInSub?.id || '';
  }, [
    isEditMode,
    editingTask,
    intent.initialMaterialId,
    recommendedPracticeMaterials,
    practiceMaterials,
    initialSubjectId,
  ]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(initialSubjectId);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(initialMaterialId);
  const [taskTitle, setTaskTitle] = useState<string>(() => {
    if (isEditMode && editingTask) return editingTask.title;
    if (regularTask) {
      const initMat = practiceMaterials.find((m) => m.id === initialMaterialId);
      return initMat
        ? `${regularTask.title}（${initMat.name}）`
        : `${regularTask.title} 対策`;
    }
    const initMat = practiceMaterials.find((m) => m.id === initialMaterialId);
    return initMat ? `${initMat.name} 学習タスク` : '';
  });
  const [titleManuallyEdited, setTitleManuallyEdited] = useState<boolean>(isEditMode);
  const [deadline, setDeadline] = useState<string>(() => {
    if (isEditMode && editingTask) return editingTask.deadline;
    if (regularTask?.deadline) return regularTask.deadline;
    return getJstDateOffsetIso(10);
  });
  const [bufferDays, setBufferDays] = useState<number>(() => {
    if (isEditMode && editingTask) return editingTask.bufferDays;
    return 2;
  });

  // 教材ごとの選択マップ
  const [selectedItemsMap, setSelectedItemsMap] = useState<Record<string, StudentTaskItem>>(() => {
    if (isEditMode && editingTask) {
      const mat = materials.find((m) => m.id === editingTask.materialId);
      return buildSelectedMapFromExistingTask(editingTask.items, mat);
    }
    if (regularTask) {
      const mat = practiceMaterials.find((m) => m.id === initialMaterialId);
      return buildDefaultSelectedItemsForMaterial(mat, regularTask);
    }
    return {};
  });

  // 改善UIステート（1行折りたたみヘッダー・2タップ連続範囲・除外非表示）
  const [showMetaEdit, setShowMetaEdit] = useState<boolean>(
    () => intent.mode === 'create_custom'
  );
  const [selectionMode, setSelectionMode] = useState<'range' | 'single'>('range');
  const [rangeAnchorIndex, setRangeAnchorIndex] = useState<number | null>(null);
  const [hideExcluded, setHideExcluded] = useState<boolean>(false);
  const [showOtherChapters, setShowOtherChapters] = useState<boolean>(false);
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [rangeStartInput, setRangeStartInput] = useState<string>('1');
  const [rangeEndInput, setRangeEndInput] = useState<string>('20');
  const [validationError, setValidationError] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // 選択中教科内の演習教材一覧
  const subjectPracticeMaterials = useMemo(
    () => practiceMaterials.filter((m) => m.subjectId === selectedSubjectId),
    [practiceMaterials, selectedSubjectId]
  );

  // 現在選択されている教材
  const activeMaterial: Material | undefined = useMemo(() => {
    return (
      practiceMaterials.find((m) => m.id === selectedMaterialId) ||
      materials.find((m) => m.id === selectedMaterialId) ||
      subjectPracticeMaterials[0]
    );
  }, [practiceMaterials, materials, selectedMaterialId, subjectPracticeMaterials]);

  // intent が切り替わった場合の再同期
  useEffect(() => {
    setValidationError('');
    setRangeAnchorIndex(null);
    setShowOtherChapters(false);
    if (intent.mode === 'edit' && intent.editingTask) {
      const t = intent.editingTask;
      const mat = materials.find((m) => m.id === t.materialId);
      setSelectedSubjectId(t.subjectId);
      setSelectedMaterialId(t.materialId);
      setTaskTitle(t.title);
      setTitleManuallyEdited(true);
      setDeadline(t.deadline);
      setBufferDays(t.bufferDays);
      setSelectedItemsMap(buildSelectedMapFromExistingTask(t.items, mat));
      setShowMetaEdit(false);
    } else if (intent.mode === 'create_from_regular' && intent.regularTask) {
      const rt = intent.regularTask;
      const recMats = resolvePracticeMaterialsForRegularTask(rt, materials);
      const targetMat =
        (intent.initialMaterialId
          ? practiceMaterials.find((m) => m.id === intent.initialMaterialId)
          : undefined) ||
        recMats[0] ||
        practiceMaterials.find((m) => m.subjectId === rt.subjectId);

      setSelectedSubjectId(rt.subjectId);
      setSelectedMaterialId(targetMat?.id || '');
      setTaskTitle(targetMat ? `${rt.title}（${targetMat.name}）` : `${rt.title} 対策`);
      setTitleManuallyEdited(false);
      setDeadline(rt.deadline);
      setBufferDays(2);
      setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(targetMat, rt));
      setShowMetaEdit(false);
    } else {
      const subId = subjects[0]?.id || 'math';
      const firstMat = practiceMaterials.find((m) => m.subjectId === subId);
      setSelectedSubjectId(subId);
      setSelectedMaterialId(firstMat?.id || '');
      setTaskTitle(firstMat ? `${firstMat.name} 学習タスク` : '');
      setTitleManuallyEdited(false);
      setSelectedItemsMap(firstMat ? buildDefaultSelectedItemsForMaterial(firstMat) : {});
      setShowMetaEdit(true);
    }
  }, [intent, materials, practiceMaterials, subjects]);

  // 教材構造のチャプターを初期展開 & クイック範囲入力の初期値調整
  useEffect(() => {
    setRangeAnchorIndex(null);
    setShowOtherChapters(false);
    const chapters = activeMaterial?.structure?.chapters || [];
    if (chapters.length > 0) {
      const exp: Record<string, boolean> = {};
      chapters.forEach((c) => {
        exp[c.id] = true;
      });
      setExpandedChapters(exp);

      const allNums: number[] = [];
      chapters.forEach((ch) =>
        ch.sections.forEach((sec) =>
          sec.items.forEach((it) => {
            const val = it.itemNumber ?? it.page;
            if (val !== undefined) allNums.push(val);
          })
        )
      );
      if (allNums.length > 0) {
        const min = Math.min(...allNums);
        const max = Math.max(...allNums);
        setRangeStartInput(String(min));
        setRangeEndInput(String(Math.min(max, min + 9)));
      }
    }
  }, [activeMaterial?.id]);

  // 定期テスト課題に紐づく場合：指定範囲の章のみ初期表示し、それ以外は下部ボタンで展開
  const isRegularScopedTask = Boolean(regularTask || editingTask?.regularTestTaskId);
  const assignedChapterIdSet = useMemo(() => {
    if (!isRegularScopedTask || !activeMaterial) return new Set<string>();
    return resolveAssignedChapterIdsForTask(
      activeMaterial,
      regularTask,
      isEditMode ? editingTask?.items : undefined
    );
  }, [isRegularScopedTask, activeMaterial, regularTask, isEditMode, editingTask]);

  const rawChapters = useMemo(
    () => activeMaterial?.structure?.chapters || [],
    [activeMaterial]
  );

  const hasChapterScopeFilter =
    isRegularScopedTask &&
    assignedChapterIdSet.size > 0 &&
    assignedChapterIdSet.size < rawChapters.length;

  const primaryChapters = useMemo(
    () =>
      hasChapterScopeFilter
        ? rawChapters.filter((ch) => assignedChapterIdSet.has(ch.id))
        : rawChapters,
    [rawChapters, hasChapterScopeFilter, assignedChapterIdSet]
  );

  const otherChapters = useMemo(
    () =>
      hasChapterScopeFilter
        ? rawChapters.filter((ch) => !assignedChapterIdSet.has(ch.id))
        : [],
    [rawChapters, hasChapterScopeFilter, assignedChapterIdSet]
  );

  const displayedChapters = useMemo(
    () =>
      showOtherChapters || otherChapters.length === 0 ? rawChapters : primaryChapters,
    [showOtherChapters, otherChapters.length, rawChapters, primaryChapters]
  );

  const otherChaptersSelectedCount = useMemo(() => {
    if (otherChapters.length === 0) return 0;
    let count = 0;
    for (const ch of otherChapters) {
      for (const sec of ch.sections || []) {
        for (const it of sec.items || []) {
          if (selectedItemsMap[it.id]) count++;
        }
      }
    }
    return count;
  }, [otherChapters, selectedItemsMap]);

  // 教材全体のフラット順配列（構造外判定＆保存順整列用）
  const allMaterialEntries: OrderedStructuredEntry[] = useMemo(() => {
    const entries: OrderedStructuredEntry[] = [];
    let idx = 0;
    for (const ch of rawChapters) {
      for (const sec of ch.sections || []) {
        for (const it of sec.items || []) {
          entries.push({
            index: idx++,
            item: it,
            chapterId: ch.id,
            chapterTitle: ch.title,
            sectionId: sec.id,
            sectionTitle: sec.title,
            numericValue: it.itemNumber ?? it.page,
          });
        }
      }
    }
    return entries;
  }, [rawChapters]);

  // 表示中の章のみを対象にしたフラット順配列（2タップ連続範囲用）
  const orderedEntries: OrderedStructuredEntry[] = useMemo(() => {
    const entries: OrderedStructuredEntry[] = [];
    let idx = 0;
    for (const ch of displayedChapters) {
      for (const sec of ch.sections || []) {
        for (const it of sec.items || []) {
          entries.push({
            index: idx++,
            item: it,
            chapterId: ch.id,
            chapterTitle: ch.title,
            sectionId: sec.id,
            sectionTitle: sec.title,
            numericValue: it.itemNumber ?? it.page,
          });
        }
      }
    }
    return entries;
  }, [displayedChapters]);

  const entryIndexByItemId = useMemo(() => {
    return new Map<string, number>(orderedEntries.map((e) => [e.item.id, e.index]));
  }, [orderedEntries]);

  // 教材切り替えハンドラ
  const handleSelectMaterial = (matId: string) => {
    setSelectedMaterialId(matId);
    setValidationError('');
    setRangeAnchorIndex(null);
    setShowOtherChapters(false);
    const nextMat = practiceMaterials.find((m) => m.id === matId);

    if (!titleManuallyEdited && nextMat) {
      setTaskTitle(
        regularTask
          ? `${regularTask.title}（${nextMat.name}）`
          : `${nextMat.name} 学習タスク`
      );
    }

    if (intent.mode === 'create_from_regular' && regularTask) {
      setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(nextMat, regularTask));
    } else if (!isEditMode) {
      setSelectedItemsMap(nextMat ? buildDefaultSelectedItemsForMaterial(nextMat) : {});
    }
  };

  // 教科切り替えハンドラ
  const handleSelectSubject = (subId: string) => {
    setSelectedSubjectId(subId);
    setValidationError('');
    setRangeAnchorIndex(null);
    const mats = practiceMaterials.filter((m) => m.subjectId === subId);
    const nextMat = mats[0];
    setSelectedMaterialId(nextMat?.id || '');

    if (!titleManuallyEdited) {
      setTaskTitle(
        regularTask && nextMat
          ? `${regularTask.title}（${nextMat.name}）`
          : nextMat
          ? `${nextMat.name} 学習タスク`
          : ''
      );
    }
    if (!isEditMode) {
      if (intent.mode === 'create_from_regular' && regularTask && subId === regularTask.subjectId) {
        setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(nextMat, regularTask));
      } else {
        setSelectedItemsMap(nextMat ? buildDefaultSelectedItemsForMaterial(nextMat) : {});
      }
    }
  };

  const makeDraftItemFromUnit = (
    item: MaterialUnitItem,
    chapterTitle: string,
    sectionTitle: string
  ): StudentTaskItem => ({
    id: `task-item-${item.id}-${Math.random().toString(36).substring(2, 6)}`,
    materialItemId: item.id,
    label: item.label,
    chapterTitle,
    sectionTitle,
    page: item.page,
    isCompleted: false,
  });

  // 1問トグル / 2タップ連続範囲選択・除外
  const handleClickUnitItem = (
    entryIndex: number,
    item: MaterialUnitItem,
    chapterTitle: string,
    sectionTitle: string
  ) => {
    setValidationError('');

    if (selectionMode === 'single') {
      setSelectedItemsMap((prev) => {
        const next = { ...prev };
        if (next[item.id]) {
          delete next[item.id];
        } else {
          next[item.id] = makeDraftItemFromUnit(item, chapterTitle, sectionTitle);
        }
        return next;
      });
      return;
    }

    // 2タップ連続範囲モード
    if (rangeAnchorIndex === null) {
      setRangeAnchorIndex(entryIndex);
      return;
    }

    const minIdx = Math.min(rangeAnchorIndex, entryIndex);
    const maxIdx = Math.max(rangeAnchorIndex, entryIndex);
    const targets = orderedEntries.slice(minIdx, maxIdx + 1);
    const allSelectedInRange = targets.every((t) => !!selectedItemsMap[t.item.id]);

    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        if (allSelectedInRange) {
          delete next[t.item.id];
        } else if (!next[t.item.id]) {
          next[t.item.id] = makeDraftItemFromUnit(t.item, t.chapterTitle, t.sectionTitle);
        }
      }
      return next;
    });
    setRangeAnchorIndex(null);
  };

  // 章内の全アイテム一括選択/解除
  const toggleChapterAllItems = (ch: MaterialChapter) => {
    setValidationError('');
    setRangeAnchorIndex(null);
    const allItems = ch.sections.flatMap((sec) =>
      sec.items.map((it) => ({ item: it, sectionTitle: sec.title }))
    );
    if (allItems.length === 0) return;

    const allSelected = allItems.every(({ item }) => !!selectedItemsMap[item.id]);
    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      if (allSelected) {
        allItems.forEach(({ item }) => {
          delete next[item.id];
        });
      } else {
        allItems.forEach(({ item, sectionTitle }) => {
          if (!next[item.id]) {
            next[item.id] = makeDraftItemFromUnit(item, ch.title, sectionTitle);
          }
        });
      }
      return next;
    });
  };

  // クイック番号指定の一致件数プレビュー
  const quickRangeMatchCount = useMemo(() => {
    const sNum = Number(rangeStartInput);
    const eNum = Number(rangeEndInput);
    if (isNaN(sNum) || isNaN(eNum)) return 0;
    const min = Math.min(sNum, eNum);
    const max = Math.max(sNum, eNum);

    if (orderedEntries.length > 0) {
      return orderedEntries.filter(
        (e) => e.numericValue !== undefined && e.numericValue >= min && e.numericValue <= max
      ).length;
    }
    return Math.min(200, Math.max(0, max - min + 1));
  }, [orderedEntries, rangeStartInput, rangeEndInput]);

  // 範囲の選択追加 / 範囲の除外（引き算）
  const applyNumericRange = (mode: 'select' | 'exclude') => {
    setValidationError('');
    setRangeAnchorIndex(null);
    const sNum = Number(rangeStartInput);
    const eNum = Number(rangeEndInput);
    if (isNaN(sNum) || isNaN(eNum)) {
      setValidationError('開始番号・終了番号には数値を入力してください。');
      return;
    }
    const min = Math.min(sNum, eNum);
    const max = Math.max(sNum, eNum);

    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      let matchedStructured = false;

      for (const e of orderedEntries) {
        if (e.numericValue !== undefined && e.numericValue >= min && e.numericValue <= max) {
          matchedStructured = true;
          if (mode === 'select') {
            if (!next[e.item.id]) {
              next[e.item.id] = makeDraftItemFromUnit(e.item, e.chapterTitle, e.sectionTitle);
            }
          } else {
            delete next[e.item.id];
          }
        }
      }

      // 構造化アイテムが無い、または該当しなかった場合はページ番号で生成/削除
      if (!matchedStructured) {
        if (mode === 'select') {
          const count = Math.min(200, max - min + 1);
          for (let i = 0; i < count; i++) {
            const p = min + i;
            const autoId = `page-gen-${p}`;
            if (!next[autoId]) {
              next[autoId] = {
                id: `task-item-${Date.now()}-${p}`,
                label: `p.${p}`,
                chapterTitle: `p.${min}〜p.${max}`,
                page: p,
                isCompleted: false,
              };
            }
          }
        } else {
          for (const [k, item] of Object.entries(next)) {
            if (item.page !== undefined && item.page >= min && item.page <= max) {
              delete next[k];
            }
          }
        }
      }

      return next;
    });
  };

  // 全選択に戻す / 配信範囲に戻す
  const handleSelectAllStructured = () => {
    setValidationError('');
    setRangeAnchorIndex(null);
    if (!activeMaterial) return;
    setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(activeMaterial));
  };

  const handleResetToTeacherScope = () => {
    if (!regularTask || !activeMaterial) return;
    setValidationError('');
    setRangeAnchorIndex(null);
    setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(activeMaterial, regularTask));
  };

  // 構造外のカスタムページ生成アイテム
  const extraPageKeys = useMemo(() => {
    const structuredIds = new Set<string>(allMaterialEntries.map((e) => e.item.id));
    return Object.entries(selectedItemsMap).filter(([key]) => !structuredIds.has(key));
  }, [selectedItemsMap, allMaterialEntries]);

  // 選択中アイテムを構造順＋ページ順で整列した配列を作成
  const orderedDraftItems = useMemo(() => {
    const result: StudentTaskItem[] = [];
    const usedKeys = new Set<string>();

    for (const e of allMaterialEntries) {
      if (selectedItemsMap[e.item.id]) {
        result.push(selectedItemsMap[e.item.id]);
        usedKeys.add(e.item.id);
      }
    }

    const extras = Object.entries(selectedItemsMap)
      .filter(([key]) => !usedKeys.has(key))
      .map(([, item]) => item)
      .sort((a, b) => (a.page ?? 0) - (b.page ?? 0));

    return [...result, ...extras];
  }, [selectedItemsMap, allMaterialEntries]);

  // 未完了アイテム（編集時は完了済みを除いた残りで日割り算出）
  const remainingDraftItems = useMemo(
    () => orderedDraftItems.filter((it) => !it.isCompleted),
    [orderedDraftItems]
  );

  // 日割りシミュレーション
  const previewCalculation = useMemo(() => {
    const totalCount = orderedDraftItems.length;
    const remainingCount = remainingDraftItems.length;
    const diff = diffIsoDays(currentJstDate, deadline) + 1;
    const days = Math.max(1, Number.isNaN(diff) ? 1 : diff);
    const effDays = Math.max(1, days - Math.max(0, bufferDays));
    const quota = remainingCount === 0 ? 0 : Math.ceil(remainingCount / effDays);
    return { totalCount, remainingCount, days, effDays, quota };
  }, [orderedDraftItems.length, remainingDraftItems.length, currentJstDate, deadline, bufferDays]);

  const paceLabel =
    previewCalculation.quota === 0
      ? '対象なし'
      : previewCalculation.quota <= 4
      ? '余裕のあるペース'
      : previewCalculation.quota <= 8
      ? '標準的なペース'
      : '負荷高め（予備日や除外を調整推奨）';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!activeMaterial) {
      setValidationError('演習教材を選択してください（教科書はタスク登録対象外です）。');
      return;
    }

    if (orderedDraftItems.length === 0) {
      setValidationError(
        'タスクに含める項目が0件です。少なくとも1つ以上の項目を残すか選択してください。'
      );
      return;
    }

    setIsSaving(true);
    try {
      if (isEditMode && editingTask) {
        const mergedItems = mergeStudentTaskItemsWithCompletion(
          orderedDraftItems,
          editingTask.items
        );
        const updated = await updateStudentTask(editingTask.id, {
          title: taskTitle.trim() || editingTask.title,
          subjectId: selectedSubjectId,
          materialId: activeMaterial.id,
          materialName: activeMaterial.name,
          deadline,
          bufferDays: Math.max(0, bufferDays),
          items: mergedItems,
        });
        onSaved(updated);
      } else {
        const created = await addStudentTask({
          userId: currentUser?.id || 'student-001',
          title: taskTitle.trim() || `${activeMaterial.name} 学習タスク`,
          subjectId: selectedSubjectId,
          materialId: activeMaterial.id,
          materialName: activeMaterial.name,
          regularTestTaskId: regularTask?.id || undefined,
          deadline,
          bufferDays: Math.max(0, bufferDays),
          items: orderedDraftItems,
        });
        onSaved(created);
      }
    } catch (err) {
      console.error(err);
      setValidationError('保存中にエラーが発生しました。もう一度お試しください。');
    } finally {
      setIsSaving(false);
    }
  };

  const chapters = rawChapters;
  const totalStructureItemCount = allMaterialEntries.length;
  const activeSubject = subjects.find((s) => s.id === selectedSubjectId);

  // この定期テストで既にタスク化済みの教材マップ（進捗表示用）
  const existingTaskByMaterialForRegular = useMemo(() => {
    const map = new Map<string, StudentTask>();
    if (!regularTask) return map;
    studentTasks
      .filter((st) => st.regularTestTaskId === regularTask.id)
      .forEach((st) => map.set(st.materialId, st));
    return map;
  }, [regularTask, studentTasks]);

  const itemTypeLabel =
    activeMaterial?.structure?.itemTypeDefault === 'numbered' ? '問題/例題番号' : 'ページ';

  const anchorEntry =
    rangeAnchorIndex !== null ? orderedEntries[rangeAnchorIndex] : undefined;

  const renderChapterCard = (ch: MaterialChapter) => {
    const isExp = expandedChapters[ch.id] ?? true;
    const chAllEntries = ch.sections.flatMap((sec) =>
      sec.items.map((it) => ({ item: it, sectionTitle: sec.title }))
    );
    const selectedInCh = chAllEntries.filter(({ item }) => !!selectedItemsMap[item.id]).length;
    const allChSelected = chAllEntries.length > 0 && selectedInCh === chAllEntries.length;
    const visibleEntries = hideExcluded
      ? chAllEntries.filter(({ item }) => !!selectedItemsMap[item.id])
      : chAllEntries;
    const chPct = Math.round((selectedInCh / Math.max(1, chAllEntries.length)) * 100);

    return (
      <div
        key={ch.id}
        className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden"
      >
        <div className="px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800/40 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              setExpandedChapters((prev) => ({ ...prev, [ch.id]: !isExp }))
            }
            className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100 cursor-pointer"
          >
            {isExp ? (
              <ChevronDown className="w-4 h-4 text-zinc-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-zinc-500" />
            )}
            <span>{ch.title}</span>
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums ml-1">
              選択 {selectedInCh} / {chAllEntries.length}問
            </span>
          </button>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block w-20 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${chPct}%`,
                  backgroundColor: accentColor,
                }}
              />
            </div>
            {chAllEntries.length > 0 && (
              <button
                type="button"
                onClick={() => toggleChapterAllItems(ch)}
                className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
              >
                {allChSelected ? 'この章を全部外す' : 'この章を全部残す'}
              </button>
            )}
          </div>
        </div>

        {isExp && (
          <div className="p-3">
            {visibleEntries.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-zinc-400">
                この章はすべて除外されています（「除外済みを非表示中」を解除して戻せます）
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 tabular-nums">
                {visibleEntries.map(({ item, sectionTitle }) => {
                  const draftItem = selectedItemsMap[item.id];
                  const isSel = !!draftItem;
                  const isCompleted = !!draftItem?.isCompleted;
                  const flatIdx = entryIndexByItemId.get(item.id) ?? 0;
                  const isAnchor = rangeAnchorIndex === flatIdx;
                  const parts = splitItemLabelForResponsive(item.label);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        handleClickUnitItem(flatIdx, item, ch.title, sectionTitle)
                      }
                      title={`${ch.title} › ${sectionTitle} · ${item.label}${
                        isCompleted ? '（完了済）' : ''
                      }`}
                      className={`relative h-[38px] w-full min-w-0 px-5 py-1.5 rounded-md border text-xs font-semibold font-mono transition-colors cursor-pointer flex items-center justify-center overflow-hidden whitespace-nowrap ${
                        isAnchor
                          ? 'border-amber-500 ring-2 ring-amber-400/50 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                          : isSel
                          ? isCompleted
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : ''
                          : 'bg-zinc-50 dark:bg-zinc-800/40 text-zinc-400 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800 line-through'
                      }`}
                      style={
                        !isAnchor && isSel && !isCompleted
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
                            <span className="hidden sm:inline">{parts.prefix}</span>
                            <span>{parts.core}</span>
                            {parts.suffix && (
                              <span className="hidden sm:inline">{parts.suffix}</span>
                            )}
                          </>
                        ) : (
                          item.label
                        )}
                      </span>
                      {isCompleted && (
                        <span className="text-[9px] opacity-90 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
                          済
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs">
      {/* 1行折りたたみヘッダーカード */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300 font-sans">
                {isEditMode
                  ? '登録済みタスクの編集'
                  : regularTask
                  ? '先生配信の定期テスト課題'
                  : '新規学習タスク作成'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-sans">{activeSubject?.name || '教科未選択'}</span>
              <span aria-hidden="true">·</span>
              <span>
                期日 {deadline}（残り {previewCalculation.days}日）
              </span>
            </div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5 flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <span className="truncate">
                {taskTitle || activeMaterial?.name || '新規学習タスク'}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMetaEdit((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showMetaEdit ? '基本設定を閉じる' : 'タスク名・教科・期日を変更'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>閉じる</span>
            </button>
          </div>
        </div>

        {/* 折りたたみ式の詳細メタ設定フォーム */}
        {showMetaEdit && (
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                タスク名称
              </label>
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => {
                  setTaskTitle(e.target.value);
                  setTitleManuallyEdited(true);
                }}
                placeholder="例: 2学期期末考査（チャート式 数学II+B）"
                required
                className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                教科
              </label>
              <select
                value={selectedSubjectId}
                disabled={isEditMode}
                onChange={(e) => handleSelectSubject(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                完了期日
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 font-mono tabular-nums"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                  演習教材（参考書・問題集）
                </label>
                <span className="text-[10px] text-zinc-400">教科書はタスク対象外</span>
              </div>
              <select
                value={activeMaterial?.id || ''}
                disabled={isEditMode || subjectPracticeMaterials.length === 0}
                onChange={(e) => handleSelectMaterial(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
              >
                {subjectPracticeMaterials.length === 0 ? (
                  <option value="">（この教科に演習教材がありません）</option>
                ) : (
                  subjectPracticeMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        )}

        {/* 定期テスト課題コンテキスト & 複数演習教材の目立つタブ切替 */}
        {regularTask && (
          <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
              <div className="flex items-center gap-1.5 min-w-0">
                <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                  テスト範囲案内: {regularTask.scope}
                </span>
              </div>
              {regularTask.notes && (
                <span className="text-zinc-500 dark:text-zinc-400">
                  指示: {regularTask.notes}
                </span>
              )}
            </div>

            {recommendedPracticeMaterials.length > 0 && !isEditMode && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  範囲内の演習教材:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {recommendedPracticeMaterials.map((mat) => {
                    const isSel = mat.id === activeMaterial?.id;
                    const existing = existingTaskByMaterialForRegular.get(mat.id);
                    const existingPace = existing ? calculateTaskPace(existing, currentJstDate) : null;
                    const existingPct =
                      existingPace && existingPace.totalItems > 0
                        ? Math.round(
                            (existingPace.completedItems / existingPace.totalItems) * 100
                          )
                        : 0;
                    const statusLabel = existing
                      ? `登録済 · ${existingPct}%`
                      : '未作成';

                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => handleSelectMaterial(mat.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap font-mono tabular-nums ${
                          isSel
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {mat.name}（{statusLabel}）
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 教材未選択時 */}
      {!activeMaterial ? (
        <div className="p-6 rounded-lg bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 text-center space-y-1.5 text-xs text-zinc-500">
          <div className="font-semibold text-zinc-700 dark:text-zinc-300">
            この教科には登録済みの演習教材（参考書・問題集）がありません
          </div>
          <p className="text-[11px]">
            教科書のみが登録されている場合や教材が未登録の場合は、「記録する」画面の「教材を追加」から問題集を追加するか、上の「基本設定」から他の教科を選択してください。
          </p>
        </div>
      ) : (
        /* 2カラムメイン：左＝直感的範囲引き算 / 右＝ライブ日割り負荷 */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* 左：問題範囲選択エリア */}
          <div className="lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5 sm:p-4 space-y-3">
            {/* 操作モード＆除外表示・リセットバー */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-1 p-1 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode('range');
                    setRangeAnchorIndex(null);
                  }}
                  className={`px-2.5 py-1.5 rounded font-bold cursor-pointer whitespace-nowrap ${
                    selectionMode === 'range'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  2タップ連続範囲で除外/選択
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode('single');
                    setRangeAnchorIndex(null);
                  }}
                  className={`px-2.5 py-1.5 rounded font-bold cursor-pointer whitespace-nowrap ${
                    selectionMode === 'single'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  1問ずつ切替
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {chapters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHideExcluded((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      hideExcluded
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {hideExcluded ? '除外済みを非表示中' : '除外済みを隠す'}
                  </button>
                )}

                {regularTask && !isEditMode && (
                  <button
                    type="button"
                    onClick={handleResetToTeacherScope}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>配信範囲に戻す</span>
                  </button>
                )}

                {chapters.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllStructured}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>全選択に戻す</span>
                  </button>
                )}

                {orderedDraftItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRangeAnchorIndex(null);
                      setSelectedItemsMap({});
                    }}
                    className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-500 hover:text-rose-600 cursor-pointer whitespace-nowrap"
                  >
                    すべて解除
                  </button>
                )}
              </div>
            </div>

            {/* 連続範囲ガイダンス & 事前件数プレビュー付きクイック番号指定 */}
            <div className="p-2.5 rounded-md bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-zinc-600 dark:text-zinc-300 flex items-center gap-2 flex-wrap">
                {chapters.length === 0 ? (
                  <span>
                    開始〜終了{itemTypeLabel}を入力して「残す」を押すとチェックリストが作成されます
                  </span>
                ) : selectionMode === 'range' ? (
                  anchorEntry ? (
                    <>
                      <span className="font-bold text-amber-700 dark:text-amber-400">
                        開始点「{anchorEntry.item.label}」を選択中 — 次に終了したい問題を押すと一括で切り替わります
                      </span>
                      <button
                        type="button"
                        onClick={() => setRangeAnchorIndex(null)}
                        className="underline text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        選択解除
                      </button>
                    </>
                  ) : (
                    <span>
                      「最初の問題」→「最後の問題」の順に2回タップすると間の問題を一括除外/復活できます
                    </span>
                  )
                ) : (
                  <span>問題タイルをタップするごとに「やる / 外す」が切り替わります</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                <input
                  type="number"
                  min={1}
                  aria-label="開始番号"
                  value={rangeStartInput}
                  onChange={(e) => setRangeStartInput(e.target.value)}
                  className="w-15 px-1.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                />
                <span className="text-zinc-400">〜</span>
                <input
                  type="number"
                  min={1}
                  aria-label="終了番号"
                  value={rangeEndInput}
                  onChange={(e) => setRangeEndInput(e.target.value)}
                  className="w-15 px-1.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                />
                <button
                  type="button"
                  onClick={() => applyNumericRange('exclude')}
                  className="px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                >
                  除外 ({quickRangeMatchCount}問)
                </button>
                <button
                  type="button"
                  onClick={() => applyNumericRange('select')}
                  className="px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  残す ({quickRangeMatchCount}問)
                </button>
              </div>
            </div>

            {/* 章ごとの問題グリッド */}
            {chapters.length === 0 ? (
              <div className="p-5 text-center text-xs text-zinc-600 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg space-y-1.5">
                <BookOpen className="w-5 h-5 text-zinc-400 mx-auto" />
                <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                  『{activeMaterial.name}』には章・節の構成がまだ登録されていません
                </div>
                <p className="text-[11px]">
                  上の数値範囲から開始〜終了{itemTypeLabel}を入力して「残す」を押すと、ページ単位のチェックリストが生成されます。
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {primaryChapters.map((ch) => renderChapterCard(ch))}

                {otherChapters.length > 0 && !showOtherChapters && (
                  <div className="pt-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setRangeAnchorIndex(null);
                        setShowOtherChapters(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>
                        その他の章を表示（他{otherChapters.length}章
                        {otherChaptersSelectedCount > 0
                          ? ` · ${otherChaptersSelectedCount}問選択中`
                          : ''}
                        ）
                      </span>
                    </button>
                  </div>
                )}

                {otherChapters.length > 0 && showOtherChapters && (
                  <div className="pt-2 border-t border-dashed border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="font-semibold">テスト範囲外の章（その他の章）</span>
                      <button
                        type="button"
                        onClick={() => {
                          setRangeAnchorIndex(null);
                          setShowOtherChapters(false);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>その他の章を閉じる</span>
                      </button>
                    </div>
                    {otherChapters.map((ch) => renderChapterCard(ch))}
                  </div>
                )}
              </div>
            )}

            {/* ページ範囲などで生成された構造外アイテム */}
            {extraPageKeys.length > 0 && (
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                    ページ指定などで追加された項目（{extraPageKeys.length}件・タップで除外）
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 max-h-48 overflow-y-auto font-mono tabular-nums">
                  {extraPageKeys.map(([key, item]) => {
                    const parts = splitItemLabelForResponsive(item.label);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setSelectedItemsMap((prev) => {
                            const next = { ...prev };
                            delete next[key];
                            return next;
                          })
                        }
                        title={item.label}
                        className={`relative h-[38px] w-full min-w-0 px-5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer flex items-center justify-center overflow-hidden whitespace-nowrap ${
                          item.isCompleted
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : ''
                        }`}
                        style={
                          !item.isCompleted
                            ? {
                                backgroundColor: accentColor,
                                color: accentForeground,
                                borderColor: accentColor,
                              }
                            : undefined
                        }
                      >
                        <Check className="w-3 h-3 absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <span className="truncate">
                          {parts.hasPrefix ? (
                            <>
                              <span className="hidden sm:inline">{parts.prefix}</span>
                              <span>{parts.core}</span>
                              {parts.suffix && (
                                <span className="hidden sm:inline">{parts.suffix}</span>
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
              </div>
            )}
          </div>

          {/* 右：リアルタイム日割り負荷シミュレーター */}
          <aside className="lg:col-span-4 lg:sticky lg:top-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-4">
            <div>
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                リアルタイム計画シミュレーション
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                  1日あたりの目標
                </span>
                <div className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
                  {previewCalculation.quota}{' '}
                  <span className="text-xs font-medium text-zinc-500 font-sans">問(頁) / 日</span>
                </div>
              </div>
              <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                {totalStructureItemCount > 0 ? (
                  <>
                    やる問題 {previewCalculation.remainingCount}問（全{totalStructureItemCount}問中{' '}
                    {Math.max(0, totalStructureItemCount - previewCalculation.totalCount)}問除外）
                  </>
                ) : (
                  <>選択項目 {previewCalculation.totalCount}件（残り {previewCalculation.remainingCount}件）</>
                )}
              </div>
            </div>

            {/* 予備日クイック選択 */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300 font-sans">
                  予備日（見直し・調整）
                </span>
                <span className="text-zinc-500">
                  実質学習日 {previewCalculation.effDays}日 / {previewCalculation.days}日
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono tabular-nums">
                {[0, 1, 2, 3].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setBufferDays(d)}
                    className={`py-1.5 rounded font-bold cursor-pointer ${
                      bufferDays === d
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {d}日
                  </button>
                ))}
              </div>
            </div>

            {/* ペース診断と最初の3日間の割り当てイメージ */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                  <span>負荷目安</span>
                </span>
                <span className="font-bold text-zinc-900 dark:text-zinc-100">{paceLabel}</span>
              </div>

              {remainingDraftItems.length > 0 && previewCalculation.quota > 0 && (
                <div className="space-y-1.5 text-[11px] tabular-nums">
                  <div className="text-zinc-500 dark:text-zinc-400">
                    最初の3日間の割り当てイメージ:
                  </div>
                  {[0, 1, 2].map((dayIdx) => {
                    const startIdx = dayIdx * previewCalculation.quota;
                    const slice = remainingDraftItems.slice(
                      startIdx,
                      startIdx + previewCalculation.quota
                    );
                    if (slice.length === 0) return null;
                    const dayLabel = dayIdx === 0 ? '今日' : dayIdx === 1 ? '明日' : '明後日';
                    return (
                      <div
                        key={dayIdx}
                        className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-zinc-700 dark:text-zinc-300 shrink-0">
                          {dayLabel}
                        </span>
                        <span className="text-zinc-600 dark:text-zinc-400 truncate font-mono">
                          {slice[0].label}
                          {slice.length > 1 ? ` 〜 ${slice[slice.length - 1].label}` : ''}（
                          {slice.length}問）
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {validationError && (
              <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-[11px] text-rose-800 dark:text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving || previewCalculation.totalCount === 0 || !activeMaterial}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-md text-xs font-bold cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              <span>
                {isSaving
                  ? '保存中...'
                  : isEditMode
                  ? '変更を保存する'
                  : 'この範囲で学習タスクを作成する'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </aside>
        </div>
      )}
    </form>
  );
};
