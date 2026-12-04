/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  FileText,
  MinusCircle,
  PlusCircle,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import { TaskEditorIntent, useApp } from '../../context/AppContext.tsx';
import {
  Material,
  MaterialChapter,
  MaterialSection,
  MaterialUnitItem,
  RegularTestTask,
  StudentTask,
  StudentTaskItem,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import {
  buildDefaultSelectedItemsForMaterial,
  buildSelectedMapFromExistingTask,
  mergeStudentTaskItemsWithCompletion,
  resolvePracticeMaterialsForRegularTask,
} from '../../utils/taskScopeResolver.ts';

interface TaskScopeEditorProps {
  intent: TaskEditorIntent;
  onClose: () => void;
  onSaved: (savedTask: StudentTask) => void;
}

export const TaskScopeEditor: React.FC<TaskScopeEditorProps> = ({
  intent,
  onClose,
  onSaved,
}) => {
  const {
    currentUser,
    subjects,
    materials,
    studentTasks,
    accentColor,
    accentForeground,
    addStudentTask,
    updateStudentTask,
    setUxPreviewTarget,
  } = useApp();

  const isEditMode = intent.mode === 'edit' && !!intent.editingTask;
  const regularTask: RegularTestTask | undefined = intent.regularTask;
  const editingTask: StudentTask | undefined = intent.editingTask;

  // 演習教材のみ抽出（教科書はタスク登録対象外）
  const practiceMaterials = useMemo(
    () => materials.filter((m) => isPracticeMaterial(m)),
    [materials]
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
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().split('T')[0];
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

  // intent が切り替わった場合の再同期（すでに編集画面が開いている状態で別タスクを開いた場合）
  useEffect(() => {
    setValidationError('');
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
    } else {
      const subId = subjects[0]?.id || 'math';
      const firstMat = practiceMaterials.find((m) => m.subjectId === subId);
      setSelectedSubjectId(subId);
      setSelectedMaterialId(firstMat?.id || '');
      setTaskTitle(firstMat ? `${firstMat.name} 学習タスク` : '');
      setTitleManuallyEdited(false);
      setSelectedItemsMap({});
    }
  }, [intent, materials, practiceMaterials, subjects]);

  // 教材構造のチャプターを初期展開 & クイック範囲入力の初期値調整
  useEffect(() => {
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
        setRangeStartInput(String(Math.min(...allNums)));
        setRangeEndInput(String(Math.max(...allNums)));
      }
    }
  }, [activeMaterial?.id]);

  // 教材切り替えハンドラ（定期テスト作成時は範囲を自動プリフィル、タイトルも未編集なら追従）
  const handleSelectMaterial = (matId: string) => {
    setSelectedMaterialId(matId);
    setValidationError('');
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
        setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(nextMat, regularTask));
      } else {
        setSelectedItemsMap({});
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

  // 1アイテムトグル（引き算・追加の両方）
  const toggleItemSelection = (
    item: MaterialUnitItem,
    chapterTitle: string,
    sectionTitle: string
  ) => {
    setValidationError('');
    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = makeDraftItemFromUnit(item, chapterTitle, sectionTitle);
      }
      return next;
    });
  };

  // 章内の全アイテム一括選択/解除
  const toggleChapterAllItems = (ch: MaterialChapter) => {
    setValidationError('');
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

  // 節内の全アイテム一括選択/解除
  const toggleSectionAllItems = (sec: MaterialSection, chapterTitle: string) => {
    setValidationError('');
    if (sec.items.length === 0) return;
    const allSelected = sec.items.every((it) => !!selectedItemsMap[it.id]);
    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      if (allSelected) {
        sec.items.forEach((it) => {
          delete next[it.id];
        });
      } else {
        sec.items.forEach((it) => {
          if (!next[it.id]) {
            next[it.id] = makeDraftItemFromUnit(it, chapterTitle, sec.title);
          }
        });
      }
      return next;
    });
  };

  // 範囲の選択追加 / 範囲の除外（引き算）
  const applyNumericRange = (mode: 'select' | 'exclude') => {
    setValidationError('');
    const sNum = Number(rangeStartInput);
    const eNum = Number(rangeEndInput);
    if (isNaN(sNum) || isNaN(eNum)) {
      setValidationError('開始番号・終了番号には数値を入力してください。');
      return;
    }
    const min = Math.min(sNum, eNum);
    const max = Math.max(sNum, eNum);

    const chapters = Array.isArray(activeMaterial?.structure?.chapters)
      ? activeMaterial!.structure!.chapters
      : [];

    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      let matchedStructured = false;

      for (const ch of chapters) {
        for (const sec of ch.sections || []) {
          for (const it of sec.items || []) {
            const val = it.itemNumber ?? it.page;
            if (val !== undefined && val >= min && val <= max) {
              matchedStructured = true;
              if (mode === 'select') {
                if (!next[it.id]) {
                  next[it.id] = makeDraftItemFromUnit(it, ch.title, sec.title);
                }
              } else {
                delete next[it.id];
              }
            }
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

  // 初期指定範囲にリセット（定期テスト課題作成時）
  const handleResetToTeacherScope = () => {
    if (!regularTask || !activeMaterial) return;
    setValidationError('');
    setSelectedItemsMap(buildDefaultSelectedItemsForMaterial(activeMaterial, regularTask));
  };

  // 構造外のカスタムページ生成アイテム
  const extraPageKeys = useMemo(() => {
    const structuredIds = new Set<string>();
    (activeMaterial?.structure?.chapters || []).forEach((ch) =>
      ch.sections.forEach((sec) =>
        sec.items.forEach((it) => structuredIds.add(it.id))
      )
    );
    return Object.entries(selectedItemsMap).filter(([key]) => !structuredIds.has(key));
  }, [selectedItemsMap, activeMaterial]);

  // 選択中アイテムを構造順＋ページ順で整列した配列を作成
  const orderedDraftItems = useMemo(() => {
    const result: StudentTaskItem[] = [];
    const usedKeys = new Set<string>();

    (activeMaterial?.structure?.chapters || []).forEach((ch) => {
      ch.sections.forEach((sec) => {
        sec.items.forEach((it) => {
          if (selectedItemsMap[it.id]) {
            result.push(selectedItemsMap[it.id]);
            usedKeys.add(it.id);
          }
        });
      });
    });

    const extras = Object.entries(selectedItemsMap)
      .filter(([key]) => !usedKeys.has(key))
      .map(([, item]) => item)
      .sort((a, b) => (a.page ?? 0) - (b.page ?? 0));

    return [...result, ...extras];
  }, [selectedItemsMap, activeMaterial]);

  // 日割りシミュレーション
  const previewCalculation = useMemo(() => {
    const count = orderedDraftItems.length;
    const refDate = new Date();
    refDate.setHours(0, 0, 0, 0);
    const deadDate = new Date(deadline + 'T00:00:00');
    const diff =
      Math.floor((deadDate.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const days = Math.max(1, isNaN(diff) ? 1 : diff);
    const effDays = Math.max(1, days - Math.max(0, bufferDays));
    const quota = count === 0 ? 0 : Math.ceil(count / effDays);
    return { count, days, effDays, quota };
  }, [orderedDraftItems.length, deadline, bufferDays]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!activeMaterial) {
      setValidationError('演習教材を選択してください（教科書はタスク登録対象外です）。');
      return;
    }

    if (orderedDraftItems.length === 0) {
      setValidationError('タスクに含める項目が0件です。少なくとも1つ以上の項目を残すか選択してください。');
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

  const chapters = activeMaterial?.structure?.chapters || [];
  const totalStructureItemCount = chapters.reduce(
    (sum, ch) => sum + ch.sections.reduce((sSum, sec) => sSum + sec.items.length, 0),
    0
  );

  // この定期テストで既にタスク化済みの教材IDセット
  const existingMaterialIdsForRegular = useMemo(() => {
    if (!regularTask) return new Set<string>();
    return new Set(
      studentTasks
        .filter((st) => st.regularTestTaskId === regularTask.id)
        .map((st) => st.materialId)
    );
  }, [regularTask, studentTasks]);

  const itemTypeLabel =
    activeMaterial?.structure?.itemTypeDefault === 'numbered' ? '問題/例題番号' : 'ページ';

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* ヘッダー */}
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <div>
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            {isEditMode
              ? '登録済み学習タスクの範囲・設定編集'
              : regularTask
              ? '定期テスト課題からのタスク作成（不要な範囲を引き算して確定）'
              : '新規学習タスクの作成'}
          </div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 flex items-center space-x-2">
            <CalendarCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
            <span>
              {isEditMode
                ? `『${editingTask?.title}』の学習範囲を編集`
                : '参考書・問題集の範囲確認と除外設定'}
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setUxPreviewTarget('student_scope')}
            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>改善UIプレビュー</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>閉じる</span>
          </button>
        </div>
      </div>

      {/* 教員配信課題の参照コンテキスト（教科書情報を含む全範囲案内） */}
      {regularTask && (
        <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center space-x-1.5 font-bold text-zinc-900 dark:text-zinc-100">
              <FileText className="w-3.5 h-3.5 text-zinc-500" />
              <span>先生からのテスト範囲案内: {regularTask.title}</span>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              提出期限: {regularTask.deadline} · {regularTask.teacherName}
            </span>
          </div>

          <div className="text-xs text-zinc-800 dark:text-zinc-200 font-medium">
            {regularTask.scope}
          </div>

          {regularTask.notes && (
            <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
              指示: {regularTask.notes}
            </div>
          )}

          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1 border-t border-zinc-200/70 dark:border-zinc-700/60">
            ※ 教科書は範囲確認専用のためタスク一覧には登録されません。下の演習教材で、すでに解ける問題や不要な項目をクリックして外してください。
          </div>

          {/* 複数の演習教材がテスト範囲に含まれる場合の切り替え */}
          {recommendedPracticeMaterials.length > 1 && !isEditMode && (
            <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                範囲内の演習教材を切り替え:
              </span>
              {recommendedPracticeMaterials.map((mat) => {
                const isSelected = mat.id === activeMaterial?.id;
                const alreadyCreated = existingMaterialIdsForRegular.has(mat.id);
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => handleSelectMaterial(mat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {mat.name}
                    {alreadyCreated ? '（登録済）' : ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 基本設定フィールド */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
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
            className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
            教科
          </label>
          <select
            value={selectedSubjectId}
            disabled={isEditMode}
            onChange={(e) => handleSelectSubject(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              演習教材（参考書・問題集）
            </label>
            <span className="text-[10px] text-zinc-400">教科書は対象外</span>
          </div>
          <select
            value={activeMaterial?.id || ''}
            disabled={isEditMode || subjectPracticeMaterials.length === 0}
            onChange={(e) => handleSelectMaterial(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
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

        <div>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
            完了期日（テスト初日など）
          </label>
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 tabular-nums"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              予備日数
            </label>
            <span className="text-[10px] text-zinc-400">見直し・調整日</span>
          </div>
          <div className="flex items-center space-x-2">
            <input
              type="number"
              min={0}
              max={14}
              value={bufferDays}
              onChange={(e) => setBufferDays(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 px-2 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center tabular-nums"
            />
            <span className="text-xs text-zinc-600 dark:text-zinc-400">日間を予備日に確保</span>
          </div>
        </div>
      </div>

      {/* 教材構造・引き算範囲エディタ本体 */}
      {!activeMaterial ? (
        <div className="p-5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-center space-y-1.5 text-xs text-zinc-500">
          <div className="font-semibold text-zinc-700 dark:text-zinc-300">
            この教科には登録済みの演習教材（参考書・問題集）がありません
          </div>
          <p className="text-[11px]">
            教科書のみが登録されている場合や教材が未登録の場合は、学習記録画面の「新しい教材を追加」から演習用問題集を追加するか、他の教科を選択してください。
          </p>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-3">
          {/* 構造ヘッダー */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center space-x-1.5">
                <BookOpen className="w-3.5 h-3.5 text-zinc-500" />
                <span>『{activeMaterial.name}』の構成と対象範囲</span>
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                {chapters.length > 0
                  ? `${chapters.length}章 · 全${totalStructureItemCount}項目中 ${orderedDraftItems.length}項目を選択中`
                  : `選択中: ${orderedDraftItems.length}項目（クリックで選択・除外）`}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {regularTask && !isEditMode && (
                <button
                  type="button"
                  onClick={handleResetToTeacherScope}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>配信範囲に戻す</span>
                </button>
              )}

              {orderedDraftItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedItemsMap({})}
                  className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-500 hover:text-rose-600 cursor-pointer"
                >
                  すべて解除
                </button>
              )}
            </div>
          </div>

          {/* クイック範囲追加 / 引き算除外バー */}
          <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-zinc-700 dark:text-zinc-300 text-[11px]">
              {itemTypeLabel}範囲で一括操作:
            </span>
            <div className="flex items-center space-x-1">
              <input
                type="number"
                min={1}
                value={rangeStartInput}
                onChange={(e) => setRangeStartInput(e.target.value)}
                className="w-16 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center tabular-nums"
              />
              <span className="text-zinc-400">〜</span>
              <input
                type="number"
                min={1}
                value={rangeEndInput}
                onChange={(e) => setRangeEndInput(e.target.value)}
                className="w-16 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center tabular-nums"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyNumericRange('select')}
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[11px] font-bold hover:opacity-90 cursor-pointer"
              >
                <PlusCircle className="w-3 h-3" />
                <span>範囲を追加</span>
              </button>
              <button
                type="button"
                onClick={() => applyNumericRange('exclude')}
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px] font-bold hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
              >
                <MinusCircle className="w-3 h-3" />
                <span>範囲を除外</span>
              </button>
            </div>
          </div>

          {/* 章・節・項目の階層表示 */}
          {chapters.length === 0 ? (
            <div className="p-4 text-center text-xs text-zinc-600 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg space-y-1.5 bg-white dark:bg-zinc-900">
              <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                この教材には章・節の構成がまだ登録されていません
              </div>
              <p className="text-[11px]">
                上の「{itemTypeLabel}範囲で一括操作」から開始〜終了ページを入力し「範囲を追加」を押すと、ページ単位のチェックリストが生成されます。
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {chapters.map((ch) => {
                const isExp = expandedChapters[ch.id] ?? true;
                const chAllItems = ch.sections.flatMap((sec) => sec.items);
                const chSelectedCount = chAllItems.filter((it) => !!selectedItemsMap[it.id]).length;
                const allChSelected =
                  chAllItems.length > 0 && chSelectedCount === chAllItems.length;

                return (
                  <div
                    key={ch.id}
                    className="border border-zinc-200 dark:border-zinc-700/80 rounded-lg overflow-hidden bg-white dark:bg-zinc-900"
                  >
                    {/* 章ヘッダー */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-zinc-100/70 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-700/60">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedChapters((prev) => ({ ...prev, [ch.id]: !isExp }))
                        }
                        className="flex items-center space-x-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                      >
                        {isExp ? (
                          <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                        )}
                        <span>{ch.title}</span>
                        {ch.pageStart && (
                          <span className="text-[10px] text-zinc-400 font-normal tabular-nums">
                            p.{ch.pageStart}〜{ch.pageEnd || ''}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {chSelectedCount} / {chAllItems.length} 選択中
                        </span>
                        {chAllItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleChapterAllItems(ch)}
                            className="text-[10px] px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 font-medium cursor-pointer"
                          >
                            {allChSelected ? 'この章を全解除' : 'この章を全選択'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 節と項目チップ */}
                    {isExp && (
                      <div className="p-2.5 space-y-2.5">
                        {ch.sections.map((sec) => {
                          const secSelectedCount = sec.items.filter(
                            (it) => !!selectedItemsMap[it.id]
                          ).length;
                          const allSecSelected =
                            sec.items.length > 0 && secSelectedCount === sec.items.length;

                          return (
                            <div
                              key={sec.id}
                              className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-zinc-800/30 border border-zinc-200/70 dark:border-zinc-800 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                <div className="flex items-center space-x-1.5 font-bold text-zinc-800 dark:text-zinc-200">
                                  <span>{sec.title}</span>
                                  <span className="text-zinc-400 font-normal tabular-nums">
                                    · {secSelectedCount} / {sec.items.length} 項目
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => toggleSectionAllItems(sec, ch.title)}
                                  className="text-[10px] px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-medium cursor-pointer"
                                >
                                  {allSecSelected ? 'この節を全解除' : 'この節を全選択'}
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {sec.items.map((it) => {
                                  const draftItem = selectedItemsMap[it.id];
                                  const isSelected = !!draftItem;
                                  const isCompleted = !!draftItem?.isCompleted;

                                  return (
                                    <button
                                      key={it.id}
                                      type="button"
                                      onClick={() => toggleItemSelection(it, ch.title, sec.title)}
                                      className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer inline-flex items-center space-x-1 tabular-nums ${
                                        isSelected
                                          ? isCompleted
                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                            : ''
                                          : 'bg-white dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100 line-through opacity-75'
                                      }`}
                                      style={
                                        isSelected && !isCompleted
                                          ? {
                                              backgroundColor: accentColor,
                                              color: accentForeground,
                                              borderColor: accentColor,
                                            }
                                          : undefined
                                      }
                                      title={
                                        isSelected
                                          ? isCompleted
                                            ? '完了済み（クリックで範囲から除外）'
                                            : '選択中（クリックで除外）'
                                          : '除外中（クリックでタスクに追加）'
                                      }
                                    >
                                      {isSelected && <Check className="w-3 h-3 shrink-0" />}
                                      <span>{it.label}</span>
                                      {isCompleted && (
                                        <span className="text-[9px] opacity-90">済</span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ページ範囲などで生成された構造外アイテム */}
          {extraPageKeys.length > 0 && (
            <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                  ページ指定などで追加された項目（{extraPageKeys.length}件・クリックで除外）
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {extraPageKeys.map(([key, item]) => (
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
                    className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer inline-flex items-center space-x-1 tabular-nums ${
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
                    <Check className="w-3 h-3" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* バリデーションエラー表示 */}
      {validationError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center space-x-2 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* 日割りシミュレーション＆保存フッター */}
      <div className="p-3.5 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-zinc-200 dark:border-zinc-700">
        <div className="space-y-0.5">
          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center space-x-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span>日割りノルマ自動計算</span>
          </div>
          <div className="text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
            選択 {previewCalculation.count}項目 · 残り {previewCalculation.days}日間（予備日{' '}
            {bufferDays}日 → 実質 {previewCalculation.effDays}日間）
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end space-x-3">
          <div className="text-right tabular-nums">
            <span className="text-[11px] text-zinc-500">1日あたりの目標</span>
            <div className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">
              約 {previewCalculation.quota}{' '}
              <span className="text-xs font-normal">問(頁) / 日</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving || previewCalculation.count === 0 || !activeMaterial}
            className="px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-opacity disabled:opacity-40"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isSaving
              ? '保存中...'
              : isEditMode
              ? '変更を保存する'
              : 'この内容でタスクを作成'}
          </button>
        </div>
      </div>
    </form>
  );
};
