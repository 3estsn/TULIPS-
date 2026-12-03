/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Material,
  MaterialUnitItem,
  RegularTestTask,
  StudentTaskItem,
  isPracticeMaterial,
} from '../domain/models/index.ts';

function createTaskItemFromUnit(
  item: MaterialUnitItem,
  chapterTitle: string,
  sectionTitle: string
): StudentTaskItem {
  return {
    id: `task-item-${item.id}-${Math.random().toString(36).substring(2, 6)}`,
    materialItemId: item.id,
    label: item.label,
    chapterTitle,
    sectionTitle,
    page: item.page,
    isCompleted: false,
  };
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
 * 定期テスト課題の範囲テキストと構造化範囲から、演習教材に対する初期選択アイテムマップを構築する
 * （生徒がここから不要な問題を「引き算」で取り除いてタスク確定できるようにするため）
 */
export function buildDefaultSelectedItemsForMaterial(
  material: Material | undefined,
  regularTask?: RegularTestTask | null
): Record<string, StudentTaskItem> {
  const result: Record<string, StudentTaskItem> = {};
  if (!material || !isPracticeMaterial(material)) return result;

  const chapters = Array.isArray(material.structure?.chapters)
    ? material.structure!.chapters
    : [];

  const targetScope = regularTask?.targetScopes?.find((ts) => ts.materialId === material.id);

  // A. 構造化 targetScope が明示されている場合
  if (targetScope) {
    const itemIdSet = new Set(targetScope.itemIds || []);
    const sectionIdSet = new Set(targetScope.sectionIds || []);
    const chapterIdSet = new Set(targetScope.chapterIds || []);
    const hasRange =
      targetScope.rangeStart !== undefined && targetScope.rangeEnd !== undefined;

    for (const ch of chapters) {
      const chMatched = chapterIdSet.has(ch.id);
      for (const sec of ch.sections || []) {
        const secMatched = chMatched || sectionIdSet.has(sec.id);
        for (const it of sec.items || []) {
          const itemNum = it.itemNumber ?? it.page;
          const rangeMatched =
            hasRange &&
            itemNum !== undefined &&
            itemNum >= Math.min(targetScope.rangeStart!, targetScope.rangeEnd!) &&
            itemNum <= Math.max(targetScope.rangeStart!, targetScope.rangeEnd!);

          if (secMatched || itemIdSet.has(it.id) || rangeMatched) {
            result[it.id] = createTaskItemFromUnit(it, ch.title, sec.title);
          }
        }
      }
    }

    if (Object.keys(result).length > 0) {
      return result;
    }

    // 構造未登録教材かつページ範囲が指定されている場合は自動生成
    if (hasRange && chapters.length === 0) {
      const min = Math.max(1, Math.min(targetScope.rangeStart!, targetScope.rangeEnd!));
      const max = Math.max(min, Math.max(targetScope.rangeStart!, targetScope.rangeEnd!));
      const count = Math.min(200, max - min + 1);
      for (let i = 0; i < count; i++) {
        const p = min + i;
        const autoId = `page-gen-${p}`;
        result[autoId] = {
          id: `task-item-${autoId}-${p}`,
          label: `p.${p}`,
          chapterTitle: `p.${min}〜p.${max}`,
          page: p,
          isCompleted: false,
        };
      }
      return result;
    }
  }

  // B. テキストの scope から該当範囲を推定（例: "例題21〜35", "No.1〜20", "p.44〜p.88", "第2章"）
  if (regularTask?.scope) {
    const scopeText = regularTask.scope;

    // 1) 例題・問題・No. の範囲抽出
    const numberRangeMatch = scopeText.match(/(?:例題|問題?|No\.?)\s*(\d+)\s*[〜~\-ー]\s*(?:例題|問題?|No\.?)?\s*(\d+)/i);
    if (numberRangeMatch && chapters.length > 0) {
      const startNum = Number(numberRangeMatch[1]);
      const endNum = Number(numberRangeMatch[2]);
      const min = Math.min(startNum, endNum);
      const max = Math.max(startNum, endNum);

      for (const ch of chapters) {
        for (const sec of ch.sections || []) {
          for (const it of sec.items || []) {
            if (it.itemNumber !== undefined && it.itemNumber >= min && it.itemNumber <= max) {
              result[it.id] = createTaskItemFromUnit(it, ch.title, sec.title);
            }
          }
        }
      }
      if (Object.keys(result).length > 0) {
        return result;
      }
    }

    // 2) 章タイトルが scope に含まれている場合
    if (chapters.length > 0) {
      for (const ch of chapters) {
        const shortChapter = ch.title.split(/[\s　]+/)[0];
        if (scopeText.includes(ch.title) || (shortChapter && scopeText.includes(shortChapter))) {
          for (const sec of ch.sections || []) {
            for (const it of sec.items || []) {
              result[it.id] = createTaskItemFromUnit(it, ch.title, sec.title);
            }
          }
        }
      }
      if (Object.keys(result).length > 0) {
        return result;
      }
    }

    // 3) ページ範囲抽出（教科書表記と切り分けるため、教材名の後にある p.X〜p.Y を優先）
    const pageRangeMatch = scopeText.match(/p\.?\s*(\d+)\s*[〜~\-ー]\s*p?\.?\s*(\d+)/i);
    if (pageRangeMatch) {
      const startP = Number(pageRangeMatch[1]);
      const endP = Number(pageRangeMatch[2]);
      const min = Math.min(startP, endP);
      const max = Math.max(startP, endP);

      if (chapters.length > 0) {
        for (const ch of chapters) {
          for (const sec of ch.sections || []) {
            for (const it of sec.items || []) {
              if (it.page !== undefined && it.page >= min && it.page <= max) {
                result[it.id] = createTaskItemFromUnit(it, ch.title, sec.title);
              }
            }
          }
        }
      } else {
        const count = Math.min(200, max - min + 1);
        for (let i = 0; i < count; i++) {
          const p = min + i;
          const autoId = `page-gen-${p}`;
          result[autoId] = {
            id: `task-item-${autoId}-${p}`,
            label: `p.${p}`,
            chapterTitle: `p.${min}〜p.${max}`,
            page: p,
            isCompleted: false,
          };
        }
      }

      if (Object.keys(result).length > 0) {
        return result;
      }
    }
  }

  // C. 構造があり課題に明示紐付けされているのに範囲が絞れなかった場合は、全項目を初期選択して引き算可能にする
  if (chapters.length > 0 && regularTask) {
    for (const ch of chapters) {
      for (const sec of ch.sections || []) {
        for (const it of sec.items || []) {
          result[it.id] = createTaskItemFromUnit(it, ch.title, sec.title);
        }
      }
    }
  }

  return result;
}

/**
 * 既存の StudentTask を編集する際、選択マップへ変換し完了状態（isCompleted / completedAt）を保持する
 */
export function buildSelectedMapFromExistingTask(
  items: StudentTaskItem[],
  material?: Material
): Record<string, StudentTaskItem> {
  const map: Record<string, StudentTaskItem> = {};
  const validMaterialItemIds = new Set<string>();

  if (material?.structure?.chapters) {
    for (const ch of material.structure.chapters) {
      for (const sec of ch.sections || []) {
        for (const it of sec.items || []) {
          validMaterialItemIds.add(it.id);
        }
      }
    }
  }

  items.forEach((item, index) => {
    const key =
      item.materialItemId && (validMaterialItemIds.size === 0 || validMaterialItemIds.has(item.materialItemId))
        ? item.materialItemId
        : item.page !== undefined && item.label === `p.${item.page}`
        ? `page-gen-${item.page}`
        : item.materialItemId || item.id || `existing-${index}`;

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
  const prevByLabel = new Map<string, StudentTaskItem>();

  for (const prev of previousItems) {
    if (prev.materialItemId) prevByMaterialId.set(prev.materialItemId, prev);
    prevByLabel.set(`${prev.chapterTitle || ''}|${prev.label}`, prev);
  }

  return draftItems.map((item) => {
    const matched =
      (item.materialItemId ? prevByMaterialId.get(item.materialItemId) : undefined) ||
      prevByLabel.get(`${item.chapterTitle || ''}|${item.label}`);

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
