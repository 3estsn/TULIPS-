/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Material,
  MaterialCategory,
  MaterialChapter,
  MaterialItemType,
  MaterialSection,
  MaterialStructure,
  MaterialUnitItem,
} from '../domain/models/index.ts';

export interface SectionDraft {
  id: string;
  title: string;
  itemCount: number;
  startNumber: number;
  endNumber: number;
}

export interface ChapterDraft {
  id: string;
  title: string;
  sections: SectionDraft[];
}

export interface MaterialStructureDraft {
  itemType: MaterialItemType;
  prefix: string;
  suffix: string;
  initialStartNumber: number;
  chapters: ChapterDraft[];
}

export interface MaterialStructureTemplate {
  id: string;
  name: string;
  description: string;
  recommendedCategory: MaterialCategory;
  itemType: MaterialItemType;
  prefix: string;
  suffix: string;
  initialStartNumber?: number;
  buildChapters: () => ChapterDraft[];
}

export const MAX_ITEMS_PER_SECTION = 400;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizePrefixForType(itemType: MaterialItemType, prefix?: string): string {
  if (prefix !== undefined) return prefix;
  return itemType === 'page' ? 'p.' : '例題 ';
}

export function buildItemLabel(
  itemType: MaterialItemType,
  prefix: string,
  suffix: string,
  num: number
): string {
  const effectivePrefix =
    prefix !== '' ? prefix : itemType === 'page' ? 'p.' : '';
  return `${effectivePrefix}${num}${suffix}`;
}

/**
 * 問題・ページラベルを「接頭辞」「番号本体」「接尾辞」に分解する。
 * 小画面では接頭辞・接尾辞を隠して番号のみ表示することで「例…」のような省略を防ぐ。
 */
export function splitItemLabelForResponsive(label: string): {
  prefix: string;
  core: string;
  suffix: string;
  hasPrefix: boolean;
} {
  const raw = (label || '').trim();
  const match = raw.match(/^([^\d]+?)(\d+(?:[-〜~]\d+)?)(.*)$/);
  if (match && match[1].trim().length > 0) {
    return {
      prefix: match[1],
      core: match[2],
      suffix: match[3] || '',
      hasPrefix: true,
    };
  }
  return {
    prefix: '',
    core: label,
    suffix: '',
    hasPrefix: false,
  };
}

/**
 * 各節の itemCount と initialStartNumber から開始番号〜終了番号を連続自動計算する。
 */
export function recomputeDraftRanges(
  chapters: ChapterDraft[],
  initialStartNumber: number = 1
): ChapterDraft[] {
  let cursor = Math.max(1, Math.floor(initialStartNumber || 1));
  return chapters.map((ch) => ({
    ...ch,
    sections: ch.sections.map((sec) => {
      const count = Math.min(
        MAX_ITEMS_PER_SECTION,
        Math.max(1, Math.floor(sec.itemCount || 1))
      );
      const startNumber = cursor;
      const endNumber = cursor + count - 1;
      cursor = endNumber + 1;
      return {
        ...sec,
        itemCount: count,
        startNumber,
        endNumber,
      };
    }),
  }));
}

export function inferDraftSettingsFromMaterial(material?: Partial<Material> | null): {
  itemType: MaterialItemType;
  prefix: string;
  suffix: string;
} {
  const struct = material?.structure;
  if (struct?.itemTypeDefault) {
    return {
      itemType: struct.itemTypeDefault,
      prefix:
        struct.prefixDefault !== undefined
          ? struct.prefixDefault
          : struct.itemTypeDefault === 'page'
          ? 'p.'
          : 'No.',
      suffix: struct.suffixDefault ?? '',
    };
  }

  const firstItem = struct?.chapters?.[0]?.sections?.[0]?.items?.[0];
  if (firstItem) {
    if (firstItem.type === 'numbered') {
      const label = firstItem.label || '';
      if (label.startsWith('例題')) {
        return { itemType: 'numbered', prefix: '例題 ', suffix: '' };
      }
      if (label.startsWith('No.')) {
        return { itemType: 'numbered', prefix: 'No.', suffix: '' };
      }
      if (label.startsWith('問')) {
        return { itemType: 'numbered', prefix: '問 ', suffix: '' };
      }
      return { itemType: 'numbered', prefix: 'No.', suffix: '' };
    }
    return { itemType: 'page', prefix: 'p.', suffix: '' };
  }

  return { itemType: 'page', prefix: 'p.', suffix: '' };
}

function extractNumericValue(item: MaterialUnitItem): number | null {
  if (typeof item.itemNumber === 'number' && Number.isFinite(item.itemNumber)) {
    return item.itemNumber;
  }
  if (typeof item.page === 'number' && Number.isFinite(item.page)) {
    return item.page;
  }
  const match = (item.label || '').match(/(\d+)/);
  if (match) {
    return Number(match[1]);
  }
  return null;
}

export function convertMaterialToStructureDraft(
  material?: Partial<Material> | null
): MaterialStructureDraft {
  const settings = inferDraftSettingsFromMaterial(material);
  const rawChapters = Array.isArray(material?.structure?.chapters)
    ? material!.structure!.chapters
    : [];

  if (rawChapters.length === 0) {
    return {
      ...settings,
      initialStartNumber: 1,
      chapters: [],
    };
  }

  // 先頭項目の開始番号を抽出（教科書 p.8 などに対応）
  let initialStartNumber = 1;
  const firstChap = rawChapters[0];
  const firstItem = firstChap?.sections?.[0]?.items?.[0];
  if (firstItem) {
    const firstNum = extractNumericValue(firstItem);
    if (firstNum !== null && firstNum >= 1) {
      initialStartNumber = firstNum;
    }
  } else if (typeof firstChap?.pageStart === 'number' && firstChap.pageStart >= 1) {
    initialStartNumber = firstChap.pageStart;
  }

  const rawDraftChapters: ChapterDraft[] = rawChapters.map((chapter, cIdx) => {
    const rawSections = Array.isArray(chapter.sections) ? chapter.sections : [];
    const sections: SectionDraft[] = rawSections.map((sec, sIdx) => {
      const items = Array.isArray(sec.items) ? sec.items : [];
      const count = Math.min(
        MAX_ITEMS_PER_SECTION,
        Math.max(1, items.length || 10)
      );

      return {
        id: sec.id || makeId(`sec_${cIdx}_${sIdx}`),
        title: sec.title || `第${sIdx + 1}節`,
        itemCount: count,
        startNumber: 1,
        endNumber: count,
      };
    });

    if (sections.length === 0) {
      const fallbackCount =
        typeof chapter.pageStart === 'number' &&
        typeof chapter.pageEnd === 'number' &&
        chapter.pageEnd >= chapter.pageStart
          ? Math.min(MAX_ITEMS_PER_SECTION, chapter.pageEnd - chapter.pageStart + 1)
          : 10;

      sections.push({
        id: makeId(`sec_${cIdx}`),
        title: '第1節',
        itemCount: fallbackCount,
        startNumber: 1,
        endNumber: fallbackCount,
      });
    }

    return {
      id: chapter.id || makeId(`chap_${cIdx}`),
      title: chapter.title || `第${cIdx + 1}章`,
      sections,
    };
  });

  return {
    ...settings,
    initialStartNumber,
    chapters: recomputeDraftRanges(rawDraftChapters, initialStartNumber),
  };
}

export function convertStructureDraftToMaterialStructure(
  draft: MaterialStructureDraft,
  category: MaterialCategory,
  existingMaterial?: Partial<Material> | null
): MaterialStructure {
  const existingBySectionAndNum = new Map<string, MaterialUnitItem>();
  const existingByTypeAndNum = new Map<string, MaterialUnitItem>();
  const existingByLabel = new Map<string, MaterialUnitItem>();

  for (const ch of existingMaterial?.structure?.chapters || []) {
    for (const sec of ch.sections || []) {
      for (const it of sec.items || []) {
        const num = extractNumericValue(it);
        if (num !== null) {
          existingBySectionAndNum.set(`${sec.id}|${num}`, it);
          existingByTypeAndNum.set(`${it.type}|${num}`, it);
        }
        if (it.label) {
          existingByLabel.set(it.label, it);
        }
      }
    }
  }

  const resolvedChapters = recomputeDraftRanges(
    draft.chapters,
    draft.initialStartNumber
  );

  let globalMinPage: number | undefined;
  let globalMaxPage: number | undefined;

  const chapters: MaterialChapter[] = resolvedChapters.map((chapterDraft, cIdx) => {
    let chapterPageMin: number | undefined;
    let chapterPageMax: number | undefined;

    const sections: MaterialSection[] = chapterDraft.sections.map((secDraft, sIdx) => {
      const safeStart = Math.max(1, Math.floor(secDraft.startNumber));
      const count = Math.min(
        MAX_ITEMS_PER_SECTION,
        Math.max(1, Math.floor(secDraft.itemCount))
      );

      const items: MaterialUnitItem[] = Array.from({ length: count }, (_, offset) => {
        const num = safeStart + offset;
        const label = buildItemLabel(draft.itemType, draft.prefix, draft.suffix, num);
        const matched =
          existingBySectionAndNum.get(`${secDraft.id}|${num}`) ||
          existingByTypeAndNum.get(`${draft.itemType}|${num}`) ||
          existingByLabel.get(label);

        const pageVal =
          draft.itemType === 'page' ? num : matched?.page;

        if (pageVal !== undefined) {
          chapterPageMin = chapterPageMin === undefined ? pageVal : Math.min(chapterPageMin, pageVal);
          chapterPageMax = chapterPageMax === undefined ? pageVal : Math.max(chapterPageMax, pageVal);
        }

        return {
          id: matched?.id || `item_${secDraft.id}_${num}`,
          type: draft.itemType,
          label,
          ...(draft.itemType === 'numbered' ? { itemNumber: num } : {}),
          ...(pageVal !== undefined ? { page: pageVal } : {}),
        };
      });

      return {
        id: secDraft.id || makeId(`sec_${cIdx}_${sIdx}`),
        title: (secDraft.title || '').trim() || `第${sIdx + 1}節`,
        items,
      };
    });

    if (chapterPageMin !== undefined) {
      globalMinPage = globalMinPage === undefined ? chapterPageMin : Math.min(globalMinPage, chapterPageMin);
    }
    if (chapterPageMax !== undefined) {
      globalMaxPage = globalMaxPage === undefined ? chapterPageMax : Math.max(globalMaxPage, chapterPageMax);
    }

    return {
      id: chapterDraft.id || makeId(`chap_${cIdx}`),
      chapterNumber: cIdx + 1,
      title: (chapterDraft.title || '').trim() || `第${cIdx + 1}章`,
      ...(chapterPageMin !== undefined ? { pageStart: chapterPageMin } : {}),
      ...(chapterPageMax !== undefined ? { pageEnd: chapterPageMax } : {}),
      sections,
    };
  });

  return {
    materialCategory: category,
    itemTypeDefault: draft.itemType,
    prefixDefault: draft.prefix,
    suffixDefault: draft.suffix,
    ...(globalMinPage !== undefined ? { pageStart: globalMinPage } : {}),
    ...(globalMaxPage !== undefined ? { pageEnd: globalMaxPage } : {}),
    chapters,
  };
}

export function getNextContinuousStart(chapters: ChapterDraft[], initialStartNumber: number = 1): number {
  let maxEnd = 0;
  for (const ch of chapters) {
    for (const sec of ch.sections) {
      if (sec.endNumber > maxEnd) {
        maxEnd = sec.endNumber;
      }
    }
  }
  return maxEnd > 0 ? maxEnd + 1 : Math.max(1, initialStartNumber);
}

export function getSectionItemCount(section: SectionDraft): number {
  if (typeof section.itemCount === 'number' && Number.isFinite(section.itemCount)) {
    return Math.min(MAX_ITEMS_PER_SECTION, Math.max(1, Math.floor(section.itemCount)));
  }
  const s = Math.max(1, Math.floor(Math.min(section.startNumber, section.endNumber)));
  const e = Math.min(
    s + MAX_ITEMS_PER_SECTION - 1,
    Math.max(s, Math.floor(Math.max(section.startNumber, section.endNumber)))
  );
  return e - s + 1;
}

export function formatSectionRangeSummary(
  section: SectionDraft,
  itemType: MaterialItemType,
  prefix: string,
  suffix: string
): string {
  const s = Math.max(1, Math.floor(section.startNumber || 1));
  const count = getSectionItemCount(section);
  const e = s + count - 1;
  const startLabel = buildItemLabel(itemType, prefix, suffix, s);
  const endLabel = buildItemLabel(itemType, prefix, suffix, e);
  return s === e ? startLabel : `${startLabel}〜${endLabel}`;
}

export function createDefaultChapterDraft(
  chapterIndex: number,
  startNumber: number,
  itemCount: number = 10
): ChapterDraft {
  const count = Math.min(MAX_ITEMS_PER_SECTION, Math.max(1, Math.floor(itemCount)));
  const chapId = makeId(`chap_${chapterIndex}`);
  return {
    id: chapId,
    title: `第${chapterIndex}章`,
    sections: [
      {
        id: makeId(`sec_${chapterIndex}_1`),
        title: '第1節',
        itemCount: count,
        startNumber,
        endNumber: startNumber + count - 1,
      },
    ],
  };
}

/**
 * テキスト一括取込用パーサー
 * 「節タイトル 10」「節タイトル 10問」「節タイトル (10)」「節タイトル 1-10」に対応
 */
export function parseBulkOutlineTextToChapters(
  raw: string,
  defaultInitialStart: number = 1
): { chapters: ChapterDraft[]; initialStartNumber: number } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const chapters: ChapterDraft[] = [];
  let currentChapter: ChapterDraft | null = null;
  let detectedInitialStart: number | null = null;

  const rangePattern = /^(.+?)\s+(\d+)\s*[-〜~～]\s*(\d+)\s*$/;
  const countPattern = /^(.+?)\s+(?:[（(]\s*(\d+)\s*[問頁項個]?\s*[）)]|(\d+)\s*[問頁項個]?)\s*$/;

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const isIndented = /^\s+/.test(line);
    const rangeMatch = trimmed.match(rangePattern);
    const countMatch = !rangeMatch ? trimmed.match(countPattern) : null;

    if (rangeMatch && (currentChapter || isIndented || !/^第?\d+章/.test(trimmed))) {
      if (!currentChapter) {
        currentChapter = {
          id: makeId(`bulk_ch_${idx}`),
          title: '第1章',
          sections: [],
        };
        chapters.push(currentChapter);
      }
      const start = Math.max(1, Number(rangeMatch[2]));
      const end = Math.max(start, Number(rangeMatch[3]));
      if (detectedInitialStart === null && chapters.length === 1 && currentChapter.sections.length === 0) {
        detectedInitialStart = start;
      }
      const count = Math.min(MAX_ITEMS_PER_SECTION, end - start + 1);
      currentChapter.sections.push({
        id: makeId(`bulk_sec_${idx}`),
        title: rangeMatch[1].trim(),
        itemCount: count,
        startNumber: 1,
        endNumber: count,
      });
      return;
    }

    if (countMatch && (currentChapter || isIndented || !/^第?\d+章/.test(trimmed))) {
      if (!currentChapter) {
        currentChapter = {
          id: makeId(`bulk_ch_${idx}`),
          title: '第1章',
          sections: [],
        };
        chapters.push(currentChapter);
      }
      const rawCount = Number(countMatch[2] || countMatch[3]);
      const count = Math.min(MAX_ITEMS_PER_SECTION, Math.max(1, rawCount));
      currentChapter.sections.push({
        id: makeId(`bulk_sec_${idx}`),
        title: countMatch[1].trim(),
        itemCount: count,
        startNumber: 1,
        endNumber: count,
      });
      return;
    }

    currentChapter = {
      id: makeId(`bulk_ch_${idx}`),
      title: trimmed,
      sections: [],
    };
    chapters.push(currentChapter);
  });

  const normalized = chapters.map((ch, cIdx) => {
    if (ch.sections.length > 0) return ch;
    return {
      ...ch,
      sections: [
        {
          id: makeId(`bulk_sec_def_${cIdx}`),
          title: '基本演習',
          itemCount: 10,
          startNumber: 1,
          endNumber: 10,
        },
      ],
    };
  });

  const resolvedStart = detectedInitialStart ?? Math.max(1, defaultInitialStart);
  return {
    chapters: recomputeDraftRanges(normalized, resolvedStart),
    initialStartNumber: resolvedStart,
  };
}

export function getMaterialStructureStats(material: Material): {
  isStructured: boolean;
  chapterCount: number;
  sectionCount: number;
  itemCount: number;
  itemType: MaterialItemType;
  prefix: string;
  rangeText: string;
} {
  const chapters = Array.isArray(material.structure?.chapters)
    ? material.structure!.chapters
    : [];
  const chapterCount = chapters.length;
  let sectionCount = 0;
  let itemCount = 0;
  let firstLabel = '';
  let lastLabel = '';

  for (const ch of chapters) {
    const secs = Array.isArray(ch.sections) ? ch.sections : [];
    sectionCount += secs.length;
    for (const sec of secs) {
      const items = Array.isArray(sec.items) ? sec.items : [];
      itemCount += items.length;
      if (items.length > 0) {
        if (!firstLabel) firstLabel = items[0].label;
        lastLabel = items[items.length - 1].label;
      }
    }
  }

  const inferred = inferDraftSettingsFromMaterial(material);
  const rangeText =
    firstLabel && lastLabel
      ? firstLabel === lastLabel
        ? firstLabel
        : `${firstLabel}〜${lastLabel}`
      : '';

  return {
    isStructured: chapterCount > 0 && itemCount > 0,
    chapterCount,
    sectionCount,
    itemCount,
    itemType: inferred.itemType,
    prefix: inferred.prefix,
    rangeText,
  };
}

export const MATERIAL_STRUCTURE_TEMPLATES: MaterialStructureTemplate[] = [
  {
    id: 'math_examples',
    name: '例題連番型（3章構成）',
    description: '青チャート・Focus Gold 向け。例題 1〜45 を3章・6節で構成します。',
    recommendedCategory: 'workbook',
    itemType: 'numbered',
    prefix: '例題 ',
    suffix: '',
    initialStartNumber: 1,
    buildChapters: () =>
      recomputeDraftRanges(
        [
          {
            id: makeId('tpl_ch1'),
            title: '第1章 基礎事項',
            sections: [
              { id: makeId('tpl_s11'), title: '基本計算と性質', itemCount: 8, startNumber: 1, endNumber: 8 },
              { id: makeId('tpl_s12'), title: '基本演習', itemCount: 8, startNumber: 9, endNumber: 16 },
            ],
          },
          {
            id: makeId('tpl_ch2'),
            title: '第2章 標準応用',
            sections: [
              { id: makeId('tpl_s21'), title: '標準問題', itemCount: 8, startNumber: 17, endNumber: 24 },
              { id: makeId('tpl_s22'), title: '頻出パターン', itemCount: 8, startNumber: 25, endNumber: 32 },
            ],
          },
          {
            id: makeId('tpl_ch3'),
            title: '第3章 発展演習',
            sections: [
              { id: makeId('tpl_s31'), title: '融合問題', itemCount: 7, startNumber: 33, endNumber: 39 },
              { id: makeId('tpl_s32'), title: '実戦問題', itemCount: 6, startNumber: 40, endNumber: 45 },
            ],
          },
        ],
        1
      ),
  },
  {
    id: 'problem_no',
    name: '問題No.型（3章構成）',
    description: '4STEP・Next Stage・セミナー等向け。No.1〜60 を各節10問で構成します。',
    recommendedCategory: 'workbook',
    itemType: 'numbered',
    prefix: 'No.',
    suffix: '',
    initialStartNumber: 1,
    buildChapters: () =>
      recomputeDraftRanges(
        [
          {
            id: makeId('tpl_no1'),
            title: '第1章 単元1',
            sections: [
              { id: makeId('tpl_no11'), title: '第1節', itemCount: 10, startNumber: 1, endNumber: 10 },
              { id: makeId('tpl_no12'), title: '第2節', itemCount: 10, startNumber: 11, endNumber: 20 },
            ],
          },
          {
            id: makeId('tpl_no2'),
            title: '第2章 単元2',
            sections: [
              { id: makeId('tpl_no21'), title: '第1節', itemCount: 10, startNumber: 21, endNumber: 30 },
              { id: makeId('tpl_no22'), title: '第2節', itemCount: 10, startNumber: 31, endNumber: 40 },
            ],
          },
          {
            id: makeId('tpl_no3'),
            title: '第3章 単元3',
            sections: [
              { id: makeId('tpl_no31'), title: '第1節', itemCount: 10, startNumber: 41, endNumber: 50 },
              { id: makeId('tpl_no32'), title: '第2節', itemCount: 10, startNumber: 51, endNumber: 60 },
            ],
          },
        ],
        1
      ),
  },
  {
    id: 'vocab_100',
    name: '単語・暗記帳型（4章・各100語）',
    description: '英単語・古文単語向け。1〜400 を100語ずつの章に分割します。',
    recommendedCategory: 'workbook',
    itemType: 'numbered',
    prefix: 'No.',
    suffix: '',
    initialStartNumber: 1,
    buildChapters: () =>
      recomputeDraftRanges(
        [
          {
            id: makeId('tpl_v1'),
            title: '第1章 基礎編（1〜100）',
            sections: [
              { id: makeId('tpl_v11'), title: 'Section 1', itemCount: 50, startNumber: 1, endNumber: 50 },
              { id: makeId('tpl_v12'), title: 'Section 2', itemCount: 50, startNumber: 51, endNumber: 100 },
            ],
          },
          {
            id: makeId('tpl_v2'),
            title: '第2章 標準編（101〜200）',
            sections: [
              { id: makeId('tpl_v21'), title: 'Section 3', itemCount: 50, startNumber: 101, endNumber: 150 },
              { id: makeId('tpl_v22'), title: 'Section 4', itemCount: 50, startNumber: 151, endNumber: 200 },
            ],
          },
          {
            id: makeId('tpl_v3'),
            title: '第3章 応用編（201〜300）',
            sections: [
              { id: makeId('tpl_v31'), title: 'Section 5', itemCount: 50, startNumber: 201, endNumber: 250 },
              { id: makeId('tpl_v32'), title: 'Section 6', itemCount: 50, startNumber: 251, endNumber: 300 },
            ],
          },
          {
            id: makeId('tpl_v4'),
            title: '第4章 発展編（301〜400）',
            sections: [
              { id: makeId('tpl_v41'), title: 'Section 7', itemCount: 50, startNumber: 301, endNumber: 350 },
              { id: makeId('tpl_v42'), title: 'Section 8', itemCount: 50, startNumber: 351, endNumber: 400 },
            ],
          },
        ],
        1
      ),
  },
  {
    id: 'workbook_pages',
    name: 'ワーク・ページ型（3章構成）',
    description: 'ワークノートや問題集のページ指定向け。p.1〜p.60 を構成します。',
    recommendedCategory: 'workbook',
    itemType: 'page',
    prefix: 'p.',
    suffix: '',
    initialStartNumber: 1,
    buildChapters: () =>
      recomputeDraftRanges(
        [
          {
            id: makeId('tpl_wp1'),
            title: '第1章',
            sections: [
              { id: makeId('tpl_wp11'), title: '第1節', itemCount: 10, startNumber: 1, endNumber: 10 },
              { id: makeId('tpl_wp12'), title: '第2節', itemCount: 10, startNumber: 11, endNumber: 20 },
            ],
          },
          {
            id: makeId('tpl_wp2'),
            title: '第2章',
            sections: [
              { id: makeId('tpl_wp21'), title: '第1節', itemCount: 10, startNumber: 21, endNumber: 30 },
              { id: makeId('tpl_wp22'), title: '第2節', itemCount: 10, startNumber: 31, endNumber: 40 },
            ],
          },
          {
            id: makeId('tpl_wp3'),
            title: '第3章',
            sections: [
              { id: makeId('tpl_wp31'), title: '第1節', itemCount: 10, startNumber: 41, endNumber: 50 },
              { id: makeId('tpl_wp32'), title: '第2節', itemCount: 10, startNumber: 51, endNumber: 60 },
            ],
          },
        ],
        1
      ),
  },
  {
    id: 'textbook_pages',
    name: '教科書 ページ構成（3章）',
    description: 'テスト範囲案内用。教科書の章立て（p.8〜p.95）を整えます。',
    recommendedCategory: 'textbook',
    itemType: 'page',
    prefix: 'p.',
    suffix: '',
    initialStartNumber: 8,
    buildChapters: () =>
      recomputeDraftRanges(
        [
          {
            id: makeId('tpl_tb1'),
            title: '第1章 導入単元',
            sections: [
              { id: makeId('tpl_tb11'), title: '第1節', itemCount: 15, startNumber: 8, endNumber: 22 },
              { id: makeId('tpl_tb12'), title: '第2節', itemCount: 16, startNumber: 23, endNumber: 38 },
            ],
          },
          {
            id: makeId('tpl_tb2'),
            title: '第2章 中核単元',
            sections: [
              { id: makeId('tpl_tb21'), title: '第1節', itemCount: 16, startNumber: 39, endNumber: 54 },
              { id: makeId('tpl_tb22'), title: '第2節', itemCount: 15, startNumber: 55, endNumber: 69 },
            ],
          },
          {
            id: makeId('tpl_tb3'),
            title: '第3章 発展単元',
            sections: [
              { id: makeId('tpl_tb31'), title: '第1節', itemCount: 12, startNumber: 70, endNumber: 81 },
              { id: makeId('tpl_tb32'), title: '第2節', itemCount: 12, startNumber: 82, endNumber: 93 },
            ],
          },
        ],
        8
      ),
  },
];
