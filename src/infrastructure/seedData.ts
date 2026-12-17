/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Material, RegularTestTask, StudentTask, Subject, User } from '../domain/models/index.ts';
import { getJstDateOffsetIso } from '../utils/jstDate.ts';

export const INITIAL_SUBJECTS: Subject[] = [
  { id: 'japanese', name: '国語', category: 'japanese', color: '#ef4444' },
  { id: 'math', name: '数学', category: 'math', color: '#3b82f6' },
  { id: 'science', name: '理科', category: 'science', color: '#10b981' },
  { id: 'social', name: '社会', category: 'social', color: '#eab308' },
  { id: 'english', name: '英語', category: 'english', color: '#8b5cf6' },
  { id: 'info', name: '情報', category: 'info', color: '#06b6d4' },
  { id: 'other', name: 'その他', category: 'other', color: '#64748b' },
];

export const INITIAL_MATERIALS: Material[] = [
  // 数学
  { id: 'm-math-1', subjectId: 'math', name: '数学I・A 教科書', isDefault: true, materialCategory: 'textbook', targetGrades: [1] },
  { id: 'm-math-2', subjectId: 'math', name: 'チャート式 基礎からの数学I+A（青チャート）', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2] },
  { id: 'm-math-3', subjectId: 'math', name: 'Focus Gold 数学I+A', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2] },
  { id: 'm-math-4', subjectId: 'math', name: '4STEP 数学I+A 問題集', isDefault: true, materialCategory: 'workbook', targetGrades: [1] },

  // 英語
  { id: 'm-eng-1', subjectId: 'english', name: '英語コミュニケーションI 教科書', isDefault: true, materialCategory: 'textbook', targetGrades: [1] },
  { id: 'm-eng-2', subjectId: 'english', name: 'ターゲット1900（英単語）', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2, 3] },
  { id: 'm-eng-3', subjectId: 'english', name: 'Next Stage 英文法・語法問題', isDefault: true, materialCategory: 'workbook', targetGrades: [2, 3] },
  { id: 'm-eng-4', subjectId: 'english', name: '論理・表現I ワークノート', isDefault: true, materialCategory: 'workbook', targetGrades: [1] },

  // 国語
  { id: 'm-jp-1', subjectId: 'japanese', name: '現代の国語 教科書', isDefault: true, materialCategory: 'textbook', targetGrades: [1] },
  { id: 'm-jp-2', subjectId: 'japanese', name: '新編 言語文化 教科書', isDefault: true, materialCategory: 'textbook', targetGrades: [1] },
  { id: 'm-jp-3', subjectId: 'japanese', name: '古文単語315', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2, 3] },
  { id: 'm-jp-4', subjectId: 'japanese', name: '漢文必携', isDefault: true, materialCategory: 'workbook', targetGrades: [2, 3] },

  // 理科
  { id: 'm-sci-1', subjectId: 'science', name: '物理基礎 教科書', isDefault: true, materialCategory: 'textbook', targetGrades: [1, 2] },
  { id: 'm-sci-2', subjectId: 'science', name: '化学基礎 教科書', isDefault: true, materialCategory: 'textbook', targetGrades: [1, 2] },
  { id: 'm-sci-3', subjectId: 'science', name: 'セミナー化学基礎＋化学', isDefault: true, materialCategory: 'workbook', targetGrades: [2, 3] },
  { id: 'm-sci-4', subjectId: 'science', name: 'リードα 物理基礎', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2] },

  // 地歴公民
  { id: 'm-soc-1', subjectId: 'social', name: '歴史総合 教科書＆用語集', isDefault: true, materialCategory: 'textbook', targetGrades: [1, 2] },
  { id: 'm-soc-2', subjectId: 'social', name: '公共 ワークブック', isDefault: true, materialCategory: 'workbook', targetGrades: [2, 3] },

  // 情報
  { id: 'm-inf-1', subjectId: 'info', name: '情報I 教科書＆実習プリント', isDefault: true, materialCategory: 'workbook', targetGrades: [1] },

  // その他
  { id: 'm-oth-1', subjectId: 'other', name: '模試の解き直し・復習ノート', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2, 3] },
  { id: 'm-oth-2', subjectId: 'other', name: '小テスト対策プリント', isDefault: true, materialCategory: 'workbook', targetGrades: [1, 2, 3] },
];

export const INITIAL_USER: User = {
  id: 'student-001',
  name: '生徒',
  email: '',
  role: 'student',
  grade: 2,
  classRoom: '1組',
  studentNumber: 1,
  isGoogleAccount: false,
  weeklyGoalMinutes: 900,
  focusSubjectId: 'math',
};

// サンプル生徒（例として入っていた生徒アカウント）は完全に削除し、実在生徒のみ表示
export const INITIAL_STUDENTS: User[] = [];

export const INITIAL_TEACHER: User = {
  id: 'teacher-001',
  name: '担当教諭',
  email: '',
  role: 'teacher',
  classRoom: '数学科・学年主任',
  isGoogleAccount: false,
};

export const INITIAL_SYSTEM: User = {
  id: 'system-001',
  name: 'システム管理者',
  email: 'system@tulips-high.ed.jp',
  role: 'system',
  classRoom: 'システム保守・Supabase同期管理',
  isGoogleAccount: false,
};

export const INITIAL_TASKS: RegularTestTask[] = [
  {
    id: 'rtt-sample-1',
    teacherId: 'teacher-001',
    teacherName: '山田 健一 教諭',
    title: '2学期期末考査',
    subjectId: 'math',
    targetGrade: 2,
    targetClass: '全クラス',
    scope: '教科書 p.44〜p.88、青チャート 例題21〜35',
    deadline: getJstDateOffsetIso(10),
    notes: 'ワークノートに途中式を必ず残すこと。テスト直前の授業で提出。',
    createdAt: new Date().toISOString(),
    materialIds: ['m-math-2'],
    targetScopes: [
      {
        materialId: 'm-math-2',
        materialName: 'チャート式 基礎からの数学I+A（青チャート）',
        rangeStart: 21,
        rangeEnd: 35,
        label: '例題 21〜35',
      },
    ],
  },
];

export const INITIAL_STUDENT_TASKS: StudentTask[] = [
  {
    id: 'stask-sample-1',
    userId: 'student-001',
    title: '2学期期末考査 青チャート 例題21〜35対策',
    subjectId: 'math',
    materialId: 'm-math-2',
    materialName: 'チャート式 基礎からの数学I+A（青チャート）',
    regularTestTaskId: 'rtt-sample-1',
    deadline: getJstDateOffsetIso(10),
    bufferDays: 2, // 2日間の予備日
    items: [
      { id: 'item-21', label: '例題 21', isCompleted: true, completedAt: '2026-10-18T10:00:00.000Z' },
      { id: 'item-22', label: '例題 22', isCompleted: true, completedAt: '2026-10-18T11:00:00.000Z' },
      { id: 'item-23', label: '例題 23', isCompleted: true, completedAt: '2026-10-19T09:30:00.000Z' },
      { id: 'item-24', label: '例題 24', isCompleted: false },
      { id: 'item-25', label: '例題 25', isCompleted: false },
      { id: 'item-26', label: '例題 26', isCompleted: false },
      { id: 'item-27', label: '例題 27', isCompleted: false },
      { id: 'item-28', label: '例題 28', isCompleted: false },
      { id: 'item-29', label: '例題 29', isCompleted: false },
      { id: 'item-30', label: '例題 30', isCompleted: false },
      { id: 'item-31', label: '例題 31', isCompleted: false },
      { id: 'item-32', label: '例題 32', isCompleted: false },
      { id: 'item-33', label: '例題 33', isCompleted: false },
      { id: 'item-34', label: '例題 34', isCompleted: false },
      { id: 'item-35', label: '例題 35', isCompleted: false },
    ],
    createdAt: '2026-10-18T08:00:00.000Z',
    updatedAt: '2026-10-19T09:30:00.000Z',
  },
];
