/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { UserMaterialCategory, USER_CATEGORY_COLOR_PALETTE } from '../../domain/models/index.ts';
import { IUserMaterialCategoryRepository } from '../../domain/repositories/index.ts';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';

const MAX_CATEGORY_NAME_LEN = 40;
const MAX_MATERIAL_IDS = 200;

function getCacheKey(userId: string): string {
  return `tulips_material_categories_${userId}`;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `cat-${Date.now()}`;
}

function sanitizeName(raw: string): string {
  return raw.trim().slice(0, MAX_CATEGORY_NAME_LEN);
}

function sanitizeColor(raw?: string): string {
  if (raw && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return USER_CATEGORY_COLOR_PALETTE[0];
}

function sanitizeMaterialIds(ids?: string[]): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (typeof id !== 'string') continue;
    const trimmed = id.trim();
    if (!trimmed || trimmed.length > 128 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_MATERIAL_IDS) break;
  }
  return result;
}

function sanitizeSortOrder(val: number | undefined, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1000, Math.round(val)));
}

function formatFirestoreTimestamp(ts: any): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof ts?.toDate === 'function') {
    try {
      return ts.toDate().toISOString();
    } catch {}
  }
  return new Date().toISOString();
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as any)?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('PERMISSION_DENIED')
  );
}

function sortCategories(list: UserMaterialCategory[]): UserMaterialCategory[] {
  return [...list].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export class FirestoreUserMaterialCategoryRepository implements IUserMaterialCategoryRepository {
  private readCache(userId: string): UserMaterialCategory[] {
    if (typeof window === 'undefined' || !userId) return [];
    try {
      const raw = localStorage.getItem(getCacheKey(userId));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return sortCategories(
        parsed
          .filter((item) => item && typeof item === 'object' && item.id && item.name)
          .map((item, idx) => ({
            id: String(item.id),
            userId,
            name: sanitizeName(String(item.name)) || 'カテゴリ',
            color: sanitizeColor(item.color),
            sortOrder: sanitizeSortOrder(item.sortOrder, idx),
            materialIds: sanitizeMaterialIds(item.materialIds),
            createdAt: String(item.createdAt || new Date().toISOString()),
            updatedAt: String(item.updatedAt || new Date().toISOString()),
          }))
      );
    } catch {
      return [];
    }
  }

  private writeCache(userId: string, list: UserMaterialCategory[]): void {
    if (typeof window === 'undefined' || !userId) return;
    try {
      localStorage.setItem(getCacheKey(userId), JSON.stringify(sortCategories(list)));
    } catch {}
  }

  private canUseFirestore(userId: string): boolean {
    return Boolean(auth.currentUser && auth.currentUser.emailVerified && auth.currentUser.uid === userId);
  }

  async getCategories(userId: string): Promise<UserMaterialCategory[]> {
    if (!userId) return [];
    const collectionPath = `users/${userId}/materialCategories`;

    if (this.canUseFirestore(userId)) {
      try {
        const q = query(
          collection(db, 'users', userId, 'materialCategories'),
          where('userId', '==', userId),
          limit(50)
        );
        const snap = await getDocs(q);
        const categories: UserMaterialCategory[] = snap.docs.map((d, idx) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || userId),
            name: sanitizeName(String(data.name || '')) || 'カテゴリ',
            color: sanitizeColor(data.color),
            sortOrder: sanitizeSortOrder(data.sortOrder, idx),
            materialIds: sanitizeMaterialIds(data.materialIds),
            createdAt: formatFirestoreTimestamp(data.createdAt),
            updatedAt: formatFirestoreTimestamp(data.updatedAt),
          };
        });
        const sorted = sortCategories(categories);
        this.writeCache(userId, sorted);
        return sorted;
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.LIST, collectionPath);
        }
        console.warn('[Firestore] getCategories fallback to cache:', err);
      }
    }

    return this.readCache(userId);
  }

  async createCategory(
    userId: string,
    input: { name: string; color?: string; sortOrder?: number; materialIds?: string[] }
  ): Promise<UserMaterialCategory> {
    if (!userId) throw new Error('ユーザー情報が取得できません。');
    const name = sanitizeName(input.name);
    if (!name) throw new Error('カテゴリ名を入力してください。');

    const current = this.readCache(userId);
    const id = sanitizeId(`cat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
    const color = sanitizeColor(input.color);
    const sortOrder = sanitizeSortOrder(input.sortOrder, current.length);
    const materialIds = sanitizeMaterialIds(input.materialIds);
    const nowIso = new Date().toISOString();

    const created: UserMaterialCategory = {
      id,
      userId,
      name,
      color,
      sortOrder,
      materialIds,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const docPath = `users/${userId}/materialCategories/${id}`;
    if (this.canUseFirestore(userId)) {
      try {
        await setDoc(doc(db, 'users', userId, 'materialCategories', id), {
          id,
          userId,
          name,
          color,
          sortOrder,
          materialIds,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.CREATE, docPath);
        }
        throw err;
      }
    }

    this.writeCache(userId, [...current, created]);
    return created;
  }

  async updateCategory(
    userId: string,
    categoryId: string,
    updates: Partial<Pick<UserMaterialCategory, 'name' | 'color' | 'sortOrder' | 'materialIds'>>
  ): Promise<UserMaterialCategory> {
    if (!userId || !categoryId) throw new Error('更新対象が指定されていません。');

    const cached = this.readCache(userId);
    const target = cached.find((c) => c.id === categoryId);

    const payload: Record<string, any> = {};
    if (updates.name !== undefined) {
      const cleanedName = sanitizeName(updates.name);
      if (!cleanedName) throw new Error('カテゴリ名を入力してください。');
      payload.name = cleanedName;
    }
    if (updates.color !== undefined) {
      payload.color = sanitizeColor(updates.color);
    }
    if (updates.sortOrder !== undefined) {
      payload.sortOrder = sanitizeSortOrder(updates.sortOrder, target?.sortOrder ?? 0);
    }
    if (updates.materialIds !== undefined) {
      payload.materialIds = sanitizeMaterialIds(updates.materialIds);
    }

    const docPath = `users/${userId}/materialCategories/${categoryId}`;
    if (this.canUseFirestore(userId)) {
      try {
        await updateDoc(doc(db, 'users', userId, 'materialCategories', categoryId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, docPath);
        }
        throw err;
      }
    }

    const nowIso = new Date().toISOString();
    const updatedItem: UserMaterialCategory = {
      id: categoryId,
      userId,
      name: payload.name ?? target?.name ?? 'カテゴリ',
      color: payload.color ?? target?.color ?? USER_CATEGORY_COLOR_PALETTE[0],
      sortOrder: payload.sortOrder ?? target?.sortOrder ?? 0,
      materialIds: payload.materialIds ?? target?.materialIds ?? [],
      createdAt: target?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    const nextCache = target
      ? cached.map((c) => (c.id === categoryId ? updatedItem : c))
      : [...cached, updatedItem];
    this.writeCache(userId, nextCache);
    return updatedItem;
  }

  async deleteCategory(userId: string, categoryId: string): Promise<boolean> {
    if (!userId || !categoryId) return false;
    const docPath = `users/${userId}/materialCategories/${categoryId}`;

    if (this.canUseFirestore(userId)) {
      try {
        await deleteDoc(doc(db, 'users', userId, 'materialCategories', categoryId));
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.DELETE, docPath);
        }
        throw err;
      }
    }

    const cached = this.readCache(userId);
    this.writeCache(
      userId,
      cached.filter((c) => c.id !== categoryId)
    );
    return true;
  }
}
