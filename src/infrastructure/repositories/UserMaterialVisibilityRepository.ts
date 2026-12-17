/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  UserMaterialVisibility,
  normalizeUserMaterialVisibility,
} from '../../domain/models/index.ts';
import { IUserMaterialVisibilityRepository } from '../../domain/repositories/index.ts';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';

const PREF_DOC_ID = 'default';

function getCacheKey(userId: string): string {
  return `tulips_material_visibility_${userId}`;
}

function getLocalEventName(userId: string): string {
  return `tulips:material-visibility-updated:${userId}`;
}

function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'string') return ts;
  if (typeof (ts as { toDate?: () => Date })?.toDate === 'function') {
    try {
      return (ts as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('PERMISSION_DENIED')
  );
}

function readCache(userId: string): UserMaterialVisibility {
  if (typeof window === 'undefined' || !userId) {
    return normalizeUserMaterialVisibility(userId || '');
  }
  try {
    const raw = window.localStorage.getItem(getCacheKey(userId));
    if (!raw) return normalizeUserMaterialVisibility(userId);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return normalizeUserMaterialVisibility(userId);
    }
    return normalizeUserMaterialVisibility(userId, parsed);
  } catch {
    return normalizeUserMaterialVisibility(userId);
  }
}

function writeCache(visibility: UserMaterialVisibility): void {
  if (typeof window === 'undefined' || !visibility.userId) return;
  try {
    window.localStorage.setItem(getCacheKey(visibility.userId), JSON.stringify(visibility));
    window.dispatchEvent(new CustomEvent(getLocalEventName(visibility.userId), { detail: visibility }));
  } catch {
    // ignore storage quota errors
  }
}

function canUseFirestore(userId: string): boolean {
  return Boolean(
    userId &&
      auth.currentUser &&
      auth.currentUser.emailVerified &&
      auth.currentUser.uid === userId
  );
}

export class FirestoreUserMaterialVisibilityRepository
  implements IUserMaterialVisibilityRepository
{
  async getVisibility(userId: string): Promise<UserMaterialVisibility> {
    if (!userId) return normalizeUserMaterialVisibility('');
    const docPath = `users/${userId}/materialPreferences/${PREF_DOC_ID}`;

    if (canUseFirestore(userId)) {
      try {
        const snap = await getDoc(doc(db, 'users', userId, 'materialPreferences', PREF_DOC_ID));
        if (!snap.exists()) {
          const empty = normalizeUserMaterialVisibility(userId);
          writeCache(empty);
          return empty;
        }
        const data = snap.data();
        const normalized = normalizeUserMaterialVisibility(userId, {
          addedSchoolMaterialIds: data.addedSchoolMaterialIds,
          hiddenSchoolMaterialIds: data.hiddenSchoolMaterialIds,
          updatedAt: formatFirestoreTimestamp(data.updatedAt),
        });
        writeCache(normalized);
        return normalized;
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.GET, docPath);
        }
        console.warn('[Firestore] getVisibility fallback to cache:', err);
      }
    }

    return readCache(userId);
  }

  subscribeVisibility(
    userId: string,
    onUpdate: (visibility: UserMaterialVisibility) => void,
    onError?: (error: unknown) => void
  ): () => void {
    if (!userId) {
      onUpdate(normalizeUserMaterialVisibility(''));
      return () => {};
    }

    const docPath = `users/${userId}/materialPreferences/${PREF_DOC_ID}`;

    if (canUseFirestore(userId)) {
      const ref = doc(db, 'users', userId, 'materialPreferences', PREF_DOC_ID);
      return onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) {
            const empty = normalizeUserMaterialVisibility(userId);
            writeCache(empty);
            onUpdate(empty);
            return;
          }
          const data = snap.data();
          const normalized = normalizeUserMaterialVisibility(userId, {
            addedSchoolMaterialIds: data.addedSchoolMaterialIds,
            hiddenSchoolMaterialIds: data.hiddenSchoolMaterialIds,
            updatedAt: formatFirestoreTimestamp(data.updatedAt),
          });
          writeCache(normalized);
          onUpdate(normalized);
        },
        (err) => {
          if (isPermissionDeniedError(err)) {
            console.error('[Firestore] subscribeVisibility permission error:', err);
          } else {
            console.warn('[Firestore] subscribeVisibility error:', err);
          }
          if (onError) {
            onError(err);
          } else if (isPermissionDeniedError(err)) {
            handleFirestoreError(err, OperationType.GET, docPath);
          }
        }
      );
    }

    onUpdate(readCache(userId));
    if (typeof window === 'undefined') return () => {};

    const key = getCacheKey(userId);
    const localEvt = getLocalEventName(userId);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === key) onUpdate(readCache(userId));
    };
    const handleLocal = () => onUpdate(readCache(userId));
    window.addEventListener('storage', handleStorage);
    window.addEventListener(localEvt, handleLocal);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(localEvt, handleLocal);
    };
  }

  async saveVisibility(
    userId: string,
    input: { addedSchoolMaterialIds: string[]; hiddenSchoolMaterialIds: string[] }
  ): Promise<UserMaterialVisibility> {
    if (!userId) throw new Error('ユーザー情報が取得できません。');

    const nowIso = new Date().toISOString();
    const normalized = normalizeUserMaterialVisibility(userId, {
      addedSchoolMaterialIds: input.addedSchoolMaterialIds,
      hiddenSchoolMaterialIds: input.hiddenSchoolMaterialIds,
      updatedAt: nowIso,
    });
    const docPath = `users/${userId}/materialPreferences/${PREF_DOC_ID}`;

    if (canUseFirestore(userId)) {
      try {
        await setDoc(doc(db, 'users', userId, 'materialPreferences', PREF_DOC_ID), {
          userId: userId.slice(0, 128),
          addedSchoolMaterialIds: normalized.addedSchoolMaterialIds,
          hiddenSchoolMaterialIds: normalized.hiddenSchoolMaterialIds,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        }
        throw err;
      }
    }

    writeCache(normalized);
    return normalized;
  }
}
