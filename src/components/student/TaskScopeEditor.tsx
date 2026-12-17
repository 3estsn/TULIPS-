/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  Check,
  FileText,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import { TaskEditorIntent, useApp } from '../../context/AppContext.tsx';
import {
  Material,
  RegularTestTask,
  StudentTask,
  StudentTaskItem,
  calculateTaskPace,
  canUserViewMaterialInRecord,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import { diffIsoDays, getJstDateOffsetIso } from '../../utils/jstDate.ts';
import {
  MAX_RANGE_ITEMS,
  SCOPE_PREFIX_OPTIONS,
  ScopePrefixOption,
  buildDefaultSelectedItemsForMaterial,
  buildSelectedMapFromExistingTask,
  detectScopePrefix,
  makeRangeItemKey,
  mergeStudentTaskItemsWithCompletion,
  parseFirstNumberFromLabel,
  resolvePracticeMaterialsForRegularTask,
  splitItemLabelForResponsive,
} from '../../utils/taskScopeResolver.ts';

interface TaskScopeEditorProps {
  intent: TaskEditorIntent;
  onClose: () => void;
  onSaved: (savedTask: StudentTask) => void;
}

function inferInitialPrefix(
  itemsMap: Record<string, StudentTaskItem>,
  material?: Material,
  regularTask?: RegularTestTask
): ScopePrefixOption {
  const firstItem = Object.values(itemsMap)[0];
  if (firstItem?.label) {
    return detectScopePrefix(firstItem.label);
  }
  const targetScope = material
    ? regularTask?.targetScopes?.find((ts) => ts.materialId === material.id)
    : undefined;
  if (targetScope?.label) {
    return detectScopePrefix(targetScope.label);
  }
  if (regularTask?.scope) {
    return detectScopePrefix(regularTask.scope);
  }
  return 'p.';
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

  // 選択中アイテムマップ
  const [selectedItemsMap, setSelectedItemsMap] = useState<Record<string, StudentTaskItem>>(() => {
    if (isEditMode && editingTask) {
      return buildSelectedMapFromExistingTask(editingTask.items);
    }
    if (regularTask) {
      const mat =
        practiceMaterials.find((m) => m.id === initialMaterialId) ||
        materials.find((m) => m.id === initialMaterialId);
      return buildDefaultSelectedItemsForMaterial(mat, regularTask);
    }
    return {};
  });

  const [showMetaEdit, setShowMetaEdit] = useState<boolean>(
    () => intent.mode === 'create_custom'
  );
  const [rangePrefix, setRangePrefix] = useState<ScopePrefixOption>(() => {
    const initMat =
      practiceMaterials.find((m) => m.id === initialMaterialId) ||
      materials.find((m) => m.id === initialMaterialId);
    return inferInitialPrefix(selectedItemsMap, initMat, regularTask);
  });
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
    if (intent.mode === 'edit' && intent.editingTask) {
      const t = intent.editingTask;
      const mat = materials.find((m) => m.id === t.materialId);
      const nextMap = buildSelectedMapFromExistingTask(t.items);
      setSelectedSubjectId(t.subjectId);
      setSelectedMaterialId(t.materialId);
      setTaskTitle(t.title);
      setTitleManuallyEdited(true);
      setDeadline(t.deadline);
      setBufferDays(t.bufferDays);
      setSelectedItemsMap(nextMap);
      setRangePrefix(inferInitialPrefix(nextMap, mat, regularTask));
      setShowMetaEdit(false);
    } else if (intent.mode === 'create_from_regular' && intent.regularTask) {
      const rt = intent.regularTask;
      const recMats = resolvePracticeMaterialsForRegularTask(rt, materials);
      const targetMat =
        (intent.initialMaterialId
          ? practiceMaterials.find((m) => m.id === intent.initialMaterialId) ||
            materials.find((m) => m.id === intent.initialMaterialId)
          : undefined) ||
        recMats[0] ||
        practiceMaterials.find((m) => m.subjectId === rt.subjectId);
      const nextMap = buildDefaultSelectedItemsForMaterial(targetMat, rt);
      setSelectedSubjectId(rt.subjectId);
      setSelectedMaterialId(targetMat?.id || '');
      setTaskTitle(targetMat ? `${rt.title}（${targetMat.name}）` : `${rt.title} 対策`);
      setTitleManuallyEdited(false);
      setDeadline(rt.deadline);
      setBufferDays(2);
      setSelectedItemsMap(nextMap);
      setRangePrefix(inferInitialPrefix(nextMap, targetMat, rt));
      setShowMetaEdit(false);
    } else {
      const subId = subjects[0]?.id || 'math';
      const firstMat = practiceMaterials.find((m) => m.subjectId === subId);
      setSelectedSubjectId(subId);
      setSelectedMaterialId(firstMat?.id || '');
      setTaskTitle(firstMat ? `${firstMat.name} 学習タスク` : '');
      setTitleManuallyEdited(false);
      setSelectedItemsMap({});
      setRangePrefix('p.');
      setShowMetaEdit(true);
    }
  }, [intent, materials, practiceMaterials, subjects, regularTask]);

  // 教材切り替えハンドラ
  const handleSelectMaterial = (matId: string) => {
    setSelectedMaterialId(matId);
    setValidationError('');
    const nextMat =
      practiceMaterials.find((m) => m.id === matId) ||
      materials.find((m) => m.id === matId);

    if (!titleManuallyEdited && nextMat) {
      setTaskTitle(
        regularTask
          ? `${regularTask.title}（${nextMat.name}）`
          : `${nextMat.name} 学習タスク`
      );
    }

    if (intent.mode === 'create_from_regular' && regularTask) {
      const nextMap = buildDefaultSelectedItemsForMaterial(nextMat, regularTask);
      setSelectedItemsMap(nextMap);
      setRangePrefix(inferInitialPrefix(nextMap, nextMat, regularTask));
    } else if (!isEditMode) {
      setSelectedItemsMap({});
    }
  };

  // 教科切り替えハンドラ
  const handleSelectSubject = (subId: string) => {
    setSelectedSubjectId(subId);
    setValidationError('');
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
        const nextMap = buildDefaultSelectedItemsForMaterial(nextMat, regularTask);
        setSelectedItemsMap(nextMap);
        setRangePrefix(inferInitialPrefix(nextMap, nextMat, regularTask));
      } else {
        setSelectedItemsMap({});
      }
    }
  };

  // クイック番号指定の一致件数プレビュー
  const quickRangeCount = useMemo(() => {
    const sNum = Number(rangeStartInput);
    const eNum = Number(rangeEndInput);
    if (!rangeStartInput.trim() || !rangeEndInput.trim() || Number.isNaN(sNum) || Number.isNaN(eNum)) {
      return 0;
    }
    const min = Math.max(1, Math.floor(Math.min(sNum, eNum)));
    const max = Math.max(min, Math.floor(Math.max(sNum, eNum)));
    return Math.min(MAX_RANGE_ITEMS, max - min + 1);
  }, [rangeStartInput, rangeEndInput]);

  // 範囲の追加 / 範囲の除外
  const applyNumericRange = (mode: 'add' | 'exclude') => {
    setValidationError('');
    const sNum = Number(rangeStartInput);
    const eNum = Number(rangeEndInput);
    if (!rangeStartInput.trim() || !rangeEndInput.trim() || Number.isNaN(sNum) || Number.isNaN(eNum)) {
      setValidationError('開始番号・終了番号には数値を入力してください。');
      return;
    }
    const min = Math.max(1, Math.floor(Math.min(sNum, eNum)));
    const max = Math.max(min, Math.floor(Math.max(sNum, eNum)));

    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      if (mode === 'add') {
        const count = Math.min(MAX_RANGE_ITEMS, max - min + 1);
        const isPage = rangePrefix.trim().toLowerCase().startsWith('p');
        for (let i = 0; i < count; i++) {
          const num = min + i;
          const key = makeRangeItemKey(rangePrefix, num);
          if (!next[key]) {
            next[key] = {
              id: `task-item-${Date.now()}-${num}-${i}`,
              label: `${rangePrefix}${num}`,
              page: isPage ? num : undefined,
              isCompleted: false,
            };
          }
        }
      } else {
        for (const [k, item] of Object.entries(next)) {
          const numVal = parseFirstNumberFromLabel(item.label) ?? item.page;
          if (numVal !== undefined && numVal >= min && numVal <= max) {
            delete next[k];
          }
        }
      }
      return next;
    });
  };

  const handleResetToTeacherScope = () => {
    if (!regularTask || !activeMaterial) return;
    setValidationError('');
    const nextMap = buildDefaultSelectedItemsForMaterial(activeMaterial, regularTask);
    setSelectedItemsMap(nextMap);
    setRangePrefix(inferInitialPrefix(nextMap, activeMaterial, regularTask));
  };

  // 選択中アイテムを番号・ラベル順で整列した配列を作成
  const orderedEntries = useMemo(() => {
    return Object.entries(selectedItemsMap).sort(([, a], [, b]) => {
      const numA = parseFirstNumberFromLabel(a.label) ?? a.page ?? Number.MAX_SAFE_INTEGER;
      const numB = parseFirstNumberFromLabel(b.label) ?? b.page ?? Number.MAX_SAFE_INTEGER;
      if (numA !== numB) return numA - numB;
      return a.label.localeCompare(b.label, 'ja');
    });
  }, [selectedItemsMap]);

  const orderedDraftItems = useMemo(
    () => orderedEntries.map(([, item]) => item),
    [orderedEntries]
  );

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
        'タスクに含める項目が0件です。少なくとも1つ以上の項目を追加してください。'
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

  const unitCountSuffix = rangePrefix === 'p.' ? '頁' : '問';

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

        {/* 定期テスト課題コンテキスト & 複数演習教材のタブ切替 */}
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
                    const statusLabel = existing ? `登録済 · ${existingPct}%` : '未作成';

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
            教科書のみが登録されている場合や教材が未登録の場合は、「記録する」画面の「新しい教材を追加」から問題集を追加するか、上の「基本設定」から他の教科を選択してください。
          </p>
        </div>
      ) : (
        /* 2カラムメイン：左＝数値範囲ビルダー＆項目グリッド / 右＝ライブ日割り負荷 */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* 左：学習範囲エリア */}
          <div className="lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5 sm:p-4 space-y-3">
            {/* 単位＆リセットバー */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                  単位
                </span>
                <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[11px] font-mono">
                  {SCOPE_PREFIX_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRangePrefix(opt)}
                      className={`px-2.5 py-1.5 rounded font-bold cursor-pointer whitespace-nowrap ${
                        rangePrefix === opt
                          ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {opt.trim()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {regularTask && (
                  <button
                    type="button"
                    onClick={handleResetToTeacherScope}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>配信範囲に戻す</span>
                  </button>
                )}

                {orderedDraftItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedItemsMap({})}
                    className="px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-500 hover:text-rose-600 cursor-pointer whitespace-nowrap"
                  >
                    すべて解除
                  </button>
                )}
              </div>
            </div>

            {/* 数値範囲の追加・除外バー */}
            <div className="p-2.5 rounded-md bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                開始〜終了番号を入力して、チェックリストへ追加または除外できます（1回最大{MAX_RANGE_ITEMS}件）
              </div>

              <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                <input
                  type="number"
                  min={1}
                  aria-label="開始番号"
                  value={rangeStartInput}
                  onChange={(e) => setRangeStartInput(e.target.value)}
                  className="w-16 px-1.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                />
                <span className="text-zinc-400">〜</span>
                <input
                  type="number"
                  min={1}
                  aria-label="終了番号"
                  value={rangeEndInput}
                  onChange={(e) => setRangeEndInput(e.target.value)}
                  className="w-16 px-1.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                />
                <button
                  type="button"
                  disabled={quickRangeCount === 0 || orderedDraftItems.length === 0}
                  onClick={() => applyNumericRange('exclude')}
                  className="min-h-[34px] px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold hover:bg-rose-100 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  除外
                </button>
                <button
                  type="button"
                  disabled={quickRangeCount === 0}
                  onClick={() => applyNumericRange('add')}
                  className="min-h-[34px] px-3 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  追加 ({quickRangeCount}
                  {unitCountSuffix})
                </button>
              </div>
            </div>

            {/* 選択済みチェックリスト項目 */}
            {orderedEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg space-y-1">
                <div className="font-semibold text-zinc-700 dark:text-zinc-300">
                  まだ学習項目が追加されていません
                </div>
                <p className="text-[11px]">
                  上の範囲入力から開始〜終了番号を指定して「追加」を押してください。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300 font-mono tabular-nums">
                    対象項目 {orderedEntries.length}件（タップで除外）
                  </span>
                  {orderedDraftItems.some((it) => it.isCompleted) && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                      緑色の項目は完了済
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 max-h-[360px] overflow-y-auto font-mono tabular-nums">
                  {orderedEntries.map(([key, item]) => {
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
                        title={`${item.label}${item.isCompleted ? '（完了済）' : ''} — タップで除外`}
                        className={`relative min-h-[40px] w-full min-w-0 px-5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer flex items-center justify-center overflow-hidden whitespace-nowrap transition-opacity hover:opacity-85 ${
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
                        {item.isCompleted && (
                          <span className="text-[9px] opacity-90 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
                            済
                          </span>
                        )}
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
                  <span className="text-xs font-medium text-zinc-500 font-sans">件 / 日</span>
                </div>
              </div>
              <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                選択項目 {previewCalculation.totalCount}件（残り {previewCalculation.remainingCount}件）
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
                          {slice.length}件）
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
