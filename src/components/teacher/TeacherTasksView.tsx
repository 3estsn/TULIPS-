/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Trash2,
  BookOpen,
  CheckCircle2,
  Layers,
  Sparkles,
  Edit2,
  Users,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  Material,
  MaterialChapter,
  RegularTestTargetScope,
  RegularTestTask,
  User,
  calculateTaskPace,
  isPracticeMaterial,
} from '../../domain/models/index.ts';
import { services } from '../../infrastructure/ServiceContainer.ts';
import { getMaterialStructureStats } from '../../utils/materialStructureUtils.ts';
import { TeacherMaterialStructureEditor } from './TeacherMaterialStructureEditor.tsx';

export const TeacherTasksView: React.FC = () => {
  const {
    tasks,
    subjects,
    materials,
    allStudentTasks,
    currentUser,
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
  const [targetGrade, setTargetGrade] = useState<number>(2);
  const [targetClass, setTargetClass] = useState<string>('全クラス');
  const [scope, setScope] = useState<string>('');
  const [deadline, setDeadline] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [notes, setNotes] = useState<string>('');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [targetScopes, setTargetScopes] = useState<RegularTestTargetScope[]>([]);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // クイック範囲挿入用ステート（演習教材と教科書を分離）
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

  // 教科に応じた教材（演習教材 / 教科書 に分離）
  const subjectMaterials = useMemo(
    () => materials.filter((m) => m.subjectId === subjectId),
    [materials, subjectId]
  );
  const subjectPracticeMaterials = useMemo(
    () => subjectMaterials.filter((m) => isPracticeMaterial(m)),
    [subjectMaterials]
  );
  const subjectTextbooks = useMemo(
    () => subjectMaterials.filter((m) => !isPracticeMaterial(m)),
    [subjectMaterials]
  );

  const resetForm = () => {
    setEditingTaskId(null);
    setTitle('2学期期末考査');
    setSubjectId('math');
    setTargetGrade(2);
    setTargetClass('全クラス');
    setScope('');
    const d = new Date();
    d.setDate(d.getDate() + 14);
    setDeadline(d.toISOString().split('T')[0]);
    setNotes('');
    setSelectedMaterialIds([]);
    setTargetScopes([]);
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
    setSelectedMaterialIds(task.materialIds ? [...task.materialIds] : []);
    setTargetScopes(task.targetScopes ? [...task.targetScopes] : []);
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

  // 演習教材の章を targetScopes + scope テキストへ追加
  const handleAppendPracticeChapter = (
    mat: Material,
    ch: MaterialChapter,
    rangeLabel: string
  ) => {
    appendScopeText(`『${mat.name}』${rangeLabel}`);
    if (!selectedMaterialIds.includes(mat.id)) {
      setSelectedMaterialIds((prev) => [...prev, mat.id]);
    }
    setTargetScopes((prev) => {
      const existingIdx = prev.findIndex((ts) => ts.materialId === mat.id);
      if (existingIdx >= 0) {
        const existing = prev[existingIdx];
        const nextChapterIds = Array.from(new Set([...(existing.chapterIds || []), ch.id]));
        const nextList = [...prev];
        nextList[existingIdx] = {
          ...existing,
          materialName: mat.name,
          chapterIds: nextChapterIds,
          label: existing.label ? `${existing.label}、${rangeLabel}` : rangeLabel,
        };
        return nextList;
      }
      return [
        ...prev,
        {
          materialId: mat.id,
          materialName: mat.name,
          chapterIds: [ch.id],
          label: rangeLabel,
        },
      ];
    });
  };

  // 演習教材の番号/ページ範囲を targetScopes + scope テキストへ追加
  const handleAppendPracticeRange = () => {
    const chosenMat =
      subjectPracticeMaterials.find((m) => m.id === rangeMaterialId) ||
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
          <span>教材構造・種別マスター管理</span>
          <span className="text-[11px] text-zinc-500 font-mono tabular-nums">({materials.length})</span>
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

              {/* 演習教材の範囲設定（生徒タスクの初期選択範囲になる） */}
              <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>演習教材の範囲指定（生徒がタスク化する際の初期選択範囲）</span>
                  </div>
                  <span className="text-[10px] text-zinc-500">
                    参考書・問題集のみ対象
                  </span>
                </div>

                {subjectPracticeMaterials.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      この教科に登録された演習教材はありません。教材構造・種別マスター管理から登録できます。
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMaterialEditorIntent({ returnToTab: 'teacher_tasks' });
                        setActiveSubTab('materials');
                      }}
                      className="px-3 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      教材を登録する
                    </button>
                  </div>
                ) : (
                  <>
                    {/* 番号・ページ範囲指定 */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={rangeMaterialId || subjectPracticeMaterials[0]?.id || ''}
                        onChange={(e) => setRangeMaterialId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-medium text-xs max-w-xs"
                      >
                        {subjectPracticeMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center space-x-1">
                        <span className="text-zinc-500 text-[11px]">開始:</span>
                        <input
                          type="number"
                          placeholder="例: 21"
                          value={rangeStartNum}
                          onChange={(e) => setRangeStartNum(e.target.value)}
                          className="w-16 px-2 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold font-mono text-center tabular-nums"
                        />
                        <span className="text-zinc-400">〜</span>
                        <span className="text-zinc-500 text-[11px]">終了:</span>
                        <input
                          type="number"
                          placeholder="例: 35"
                          value={rangeEndNum}
                          onChange={(e) => setRangeEndNum(e.target.value)}
                          className="w-16 px-2 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold font-mono text-center tabular-nums"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAppendPracticeRange}
                        className="px-3 py-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-bold text-xs cursor-pointer"
                      >
                        ＋ 演習範囲を追加
                      </button>
                    </div>

                    {/* 章クリックで追加（未構造化教材には構造登録ショートカットを表示） */}
                    <div className="space-y-2 pt-1">
                      {subjectPracticeMaterials.map((sm) => {
                        const structStats = getMaterialStructureStats(sm);
                        const chapters = Array.isArray(sm.structure?.chapters)
                          ? sm.structure!.chapters
                          : [];

                        if (!structStats.isStructured || chapters.length === 0) {
                          return (
                            <div
                              key={sm.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px] p-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                            >
                              <div className="flex items-center space-x-1.5 text-zinc-600 dark:text-zinc-300">
                                <BookOpen className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                <span className="font-semibold">{sm.name}</span>
                                <span className="text-amber-700 dark:text-amber-400">
                                  · 章構造が未登録です
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaterialEditorIntent({
                                    materialId: sm.id,
                                    returnToTab: 'teacher_tasks',
                                  });
                                  setActiveSubTab('materials');
                                }}
                                className="px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-[11px] font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                              >
                                この教材の構造を登録する
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div key={sm.id} className="text-[11px] space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center space-x-1">
                                <BookOpen className="w-3 h-3 text-zinc-500" />
                                <span>{sm.name}（章から追加）</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setMaterialEditorIntent({
                                    materialId: sm.id,
                                    returnToTab: 'teacher_tasks',
                                  });
                                  setActiveSubTab('materials');
                                }}
                                className="text-[10px] font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                              >
                                構造を編集
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5 pl-4">
                              {chapters.map((ch) => {
                                const secs = ch.sections || [];
                                const firstItem = secs[0]?.items?.[0];
                                const lastSec = secs[secs.length - 1];
                                const lastItem = lastSec?.items?.[lastSec.items.length - 1];
                                const rangeLabel =
                                  firstItem && lastItem
                                    ? `${ch.title}（${firstItem.label}〜${lastItem.label}）`
                                    : ch.pageStart && ch.pageEnd
                                    ? `${ch.title}（p.${ch.pageStart}〜p.${ch.pageEnd}）`
                                    : ch.title;

                                return (
                                  <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() => handleAppendPracticeChapter(sm, ch, rangeLabel)}
                                    className="px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-[10px] font-medium cursor-pointer"
                                  >
                                    + {rangeLabel}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* 設定済み構造化スコープ表示 */}
                {targetScopes.length > 0 && (
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700/70 space-y-1">
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      生徒タスクへ初期連携される演習範囲:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {targetScopes.map((ts) => (
                        <span
                          key={ts.materialId}
                          className="inline-flex items-center space-x-1.5 px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px]"
                        >
                          <span className="font-semibold">
                            {ts.materialName ||
                              materials.find((m) => m.id === ts.materialId)?.name ||
                              ts.materialId}
                          </span>
                          <span className="text-zinc-500">
                            {ts.label ||
                              (ts.rangeStart !== undefined && ts.rangeEnd !== undefined
                                ? `${ts.rangeStart}〜${ts.rangeEnd}`
                                : '範囲指定')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setTargetScopes((prev) =>
                                prev.filter((item) => item.materialId !== ts.materialId)
                              );
                              setSelectedMaterialIds((prev) =>
                                prev.filter((id) => id !== ts.materialId)
                              );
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
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                  生徒へ表示するテスト範囲テキスト
                </label>
                <textarea
                  rows={3}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  placeholder="例: 教科書 p.48〜p.85、チャート式 例題21〜35"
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
                            const pace = calculateTaskPace(st);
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
                                const pace = firstTask ? calculateTaskPace(firstTask) : null;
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
