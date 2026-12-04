/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  FileSpreadsheet,
  Layers,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export type UxPreviewTarget = 'teacher_materials' | 'student_scope' | 'comparison';

interface UxImprovementPreviewModalProps {
  isOpen: boolean;
  initialTarget?: UxPreviewTarget;
  onClose: () => void;
}

interface PreviewSection {
  id: string;
  title: string;
  start: number;
  end: number;
}

interface PreviewChapter {
  id: string;
  title: string;
  sections: PreviewSection[];
}

interface PreviewBook {
  id: string;
  name: string;
  subject: string;
  category: 'workbook' | 'textbook';
  itemType: 'page' | 'numbered';
  prefix: string;
  chapters: PreviewChapter[];
}

const INITIAL_PREVIEW_BOOKS: PreviewBook[] = [
  {
    id: 'book-chart',
    name: 'チャート式 基礎からの数学II+B',
    subject: '数学',
    category: 'workbook',
    itemType: 'numbered',
    prefix: '例題 ',
    chapters: [
      {
        id: 'ch-1',
        title: '第1章 式と証明',
        sections: [
          { id: 'sec-1-1', title: '式の計算・二項定理', start: 1, end: 10 },
          { id: 'sec-1-2', title: '等式・不等式の証明', start: 11, end: 20 },
        ],
      },
      {
        id: 'ch-2',
        title: '第2章 複素数と方程式',
        sections: [
          { id: 'sec-2-1', title: '複素数と2次方程式', start: 21, end: 30 },
          { id: 'sec-2-2', title: '剰余の定理・高次方程式', start: 33, end: 42 },
        ],
      },
    ],
  },
  {
    id: 'book-4step',
    name: '4STEP 数学II',
    subject: '数学',
    category: 'workbook',
    itemType: 'numbered',
    prefix: 'No.',
    chapters: [
      {
        id: 'ch-4s-1',
        title: '第3章 図形と方程式',
        sections: [
          { id: 'sec-4s-1', title: '点と直線', start: 1, end: 18 },
          { id: 'sec-4s-2', title: '円の方程式', start: 19, end: 34 },
        ],
      },
    ],
  },
  {
    id: 'book-textbook',
    name: '高等学校 数学II（教科書）',
    subject: '数学',
    category: 'textbook',
    itemType: 'page',
    prefix: 'p.',
    chapters: [
      {
        id: 'ch-tb-1',
        title: '第1章 式と証明',
        sections: [{ id: 'sec-tb-1', title: '教科書本文', start: 6, end: 42 }],
      },
    ],
  },
];

const SAMPLE_BULK_TEXT = `第1章 式と証明
  式の計算・二項定理 1-10
  等式・不等式の証明 11-20
第2章 複素数と方程式
  複素数と2次方程式 21-32
  高次方程式 33-44
第3章 図形と方程式
  点と直線 45-60`;

function parseBulkOutlineText(raw: string): PreviewChapter[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const chapters: PreviewChapter[] = [];
  let currentChapter: PreviewChapter | null = null;
  let autoCursor = 1;

  const rangePattern = /^(.+?)\s+(\d+)\s*[-〜~～]\s*(\d+)\s*$/;

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const isIndented = /^\s+/.test(line);
    const match = trimmed.match(rangePattern);

    if (match && (currentChapter || isIndented)) {
      if (!currentChapter) {
        currentChapter = {
          id: `imp-ch-${idx}`,
          title: '第1章',
          sections: [],
        };
        chapters.push(currentChapter);
      }
      const start = Math.max(1, Number(match[2]));
      const end = Math.max(start, Number(match[3]));
      currentChapter.sections.push({
        id: `imp-sec-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        title: match[1].trim(),
        start,
        end,
      });
      autoCursor = end + 1;
      return;
    }

    if (match && !isIndented && !/^第?\d+章/.test(trimmed)) {
      if (!currentChapter) {
        currentChapter = {
          id: `imp-ch-${idx}`,
          title: '第1章',
          sections: [],
        };
        chapters.push(currentChapter);
      }
      const start = Math.max(1, Number(match[2]));
      const end = Math.max(start, Number(match[3]));
      currentChapter.sections.push({
        id: `imp-sec-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        title: match[1].trim(),
        start,
        end,
      });
      autoCursor = end + 1;
      return;
    }

    // 章見出し行
    currentChapter = {
      id: `imp-ch-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      sections: [],
    };
    chapters.push(currentChapter);
  });

  // 節が空の章があればデフォルト節を補う
  return chapters.map((ch, cIdx) => {
    if (ch.sections.length > 0) return ch;
    const start = autoCursor;
    const end = start + 14;
    autoCursor = end + 1;
    return {
      ...ch,
      sections: [
        {
          id: `imp-sec-def-${cIdx}`,
          title: '基本範囲',
          start,
          end,
        },
      ],
    };
  });
}

// --- 生徒側プレビュー用データ ---
interface StudentPreviewItem {
  id: string;
  num: number;
  label: string;
  chapterId: string;
  chapterTitle: string;
  sectionTitle: string;
  isCompleted?: boolean;
}

function buildStudentPreviewItems(
  prefix: string,
  chapterDefs: { id: string; title: string; sections: { title: string; start: number; end: number }[] }[],
  completedNums: number[] = []
): StudentPreviewItem[] {
  const completedSet = new Set(completedNums);
  const items: StudentPreviewItem[] = [];
  for (const ch of chapterDefs) {
    for (const sec of ch.sections) {
      for (let n = sec.start; n <= sec.end; n++) {
        items.push({
          id: `${ch.id}-${n}`,
          num: n,
          label: `${prefix}${n}`,
          chapterId: ch.id,
          chapterTitle: ch.title,
          sectionTitle: sec.title,
          isCompleted: completedSet.has(n),
        });
      }
    }
  }
  return items;
}

const STUDENT_PREVIEW_MATERIALS = [
  {
    id: 'mat-chart',
    name: 'チャート式 基礎からの数学II+B',
    statusLabel: '未作成',
    prefix: '例題 ',
    items: buildStudentPreviewItems('例題 ', [
      {
        id: 's-ch1',
        title: '第1章 式と証明',
        sections: [
          { title: '式の計算・二項定理', start: 1, end: 10 },
          { title: '等式・不等式の証明', start: 11, end: 18 },
        ],
      },
      {
        id: 's-ch2',
        title: '第2章 複素数と方程式',
        sections: [
          { title: '複素数と2次方程式', start: 19, end: 28 },
          { title: '高次方程式', start: 29, end: 36 },
        ],
      },
    ]),
  },
  {
    id: 'mat-4step',
    name: '4STEP 数学II',
    statusLabel: '登録済 · 64%',
    prefix: 'No.',
    items: buildStudentPreviewItems(
      'No.',
      [
        {
          id: 's-4s-1',
          title: '第2章 複素数と方程式',
          sections: [
            { title: 'A問題（基本）', start: 41, end: 56 },
            { title: 'B問題（標準）', start: 57, end: 68 },
          ],
        },
      ],
      [41, 42, 43, 44, 45, 46, 47, 48, 49, 50]
    ),
  },
];

export const UxImprovementPreviewModal: React.FC<UxImprovementPreviewModalProps> = ({
  isOpen,
  initialTarget = 'teacher_materials',
  onClose,
}) => {
  const { accentColor, accentForeground, theme, setTheme } = useApp();

  const [activeScreen, setActiveScreen] = useState<UxPreviewTarget>(initialTarget);
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');

  React.useEffect(() => {
    if (isOpen) {
      setActiveScreen(initialTarget);
    }
  }, [isOpen, initialTarget]);

  // ========== 案1: 先生側 教材構造エディタ State ==========
  const [books, setBooks] = useState<PreviewBook[]>(INITIAL_PREVIEW_BOOKS);
  const [selectedBookId, setSelectedBookId] = useState<string>(INITIAL_PREVIEW_BOOKS[0].id);
  const [teacherInputMode, setTeacherInputMode] = useState<'table' | 'bulk'>('table');
  const [bulkText, setBulkText] = useState<string>(SAMPLE_BULK_TEXT);
  const [showLiveStudentDrawer, setShowLiveStudentDrawer] = useState<boolean>(true);
  const [teacherNotice, setTeacherNotice] = useState<string>('');

  const activeBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) || books[0],
    [books, selectedBookId]
  );

  // 連続範囲チェック（隙間・重複のリアルタイム検出）
  const continuityIssues = useMemo(() => {
    const flat: { secTitle: string; start: number; end: number }[] = [];
    activeBook.chapters.forEach((ch) =>
      ch.sections.forEach((sec) => flat.push({ secTitle: sec.title, start: sec.start, end: sec.end }))
    );
    const issues: string[] = [];
    for (let i = 1; i < flat.length; i++) {
      const prev = flat[i - 1];
      const curr = flat[i];
      if (curr.start > prev.end + 1) {
        issues.push(`「${prev.secTitle}」〜「${curr.secTitle}」の間に欠番 (${prev.end + 1}〜${curr.start - 1})`);
      } else if (curr.start <= prev.end) {
        issues.push(`「${prev.secTitle}」と「${curr.secTitle}」で番号重複 (${curr.start}〜${prev.end})`);
      }
    }
    const totalCount = flat.reduce((sum, s) => sum + Math.max(0, s.end - s.start + 1), 0);
    return { issues, totalCount };
  }, [activeBook]);

  const updateActiveBook = (updater: (book: PreviewBook) => PreviewBook) => {
    setBooks((prev) => prev.map((b) => (b.id === activeBook.id ? updater(b) : b)));
  };

  const handleAutoNormalizeContinuity = () => {
    let cursor = 1;
    updateActiveBook((book) => ({
      ...book,
      chapters: book.chapters.map((ch) => ({
        ...ch,
        sections: ch.sections.map((sec) => {
          const span = Math.max(1, sec.end - sec.start + 1);
          const nextStart = cursor;
          const nextEnd = cursor + span - 1;
          cursor = nextEnd + 1;
          return { ...sec, start: nextStart, end: nextEnd };
        }),
      })),
    }));
    setTeacherNotice('すべての節の開始〜終了番号を隙間なく連番補正しました。');
    setTimeout(() => setTeacherNotice(''), 3500);
  };

  const handleAddNextSection = (chapterId: string, baseStart?: number) => {
    let lastEnd = 0;
    activeBook.chapters.forEach((ch) =>
      ch.sections.forEach((s) => {
        if (s.end > lastEnd) lastEnd = s.end;
      })
    );
    const start = baseStart ?? lastEnd + 1;
    updateActiveBook((book) => ({
      ...book,
      chapters: book.chapters.map((ch) =>
        ch.id === chapterId
          ? {
              ...ch,
              sections: [
                ...ch.sections,
                {
                  id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  title: `新規節 ${ch.sections.length + 1}`,
                  start,
                  end: start + 9,
                },
              ],
            }
          : ch
      ),
    }));
  };

  const handleExtendSection = (chapterId: string, secId: string, delta: number) => {
    updateActiveBook((book) => ({
      ...book,
      chapters: book.chapters.map((ch) =>
        ch.id === chapterId
          ? {
              ...ch,
              sections: ch.sections.map((s) =>
                s.id === secId ? { ...s, end: Math.max(s.start, s.end + delta) } : s
              ),
            }
          : ch
      ),
    }));
  };

  const parsedBulkPreview = useMemo(() => parseBulkOutlineText(bulkText), [bulkText]);

  const handleApplyBulkImport = () => {
    if (parsedBulkPreview.length === 0) return;
    updateActiveBook((book) => ({
      ...book,
      chapters: parsedBulkPreview,
    }));
    setTeacherInputMode('table');
    setTeacherNotice(`${parsedBulkPreview.length}章の構成をテキストから一括生成しました。`);
    setTimeout(() => setTeacherNotice(''), 3500);
  };

  // ========== 案2: 生徒側 タスク範囲指定エディタ State ==========
  const [studentMatId, setStudentMatId] = useState<string>(STUDENT_PREVIEW_MATERIALS[0].id);
  const activeStudentMat = useMemo(
    () =>
      STUDENT_PREVIEW_MATERIALS.find((m) => m.id === studentMatId) ||
      STUDENT_PREVIEW_MATERIALS[0],
    [studentMatId]
  );

  const [selectedIdsByMat, setSelectedIdsByMat] = useState<Record<string, Set<string>>>(() => {
    const init: Record<string, Set<string>> = {};
    STUDENT_PREVIEW_MATERIALS.forEach((m) => {
      init[m.id] = new Set(m.items.map((it) => it.id));
    });
    return init;
  });

  const activeSelectedSet = selectedIdsByMat[activeStudentMat.id] || new Set<string>();
  const [selectionMode, setSelectionMode] = useState<'single' | 'range'>('range');
  const [rangeAnchorNum, setRangeAnchorNum] = useState<number | null>(null);
  const [hideExcluded, setHideExcluded] = useState<boolean>(false);
  const [quickStartNum, setQuickStartNum] = useState<number>(1);
  const [quickEndNum, setQuickEndNum] = useState<number>(10);
  const [studentBufferDays, setStudentBufferDays] = useState<number>(2);
  const [studentDaysLeft, setStudentDaysLeft] = useState<number>(9);
  const [expandedStudentChapters, setExpandedStudentChapters] = useState<Record<string, boolean>>({});
  const [showMetaEdit, setShowMetaEdit] = useState<boolean>(false);
  const [previewTaskTitle, setPreviewTaskTitle] = useState<string>('2学期期末考査（数学II）');

  // 教材切替時にクイック入力の範囲をその教材の先頭〜前半に合わせる
  React.useEffect(() => {
    const nums = activeStudentMat.items.map((i) => i.num);
    if (nums.length > 0) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      setQuickStartNum(min);
      setQuickEndNum(Math.min(max, min + 9));
    }
    setRangeAnchorNum(null);
  }, [activeStudentMat.id]);

  const setActiveSelection = (updater: (prev: Set<string>) => Set<string>) => {
    setSelectedIdsByMat((prev) => ({
      ...prev,
      [activeStudentMat.id]: updater(new Set(prev[activeStudentMat.id] || [])),
    }));
  };

  const handleClickStudentItem = (item: StudentPreviewItem) => {
    if (selectionMode === 'single') {
      setActiveSelection((next) => {
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      return;
    }

    // 2タップ連続範囲選択/除外モード
    if (rangeAnchorNum === null) {
      setRangeAnchorNum(item.num);
      return;
    }

    const min = Math.min(rangeAnchorNum, item.num);
    const max = Math.max(rangeAnchorNum, item.num);
    const targets = activeStudentMat.items.filter((it) => it.num >= min && it.num <= max);
    const allSelectedInRange = targets.every((it) => activeSelectedSet.has(it.id));

    setActiveSelection((next) => {
      targets.forEach((it) => {
        if (allSelectedInRange) next.delete(it.id);
        else next.add(it.id);
      });
      return next;
    });
    setRangeAnchorNum(null);
  };

  const handleQuickRangeAction = (action: 'exclude' | 'include') => {
    const min = Math.min(quickStartNum, quickEndNum);
    const max = Math.max(quickStartNum, quickEndNum);
    setActiveSelection((next) => {
      activeStudentMat.items.forEach((it) => {
        if (it.num >= min && it.num <= max) {
          if (action === 'exclude') next.delete(it.id);
          else next.add(it.id);
        }
      });
      return next;
    });
  };

  const quickRangeMatchCount = useMemo(() => {
    const min = Math.min(quickStartNum, quickEndNum);
    const max = Math.max(quickStartNum, quickEndNum);
    return activeStudentMat.items.filter((it) => it.num >= min && it.num <= max).length;
  }, [activeStudentMat.items, quickStartNum, quickEndNum]);

  const studentSelectedItems = useMemo(
    () => activeStudentMat.items.filter((it) => activeSelectedSet.has(it.id)),
    [activeStudentMat.items, activeSelectedSet]
  );

  const studentRemainingItems = useMemo(
    () => studentSelectedItems.filter((it) => !it.isCompleted),
    [studentSelectedItems]
  );

  const effectiveDays = Math.max(1, studentDaysLeft - studentBufferDays);
  const dailyQuota =
    studentRemainingItems.length === 0
      ? 0
      : Math.ceil(studentRemainingItems.length / effectiveDays);

  const groupedStudentChapters = useMemo(() => {
    const map = new Map<string, { id: string; title: string; items: StudentPreviewItem[] }>();
    for (const it of activeStudentMat.items) {
      if (!map.has(it.chapterId)) {
        map.set(it.chapterId, { id: it.chapterId, title: it.chapterTitle, items: [] });
      }
      map.get(it.chapterId)!.items.push(it);
    }
    return Array.from(map.values());
  }, [activeStudentMat.items]);

  const paceLabel =
    dailyQuota === 0
      ? '対象なし'
      : dailyQuota <= 4
      ? '余裕のあるペース'
      : dailyQuota <= 8
      ? '標準的なペース'
      : '負荷高め（予備日や除外を調整推奨）';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9998] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col overflow-hidden">
      {/* プレビュースタジオ 上部ヘッダー */}
      <header className="shrink-0 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3.5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${accentColor}1a`, color: accentColor }}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
              UX改善案・インタラクティブ UI プレビュー
            </h1>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              本番データには反映されない試行環境 · 実際にクリックして操作感を検証できます
            </div>
          </div>
        </div>

        {/* 画面切替セグメント */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveScreen('teacher_materials')}
            className={`px-3 py-1.5 rounded-md font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeScreen === 'teacher_materials'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            1. 教材構造の編集（先生側）
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('student_scope')}
            className={`px-3 py-1.5 rounded-md font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeScreen === 'student_scope'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            2. タスク範囲指定（生徒側）
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('comparison')}
            className={`px-3 py-1.5 rounded-md font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeScreen === 'comparison'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            課題と改善ポイント整理
          </button>
        </div>

        {/* 表示モード & 閉じる */}
        <div className="flex items-center gap-2 shrink-0">
          {activeScreen !== 'comparison' && (
            <div className="hidden sm:flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px]">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold cursor-pointer ${
                  viewportMode === 'desktop'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>PC幅</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold cursor-pointer ${
                  viewportMode === 'mobile'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>スマホ幅</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label="テーマ切替"
            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>プレビューを閉じる</span>
          </button>
        </div>
      </header>

      {/* メイン領域 */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-6">
        <div
          className={`mx-auto transition-all ${
            viewportMode === 'mobile' && activeScreen !== 'comparison'
              ? 'max-w-[390px] border-x border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 rounded-2xl p-2 shadow-xl'
              : 'max-w-7xl'
          }`}
        >
          {/* ============================================================== */}
          {/* 1. 先生側：教材構造の編集 改善プレビュー                      */}
          {/* ============================================================== */}
          {activeScreen === 'teacher_materials' && (
            <div className="space-y-3 text-xs">
              {/* 改善サマリーバー */}
              <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-zinc-700 dark:text-zinc-300">
                  <span className="font-bold text-zinc-900 dark:text-zinc-100">
                    改善ポイント：
                  </span>
                  タブ往復を廃止し、1行インライン採番設定＋シラバス等のテキスト一括取込＋欠番/重複チェック＋Enter連続入力を実現
                </div>
                {teacherNotice && (
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    {teacherNotice}
                  </span>
                )}
              </div>

              {/* 統合ワークベンチ */}
              <div
                className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex ${
                  viewportMode === 'mobile' ? 'flex-col' : 'flex-col lg:flex-row'
                }`}
              >
                {/* 左：教材インデックス */}
                <aside
                  className={`${
                    viewportMode === 'mobile'
                      ? 'w-full border-b'
                      : 'w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r'
                  } border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900`}
                >
                  <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                      登録教材 ({books.length}冊)
                    </span>
                    <span className="text-[11px] text-zinc-400">クリックで切替</span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {books.map((book) => {
                      const isSel = book.id === activeBook.id;
                      const count = book.chapters.reduce(
                        (s, ch) =>
                          s + ch.sections.reduce((ss, sec) => ss + (sec.end - sec.start + 1), 0),
                        0
                      );
                      return (
                        <button
                          key={book.id}
                          type="button"
                          onClick={() => setSelectedBookId(book.id)}
                          className="w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer flex flex-col gap-0.5"
                          style={isSel ? { backgroundColor: `${accentColor}14` } : undefined}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                isSel
                                  ? 'font-bold text-zinc-900 dark:text-zinc-100'
                                  : 'font-semibold text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {book.name}
                            </span>
                            <span className="text-[11px] text-zinc-500 tabular-nums shrink-0">
                              {count}項目
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {book.subject} · {book.category === 'workbook' ? '演習' : '教科書'} ·{' '}
                            {book.prefix}表記
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </aside>

                {/* 右：1画面完結の高速構造エディタ */}
                <div className="flex-1 min-w-0 flex flex-col">
                  {/* 上段：教材名＋1行インライン種別・採番ルールバー（タブ切替不要！） */}
                  <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {activeBook.subject} · {activeBook.chapters.length}章 · 合計{' '}
                          {continuityIssues.totalCount}項目
                        </div>
                        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {activeBook.name}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowLiveStudentDrawer((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {showLiveStudentDrawer ? '生徒プレビューを隠す' : '生徒プレビューを表示'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTeacherNotice('（プレビュー用）変更を確定イメージとして確認しました。');
                            setTimeout(() => setTeacherNotice(''), 3000);
                          }}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: accentColor, color: accentForeground }}
                        >
                          保存する
                        </button>
                      </div>
                    </div>

                    {/* インライン採番・種別バー */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveBook((b) => ({ ...b, category: 'workbook' }))
                          }
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                            activeBook.category === 'workbook'
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                              : 'text-zinc-500'
                          }`}
                        >
                          演習教材
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveBook((b) => ({ ...b, category: 'textbook' }))
                          }
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                            activeBook.category === 'textbook'
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                              : 'text-zinc-500'
                          }`}
                        >
                          教科書
                        </button>
                      </div>

                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px]">
                        {[
                          { label: 'p.○', type: 'page' as const, prefix: 'p.' },
                          { label: '例題 ○', type: 'numbered' as const, prefix: '例題 ' },
                          { label: 'No.○', type: 'numbered' as const, prefix: 'No.' },
                          { label: '問 ○', type: 'numbered' as const, prefix: '問 ' },
                        ].map((preset) => {
                          const isActive =
                            activeBook.itemType === preset.type &&
                            activeBook.prefix === preset.prefix;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                updateActiveBook((b) => ({
                                  ...b,
                                  itemType: preset.type,
                                  prefix: preset.prefix,
                                }))
                              }
                              className={`px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                                  : 'text-zinc-500'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] ml-auto">
                        <button
                          type="button"
                          onClick={() => setTeacherInputMode('table')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                            teacherInputMode === 'table'
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                              : 'text-zinc-500'
                          }`}
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>表で高速編集</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeacherInputMode('bulk')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                            teacherInputMode === 'bulk'
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                              : 'text-zinc-500'
                          }`}
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>テキスト一括取込</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* リアルタイム連続性アラートバー */}
                  {continuityIssues.issues.length > 0 && teacherInputMode === 'table' && (
                    <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-200 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>{continuityIssues.issues[0]}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAutoNormalizeContinuity}
                        className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-bold hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                      >
                        隙間・重複を自動連番補正
                      </button>
                    </div>
                  )}

                  {/* メイン編集エリア + ライブ生徒プレビュー並列 */}
                  <div
                    className={`flex-1 grid ${
                      showLiveStudentDrawer && viewportMode === 'desktop'
                        ? 'lg:grid-cols-12'
                        : 'grid-cols-1'
                    }`}
                  >
                    {/* 編集側 */}
                    <div
                      className={`${
                        showLiveStudentDrawer && viewportMode === 'desktop'
                          ? 'lg:col-span-8 lg:border-r border-zinc-200 dark:border-zinc-800'
                          : ''
                      } p-4 space-y-3`}
                    >
                      {teacherInputMode === 'bulk' ? (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                                シラバス・目次テキストをそのまま貼り付け
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                「節タイトル 開始-終了」の形式で複数章を一気に登録できます
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleApplyBulkImport}
                              className="px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                              style={{ backgroundColor: accentColor, color: accentForeground }}
                            >
                              {parsedBulkPreview.length}章を構造に反映
                            </button>
                          </div>

                          <textarea
                            rows={9}
                            value={bulkText}
                            onChange={(e) => setBulkText(e.target.value)}
                            className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 font-mono text-xs text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-hidden"
                          />
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {activeBook.chapters.map((ch, cIdx) => (
                            <div
                              key={ch.id}
                              className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
                            >
                              <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                  <span className="text-[11px] font-bold text-zinc-400 tabular-nums shrink-0">
                                    章{cIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={ch.title}
                                    onChange={(e) =>
                                      updateActiveBook((b) => ({
                                        ...b,
                                        chapters: b.chapters.map((item) =>
                                          item.id === ch.id
                                            ? { ...item, title: e.target.value }
                                            : item
                                        ),
                                      }))
                                    }
                                    className="flex-1 min-w-0 px-2 py-0.5 rounded bg-transparent text-xs font-bold text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-hidden"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleAddNextSection(ch.id)}
                                  className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                                >
                                  + 連続節を追加
                                </button>
                              </div>

                              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                                {ch.sections.map((sec) => {
                                  const span = Math.max(0, sec.end - sec.start + 1);
                                  return (
                                    <div
                                      key={sec.id}
                                      className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/20"
                                    >
                                      <input
                                        type="text"
                                        value={sec.title}
                                        onChange={(e) =>
                                          updateActiveBook((b) => ({
                                            ...b,
                                            chapters: b.chapters.map((cItem) =>
                                              cItem.id === ch.id
                                                ? {
                                                    ...cItem,
                                                    sections: cItem.sections.map((s) =>
                                                      s.id === sec.id
                                                        ? { ...s, title: e.target.value }
                                                        : s
                                                    ),
                                                  }
                                                : cItem
                                            ),
                                          }))
                                        }
                                        className="flex-1 min-w-[140px] px-2 py-1 rounded text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-transparent focus:bg-white dark:focus:bg-zinc-800 focus:outline-hidden"
                                      />

                                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                                        <input
                                          type="number"
                                          min={1}
                                          value={sec.start}
                                          onChange={(e) => {
                                            const v = Math.max(1, Number(e.target.value) || 1);
                                            updateActiveBook((b) => ({
                                              ...b,
                                              chapters: b.chapters.map((cItem) =>
                                                cItem.id === ch.id
                                                  ? {
                                                      ...cItem,
                                                      sections: cItem.sections.map((s) =>
                                                        s.id === sec.id ? { ...s, start: v } : s
                                                      ),
                                                    }
                                                  : cItem
                                              ),
                                            }));
                                          }}
                                          className="w-14 px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                                        />
                                        <span className="text-zinc-400">〜</span>
                                        <input
                                          type="number"
                                          min={1}
                                          value={sec.end}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleAddNextSection(ch.id, sec.end + 1);
                                            }
                                          }}
                                          onChange={(e) => {
                                            const v = Math.max(1, Number(e.target.value) || 1);
                                            updateActiveBook((b) => ({
                                              ...b,
                                              chapters: b.chapters.map((cItem) =>
                                                cItem.id === ch.id
                                                  ? {
                                                      ...cItem,
                                                      sections: cItem.sections.map((s) =>
                                                        s.id === sec.id ? { ...s, end: v } : s
                                                      ),
                                                    }
                                                  : cItem
                                              ),
                                            }));
                                          }}
                                          className="w-14 px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                                          title="Enterキーで次の節を連続追加"
                                        />
                                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 w-16 text-right">
                                          ({span}項目)
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleExtendSection(ch.id, sec.id, 10)}
                                          className="px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                          title="終了番号を+10"
                                        >
                                          +10
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateActiveBook((b) => ({
                                              ...b,
                                              chapters: b.chapters.map((cItem) =>
                                                cItem.id === ch.id
                                                  ? {
                                                      ...cItem,
                                                      sections: [
                                                        ...cItem.sections,
                                                        {
                                                          id: `sec-copy-${Date.now()}`,
                                                          title: `${sec.title} (複製)`,
                                                          start: sec.end + 1,
                                                          end: sec.end + Math.max(1, span),
                                                        },
                                                      ],
                                                    }
                                                  : cItem
                                              ),
                                            }))
                                          }
                                          className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                                          title="次の範囲として複製"
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateActiveBook((b) => ({
                                              ...b,
                                              chapters: b.chapters.map((cItem) =>
                                                cItem.id === ch.id && cItem.sections.length > 1
                                                  ? {
                                                      ...cItem,
                                                      sections: cItem.sections.filter(
                                                        (s) => s.id !== sec.id
                                                      ),
                                                    }
                                                  : cItem
                                              ),
                                            }))
                                          }
                                          className="p-1 rounded text-zinc-400 hover:text-rose-600 cursor-pointer"
                                          title="節を削除"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}

                          <button
                            type="button"
                            onClick={() =>
                              updateActiveBook((b) => ({
                                ...b,
                                chapters: [
                                  ...b.chapters,
                                  {
                                    id: `ch-${Date.now()}`,
                                    title: `第${b.chapters.length + 1}章 新しい単元`,
                                    sections: [
                                      {
                                        id: `sec-${Date.now()}`,
                                        title: '基本演習',
                                        start: continuityIssues.totalCount + 1,
                                        end: continuityIssues.totalCount + 12,
                                      },
                                    ],
                                  },
                                ],
                              }))
                            }
                            className="w-full py-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>新しい章を追加（終了欄で Enter でも節を連続追加可能）</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* ライブ生徒プレビュー（同一画面に常駐） */}
                    {showLiveStudentDrawer && (
                      <div className="lg:col-span-4 p-4 bg-zinc-50/70 dark:bg-zinc-900/60 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                            ライブ生徒表示イメージ
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {activeBook.category === 'textbook'
                              ? '範囲案内のみ'
                              : `${continuityIssues.totalCount}項目展開`}
                          </span>
                        </div>

                        {activeBook.category === 'textbook' ? (
                          <div className="p-3 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                            教科書区分のため、生徒のタスク作成対象には入らず、定期テスト案内欄に「{activeBook.name} {activeBook.prefix}6〜42」のように表示されます。
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                            {(teacherInputMode === 'bulk'
                              ? parsedBulkPreview
                              : activeBook.chapters
                            ).map((ch) => (
                              <div
                                key={ch.id}
                                className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
                              >
                                <div className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                                  {ch.title}
                                </div>
                                {ch.sections.map((sec) => (
                                  <div key={sec.id} className="space-y-1">
                                    <div className="flex items-center justify-between text-[10px] text-zinc-500 tabular-nums">
                                      <span>{sec.title}</span>
                                      <span>
                                        {activeBook.prefix}
                                        {sec.start}〜{sec.end}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1 tabular-nums">
                                      {Array.from(
                                        { length: Math.min(6, Math.max(0, sec.end - sec.start + 1)) },
                                        (_, i) => sec.start + i
                                      ).map((n) => (
                                        <span
                                          key={n}
                                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                          style={{
                                            backgroundColor: `${accentColor}16`,
                                            color: accentColor,
                                          }}
                                        >
                                          {activeBook.prefix}
                                          {n}
                                        </span>
                                      ))}
                                      {sec.end - sec.start + 1 > 6 && (
                                        <span className="text-[10px] text-zinc-400 self-center">
                                          …ほか {sec.end - sec.start + 1 - 6}件
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 2. 生徒側：タスク範囲指定（引き算エディタ）改善プレビュー       */}
          {/* ============================================================== */}
          {activeScreen === 'student_scope' && (
            <div className="space-y-3 text-xs">
              {/* 改善サマリーバー */}
              <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300">
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  改善ポイント：
                </span>
                入力済み設定を折りたたみ「範囲の引き算」を画面主役へ配置。2タップ連続範囲選択・変更件数プレビュー・除外済み非表示・右側のリアルタイム日割りシミュレーターを統合
              </div>

              {/* コンパクト1行タスクヘッダー（詳細設定は折りたたみ） */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        先生配信の定期テスト課題
                      </span>
                      <span>·</span>
                      <span>数学</span>
                      <span>·</span>
                      <span>提出期限 まで残り {studentDaysLeft}日</span>
                    </div>
                    <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                      {previewTaskTitle}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMetaEdit((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{showMetaEdit ? '基本設定を閉じる' : 'タスク名・期日を変更'}</span>
                  </button>
                </div>

                {showMetaEdit && (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                        タスク名称
                      </label>
                      <input
                        type="text"
                        value={previewTaskTitle}
                        onChange={(e) => setPreviewTaskTitle(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                        残り日数（調整イメージ）
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={studentDaysLeft}
                        onChange={(e) =>
                          setStudentDaysLeft(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {/* 複数教材がある場合の目立つタブ切替 */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    範囲内の演習教材:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {STUDENT_PREVIEW_MATERIALS.map((mat) => {
                      const isSel = mat.id === activeStudentMat.id;
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => setStudentMatId(mat.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                            isSel
                              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                              : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                          }`}
                        >
                          {mat.name}（{mat.statusLabel}）
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2カラムメイン：左＝直感的範囲引き算 / 右＝ライブ日割り負荷 */}
              <div
                className={`grid gap-3 ${
                  viewportMode === 'mobile'
                    ? 'grid-cols-1'
                    : 'grid-cols-1 lg:grid-cols-12 items-start'
                }`}
              >
                {/* 左：問題範囲選択エリア */}
                <div
                  className={`${
                    viewportMode === 'mobile' ? '' : 'lg:col-span-8'
                  } bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3`}
                >
                  {/* 操作モード＆クイック範囲バー */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectionMode('range');
                          setRangeAnchorNum(null);
                        }}
                        className={`px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                          selectionMode === 'range'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-500'
                        }`}
                      >
                        2タップ連続範囲で除外/選択
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectionMode('single');
                          setRangeAnchorNum(null);
                        }}
                        className={`px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                          selectionMode === 'single'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-500'
                        }`}
                      >
                        1問ずつ切替
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setHideExcluded((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          hideExcluded
                            ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {hideExcluded ? '除外済みも表示中→隠す中' : '除外済みを隠す'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveSelection(
                            () => new Set(activeStudentMat.items.map((it) => it.id))
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>全選択に戻す</span>
                      </button>
                    </div>
                  </div>

                  {/* 連続範囲ガイダンス or クイック番号指定 */}
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                      {selectionMode === 'range' ? (
                        rangeAnchorNum !== null ? (
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            開始点「{activeStudentMat.prefix}
                            {rangeAnchorNum}」を選択中 — 次に終了したい問題を押すと一括で切り替わります
                          </span>
                        ) : (
                          <span>
                            「最初の問題」→「最後の問題」の順に2回タップすると間の問題を一括除外/復活できます
                          </span>
                        )
                      ) : (
                        <span>問題タイルをタップするごとに「やる / 外す」が切り替わります</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <input
                        type="number"
                        value={quickStartNum}
                        onChange={(e) => setQuickStartNum(Number(e.target.value) || 1)}
                        className="w-14 px-1.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                      />
                      <span className="text-zinc-400">〜</span>
                      <input
                        type="number"
                        value={quickEndNum}
                        onChange={(e) => setQuickEndNum(Number(e.target.value) || 1)}
                        className="w-14 px-1.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-center"
                      />
                      <button
                        type="button"
                        onClick={() => handleQuickRangeAction('exclude')}
                        className="px-2.5 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                      >
                        除外 ({quickRangeMatchCount}問)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickRangeAction('include')}
                        className="px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
                      >
                        残す ({quickRangeMatchCount}問)
                      </button>
                    </div>
                  </div>

                  {/* 章ごとの問題グリッド */}
                  <div className="space-y-2.5">
                    {groupedStudentChapters.map((ch) => {
                      const isExp = expandedStudentChapters[ch.id] ?? true;
                      const selectedInCh = ch.items.filter((it) =>
                        activeSelectedSet.has(it.id)
                      ).length;
                      const allChSelected = selectedInCh === ch.items.length;
                      const visibleItems = hideExcluded
                        ? ch.items.filter((it) => activeSelectedSet.has(it.id))
                        : ch.items;
                      const chPct = Math.round((selectedInCh / Math.max(1, ch.items.length)) * 100);

                      return (
                        <div
                          key={ch.id}
                          className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
                        >
                          <div className="px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800/40 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentChapters((prev) => ({
                                  ...prev,
                                  [ch.id]: !isExp,
                                }))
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
                                選択 {selectedInCh} / {ch.items.length}問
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
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveSelection((next) => {
                                    ch.items.forEach((it) => {
                                      if (allChSelected) next.delete(it.id);
                                      else next.add(it.id);
                                    });
                                    return next;
                                  })
                                }
                                className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                              >
                                {allChSelected ? 'この章を全部外す' : 'この章を全部残す'}
                              </button>
                            </div>
                          </div>

                          {isExp && (
                            <div className="p-3">
                              {visibleItems.length === 0 ? (
                                <div className="py-3 text-center text-[11px] text-zinc-400">
                                  この章はすべて除外されています（「除外済みを隠す」を解除して戻せます）
                                </div>
                              ) : (
                                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 tabular-nums">
                                  {visibleItems.map((item) => {
                                    const isSel = activeSelectedSet.has(item.id);
                                    const isAnchor = rangeAnchorNum === item.num;

                                    return (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleClickStudentItem(item)}
                                        className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                          isAnchor
                                            ? 'border-amber-500 ring-2 ring-amber-400/50 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                                            : isSel
                                            ? item.isCompleted
                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                              : ''
                                            : 'bg-zinc-50 dark:bg-zinc-800/40 text-zinc-400 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800 line-through'
                                        }`}
                                        style={
                                          !isAnchor && isSel && !item.isCompleted
                                            ? {
                                                backgroundColor: accentColor,
                                                color: accentForeground,
                                                borderColor: accentColor,
                                              }
                                            : undefined
                                        }
                                      >
                                        {isSel && <Check className="w-3 h-3 shrink-0" />}
                                        <span className="truncate">{item.label}</span>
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
                </div>

                {/* 右：リアルタイム日割り負荷シミュレーター */}
                <aside
                  className={`${
                    viewportMode === 'mobile' ? '' : 'lg:col-span-4 lg:sticky lg:top-4'
                  } bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-4`}
                >
                  <div>
                    <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      リアルタイム計画シミュレーション
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                        1日あたりの目標
                      </span>
                      <div className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {dailyQuota}{' '}
                        <span className="text-xs font-medium text-zinc-500">問 / 日</span>
                      </div>
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      やる問題 {studentRemainingItems.length}問（全{activeStudentMat.items.length}問中{' '}
                      {activeStudentMat.items.length - studentSelectedItems.length}問除外）
                    </div>
                  </div>

                  {/* 予備日クイック選択 */}
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        予備日（見直し・調整）
                      </span>
                      <span className="text-zinc-500">
                        実質学習日 {effectiveDays}日 / {studentDaysLeft}日
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] tabular-nums">
                      {[0, 1, 2, 3].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setStudentBufferDays(d)}
                          className={`py-1.5 rounded-md font-bold cursor-pointer ${
                            studentBufferDays === d
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {d}日
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* ペース診断と日割り配分イメージ */}
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                        <span>負荷目安</span>
                      </span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">{paceLabel}</span>
                    </div>

                    {studentRemainingItems.length > 0 && (
                      <div className="space-y-1.5 text-[11px] tabular-nums">
                        <div className="text-zinc-500 dark:text-zinc-400">
                          最初の3日間の割り当てイメージ:
                        </div>
                        {[0, 1, 2].map((dayIdx) => {
                          const startIdx = dayIdx * dailyQuota;
                          const slice = studentRemainingItems.slice(
                            startIdx,
                            startIdx + dailyQuota
                          );
                          if (slice.length === 0) return null;
                          const dayLabel = dayIdx === 0 ? '今日' : dayIdx === 1 ? '明日' : '明後日';
                          return (
                            <div
                              key={dayIdx}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2"
                            >
                              <span className="font-bold text-zinc-700 dark:text-zinc-300">
                                {dayLabel}
                              </span>
                              <span className="text-zinc-600 dark:text-zinc-400 truncate">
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

                  <button
                    type="button"
                    disabled={studentRemainingItems.length === 0}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: accentColor, color: accentForeground }}
                  >
                    <span>この範囲で学習タスクを作成する</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </aside>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 3. 現状の課題と改善案の比較整理                               */}
          {/* ============================================================== */}
          {activeScreen === 'comparison' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <Layers className="w-4 h-4" style={{ color: accentColor }} />
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    1. 教材構造の編集（先生側）の改善ポイント
                  </h2>
                </div>
                <div className="space-y-3">
                  {[
                    {
                      title: 'タブ往復の解消',
                      before: '「章・節」「採番設定」「生徒プレビュー」が3タブに分かれ、確認のたびに往復が必要。',
                      after: '種別・採番ルールを1行インラインバーに統合し、生徒表示イメージも横に常駐表示。',
                    },
                    {
                      title: '大量登録の手間削減',
                      before: '節を1つずつボタンで追加し、小さな数値欄を手入力する必要があり時間がかかる。',
                      after: '目次テキストの貼り付け一括生成、Enterキー連続節追加、+10問・複製ボタンを追加。',
                    },
                    {
                      title: '番号抜け・重複の防止',
                      before: '節ごとの番号が繋がっているか目視確認が必要だった。',
                      after: '欠番や重複を自動検出し、「隙間・重複を自動連番補正」ボタン1回で整形可能。',
                    },
                  ].map((row) => (
                    <div
                      key={row.title}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5"
                    >
                      <div className="font-bold text-zinc-900 dark:text-zinc-100">{row.title}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        現状: {row.before}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        改善: {row.after}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <Calendar className="w-4 h-4" style={{ color: accentColor }} />
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    2. タスク範囲指定（生徒側）の改善ポイント
                  </h2>
                </div>
                <div className="space-y-3">
                  {[
                    {
                      title: 'ファーストビューの改善',
                      before: 'タスク名・教科・教材・期日の入力欄が上に大きく並び、肝心の範囲選択が押し下げられる。',
                      after: '自動入力済みの基本設定は1行ヘッダーに折りたたみ、画面を開いた瞬間から範囲選択を開始。',
                    },
                    {
                      title: '連続範囲の高速引き算',
                      before: '小さい問題チップを1問ずつ押すか、上部の数字欄で個数が見えないまま操作していた。',
                      after: '「開始→終了」2タップ連続範囲切替、事前件数表示付き一括除外、「除外済みを隠す」を導入。',
                    },
                    {
                      title: '日割りペースの即時体感',
                      before: '下部のフッターに1日あたりの問題数だけが表示され、スケジュール感が掴みにくい。',
                      after: '右サイドに「予備日クイック切替・負荷目安・今日/明日/明後日の割当例」をライブ表示。',
                    },
                  ].map((row) => (
                    <div
                      key={row.title}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5"
                    >
                      <div className="font-bold text-zinc-900 dark:text-zinc-100">{row.title}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        現状: {row.before}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        改善: {row.after}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
