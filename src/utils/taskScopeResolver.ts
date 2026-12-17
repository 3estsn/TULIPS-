/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Material,
  RegularTestTask,
  StudentTaskItem,
  isPracticeMaterial,
} from '../domain/models/index.ts';

export const MAX_RANGE_ITEMS = 200;

export const SCOPE_PREFIX_OPTIONS = ['p.', 'No.', '例題 ', '問 '] as const;
export type ScopePrefixOption = (typeof SCOPE_PREFIX_OPTIONS)[number];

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
 * ラベルから最初の数値を抽出する（ソートや数値範囲除外用）
 */
export function parseFirstNumberFromLabel(label?: string): number | undefined {
  if (!label) return undefined;
  const match = label.match(/(\d+)/);
  if (!match) return undefined;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : undefined;
}

/**
 * 範囲表記ラベルから単位接頭辞を推定する
 */
export function detectScopePrefix(label?: string): ScopePrefixOption {
  const text = (label || '').trim();
  if (/例題/.test(text)) return '例題 ';
  if (/問題?/.test(text)) return '問 ';
  if (/no\.?/i.test(text)) return 'No.';
  return 'p.';
}

/**
 * 数値範囲のアイテムを一意に識別するキーを生成する
 */
export function makeRangeItemKey(prefix: string, num: number): string {
  const trimmed = prefix.trim();
  if (!trimmed || trimmed.toLowerCase() === 'p.' || trimmed.toLowerCase() === 'p') {
    return `page-gen-${num}`;
  }
  return `range-${trimmed}-${num}`;
}

/**
 * 開始〜終了の数値範囲と接頭辞から選択アイテムマップを生成する（最大200件）
 */
export function buildRangeItemsMap(
  start: number,
  end: number,
  prefix: string = 'p.'
): Record<string, StudentTaskItem> {
  const result: Record<string, StudentTaskItem> = {};
  if (!Number.isFinite(start) || !Number.isFinite(end)) return result;
  const min = Math.max(1, Math.floor(Math.min(start, end)));
  const max = Math.max(min, Math.floor(Math.max(start, end)));
  const count = Math.min(MAX_RANGE_ITEMS, max - min + 1);
  const isPage = prefix.trim().toLowerCase().startsWith('p');

  for (let i = 0; i < count; i++) {
    const num = min + i;
    const key = makeRangeItemKey(prefix, num);
    result[key] = {
      id: `task-item-${key}-${num}`,
      label: `${prefix}${num}`,
      page: isPage ? num : undefined,
      isCompleted: false,
    };
  }
  return result;
}

/**
 * 定期テスト課題から、演習教材（参考書・問題集等、教科書を除く）を抽出する
 */
export function resolvePracticeMaterialsForRegularTask(
  regularTask: RegularTestTask,
  materials: Material[]
): Material[] {
  const practiceById = new Map<string, Material>();

  // 1. targetScopes の指定教材（演習教材のみ）
  for (const ts of regularTask.targetScopes || []) {
    const mat = materials.find((m) => m.id === ts.materialId);
    if (mat && isPracticeMaterial(mat)) {
      practiceById.set(mat.id, mat);
    }
  }

  // 2. materialIds の指定教材（教科書は除外）
  for (const mId of regularTask.materialIds || []) {
    const mat = materials.find((m) => m.id === mId);
    if (mat && isPracticeMaterial(mat)) {
      practiceById.set(mat.id, mat);
    }
  }

  // 3. scope テキストからの教材名・略称マッチング（教科内の演習教材）
  if (practiceById.size === 0) {
    const subjectPracticeMats = materials.filter(
      (m) => m.subjectId === regularTask.subjectId && isPracticeMaterial(m)
    );
    const scopeText = regularTask.scope || '';

    for (const mat of subjectPracticeMats) {
      const normalized = mat.name.replace(/（.*?）|\(.*?\)/g, '').trim();
      const parenMatch = mat.name.match(/[（(]([^）)]+)[）)]/);
      const alias = parenMatch ? parenMatch[1] : '';
      const firstToken = normalized.split(/[\s　]+/)[0];

      if (
        (normalized && scopeText.includes(normalized)) ||
        (alias && scopeText.includes(alias)) ||
        (firstToken && firstToken.length >= 2 && scopeText.includes(firstToken))
      ) {
        practiceById.set(mat.id, mat);
      }
    }

    // それでも一致しなければ同教科の演習教材の先頭を候補として返す
    if (practiceById.size === 0 && subjectPracticeMats.length > 0) {
      practiceById.set(subjectPracticeMats[0].id, subjectPracticeMats[0]);
    }
  }

  return Array.from(practiceById.values());
}

/**
 * 定期テスト課題の数値範囲指定・範囲テキストから、演習教材に対する初期選択アイテムマップを構築する
 */
export function buildDefaultSelectedItemsForMaterial(
  material: Material | undefined,
  regularTask?: RegularTestTask | null
): Record<string, StudentTaskItem> {
  if (!material || !isPracticeMaterial(material) || !regularTask) return {};

  const targetScope = regularTask.targetScopes?.find((ts) => ts.materialId === material.id);

  // A. targetScope に数値範囲が明示されている場合
  if (
    targetScope &&
    targetScope.rangeStart !== undefined &&
    targetScope.rangeEnd !== undefined
  ) {
    const prefix = detectScopePrefix(targetScope.label);
    return buildRangeItemsMap(targetScope.rangeStart, targetScope.rangeEnd, prefix);
  }

  // B. テキストの scope から該当範囲を推定（例: "例題21〜35", "No.1〜20", "p.44〜p.88"）
  if (regularTask.scope) {
    const scopeText = regularTask.scope;

    const numberRangeMatch = scopeText.match(
      /(例題|問題?|No\.?)\s*(\d+)\s*[〜~\-ー]\s*(?:例題|問題?|No\.?)?\s*(\d+)/i
    );
    if (numberRangeMatch) {
      const prefix = detectScopePrefix(numberRangeMatch[1]);
      return buildRangeItemsMap(
        Number(numberRangeMatch[2]),
        Number(numberRangeMatch[3]),
        prefix
      );
    }

    const pageRangeMatch = scopeText.match(/p\.?\s*(\d+)\s*[〜~\-ー]\s*p?\.?\s*(\d+)/i);
    if (pageRangeMatch) {
      return buildRangeItemsMap(
        Number(pageRangeMatch[1]),
        Number(pageRangeMatch[2]),
        'p.'
      );
    }
  }

  return {};
}

/**
 * 既存の StudentTask を編集する際、選択マップへ変換し完了状態（isCompleted / completedAt）を保持する
 */
export function buildSelectedMapFromExistingTask(
  items: StudentTaskItem[]
): Record<string, StudentTaskItem> {
  const map: Record<string, StudentTaskItem> = {};

  items.forEach((item, index) => {
    const trimmed = (item.label || '').trim();
    let key: string;
    const pageMatch = trimmed.match(/^p\.?\s*(\d+)$/i);
    const prefixedNumMatch = trimmed.match(/^(例題|問|No\.?)\s*(\d+)$/i);
    if (pageMatch) {
      key = `page-gen-${Number(pageMatch[1])}`;
    } else if (prefixedNumMatch) {
      const normPrefix = detectScopePrefix(prefixedNumMatch[1]);
      key = makeRangeItemKey(normPrefix, Number(prefixedNumMatch[2]));
    } else {
      key = item.materialItemId || item.id || `existing-${index}`;
    }

    if (map[key]) {
      key = `${key}-${index}`;
    }
    map[key] = { ...item };
  });

  return map;
}

/**
 * 編集保存時に既存の完了フラグを安全に引き継ぐ
 */
export function mergeStudentTaskItemsWithCompletion(
  draftItems: StudentTaskItem[],
  previousItems: StudentTaskItem[]
): StudentTaskItem[] {
  const prevByMaterialId = new Map<string, StudentTaskItem>();
  const prevByScopedLabel = new Map<string, StudentTaskItem>();
  const prevByLabel = new Map<string, StudentTaskItem>();

  for (const prev of previousItems) {
    if (prev.materialItemId) prevByMaterialId.set(prev.materialItemId, prev);
    prevByScopedLabel.set(`${prev.chapterTitle || ''}|${prev.label}`, prev);
    if (!prevByLabel.has(prev.label)) {
      prevByLabel.set(prev.label, prev);
    }
  }

  return draftItems.map((item) => {
    const matched =
      (item.materialItemId ? prevByMaterialId.get(item.materialItemId) : undefined) ||
      prevByScopedLabel.get(`${item.chapterTitle || ''}|${item.label}`) ||
      prevByLabel.get(item.label);

    if (matched) {
      return {
        ...item,
        id: matched.id,
        isCompleted: matched.isCompleted,
        completedAt: matched.completedAt,
      };
    }
    return item;
  });
}
