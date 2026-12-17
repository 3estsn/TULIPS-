/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  MATERIAL_PRESET_IDS,
  MaterialPreset,
  MaterialPresetId,
  isMaterialPresetId,
  mergeSavedMaterialPresets,
  sanitizeMaterialIdArray,
} from '../../domain/models/index.ts';
import { IMaterialPresetRepository } from '../../domain/repositories/index.ts';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';

const CACHE_KEY = 'tulips_material_presets_v1';
const COLLECTION_NAME = 'materialPresets';
const LOCAL_EVENT_NAME = 'tulips:material-presets-updated';

interface CachedPresetPayload {
  hasSaved: boolean;
  presets: MaterialPreset[];
}

function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof (ts as { toDate?: () => Date })?.toDate === 'function') {
    try {
      return (ts as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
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

function readCache(): CachedPresetPayload {
  if (typeof window === 'undefined') {
    return { hasSaved: false, presets: [] };
  }
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return { hasSaved: false, presets: [] };
    const parsed = JSON.parse(raw) as Partial<CachedPresetPayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.presets)) {
      return { hasSaved: false, presets: [] };
    }
    const sanitized: MaterialPreset[] = [];
    for (const item of parsed.presets) {
      if (item && typeof item === 'object' && isMaterialPresetId(String(item.id))) {
        sanitized.push({
          id: item.id,
          materialIds: sanitizeMaterialIdArray(item.materialIds),
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
          ...(typeof item.updatedBy === 'string' && item.updatedBy
            ? { updatedBy: item.updatedBy.slice(0, 128) }
            : {}),
        });
      }
    }
    const hasSaved = Boolean(parsed.hasSaved) && sanitized.length > 0;
    return {
      hasSaved,
      presets: hasSaved ? mergeSavedMaterialPresets(sanitized) : [],
    };
  } catch {
    return { hasSaved: false, presets: [] };
  }
}

function writeCache(payload: CachedPresetPayload): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent(LOCAL_EVENT_NAME, { detail: payload }));
  } catch {
    // ignore storage quota errors
  }
}

function canReadFirestore(): boolean {
  return Boolean(auth.currentUser);
}

function canWriteFirestore(): boolean {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
}

export class FirestoreMaterialPresetRepository implements IMaterialPresetRepository {
  async getPresets(): Promise<{ presets: MaterialPreset[]; hasSaved: boolean }> {
    if (canReadFirestore()) {
      try {
        const q = query(collection(db, COLLECTION_NAME), limit(50));
        const snap = await getDocs(q);
        const list: MaterialPreset[] = [];
        for (const d of snap.docs) {
          if (!isMaterialPresetId(d.id)) continue;
          const data = d.data();
          list.push({
            id: d.id,
            materialIds: sanitizeMaterialIdArray(data.materialIds),
            updatedAt: formatFirestoreTimestamp(data.updatedAt),
            ...(typeof data.updatedBy === 'string' && data.updatedBy
              ? { updatedBy: data.updatedBy.slice(0, 128) }
              : {}),
          });
        }
        const hasSaved = list.length > 0;
        const payload = {
          hasSaved,
          presets: hasSaved ? mergeSavedMaterialPresets(list) : [],
        };
        writeCache(payload);
        return payload;
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
        }
        console.warn('[Firestore] getPresets fallback to cache:', err);
      }
    }

    return readCache();
  }

  subscribePresets(
    onUpdate: (payload: { presets: MaterialPreset[]; hasSaved: boolean }) => void,
    onError?: (error: unknown) => void
  ): () => void {
    const cleanups: Array<() => void> = [];

    if (canReadFirestore()) {
      const q = query(collection(db, COLLECTION_NAME), limit(50));
      const unsubscribe = onSnapshot(
        q,
        (snap) => {
          const list: MaterialPreset[] = [];
          for (const d of snap.docs) {
            if (!isMaterialPresetId(d.id)) continue;
            const data = d.data();
            list.push({
              id: d.id,
              materialIds: sanitizeMaterialIdArray(data.materialIds),
              updatedAt: formatFirestoreTimestamp(data.updatedAt),
              ...(typeof data.updatedBy === 'string' && data.updatedBy
                ? { updatedBy: data.updatedBy.slice(0, 128) }
                : {}),
            });
          }
          const hasSaved = list.length > 0;
          const payload = {
            hasSaved,
            presets: hasSaved ? mergeSavedMaterialPresets(list) : [],
          };
          writeCache(payload);
          onUpdate(payload);
        },
        (err) => {
          if (isPermissionDeniedError(err)) {
            console.error('[Firestore] subscribePresets permission error:', err);
          } else {
            console.warn('[Firestore] subscribePresets error:', err);
          }
          if (onError) {
            onError(err);
          } else if (isPermissionDeniedError(err)) {
            handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
          }
        }
      );
      cleanups.push(unsubscribe);
    } else {
      onUpdate(readCache());

      if (typeof window !== 'undefined') {
        const handleStorage = (e: StorageEvent) => {
          if (e.key === CACHE_KEY) {
            onUpdate(readCache());
          }
        };
        const handleLocal = () => {
          onUpdate(readCache());
        };
        window.addEventListener('storage', handleStorage);
        window.addEventListener(LOCAL_EVENT_NAME, handleLocal);
        cleanups.push(() => {
          window.removeEventListener('storage', handleStorage);
          window.removeEventListener(LOCAL_EVENT_NAME, handleLocal);
        });
      }
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }

  async savePreset(
    presetId: MaterialPresetId,
    materialIds: string[],
    seedAllPresets?: readonly MaterialPreset[]
  ): Promise<MaterialPreset[]> {
    if (!isMaterialPresetId(presetId)) {
      throw new Error('無効なプリセットIDです。');
    }
    const cleanIds = sanitizeMaterialIdArray(materialIds);

    if (seedAllPresets && seedAllPresets.length > 0) {
      const merged = mergeSavedMaterialPresets(seedAllPresets).map((p) =>
        p.id === presetId ? { id: p.id, materialIds: cleanIds } : { id: p.id, materialIds: p.materialIds }
      );
      return this.savePresetsBatch(merged);
    }

    const uid = auth.currentUser?.uid;
    const nowIso = new Date().toISOString();
    const docPath = `${COLLECTION_NAME}/${presetId}`;

    if (canWriteFirestore() && uid) {
      try {
        await setDoc(doc(db, COLLECTION_NAME, presetId), {
          id: presetId,
          materialIds: cleanIds,
          updatedAt: serverTimestamp(),
          updatedBy: uid.slice(0, 128),
        });
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        }
        throw err;
      }
    }

    const cached = readCache();
    const base = cached.hasSaved ? cached.presets : [];
    const merged = mergeSavedMaterialPresets([
      ...base.filter((p) => p.id !== presetId),
      {
        id: presetId,
        materialIds: cleanIds,
        updatedAt: nowIso,
        ...(uid ? { updatedBy: uid.slice(0, 128) } : {}),
      },
    ]);
    writeCache({ hasSaved: true, presets: merged });
    return merged;
  }

  async savePresetsBatch(
    entries: readonly { id: MaterialPresetId; materialIds: string[] }[]
  ): Promise<MaterialPreset[]> {
    const validEntries = entries.filter((e) => isMaterialPresetId(e.id));
    if (validEntries.length === 0) {
      return readCache().presets;
    }

    const uid = auth.currentUser?.uid;
    const nowIso = new Date().toISOString();

    if (canWriteFirestore() && uid) {
      try {
        const batch = writeBatch(db);
        for (const entry of validEntries) {
          const cleanIds = sanitizeMaterialIdArray(entry.materialIds);
          batch.set(doc(db, COLLECTION_NAME, entry.id), {
            id: entry.id,
            materialIds: cleanIds,
            updatedAt: serverTimestamp(),
            updatedBy: uid.slice(0, 128),
          });
        }
        await batch.commit();
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.WRITE, COLLECTION_NAME);
        }
        throw err;
      }
    }

    const cached = readCache();
    const nextMap = new Map<MaterialPresetId, MaterialPreset>(
      mergeSavedMaterialPresets(cached.presets).map((p) => [p.id, p])
    );
    for (const entry of validEntries) {
      nextMap.set(entry.id, {
        id: entry.id,
        materialIds: sanitizeMaterialIdArray(entry.materialIds),
        updatedAt: nowIso,
        ...(uid ? { updatedBy: uid.slice(0, 128) } : {}),
      });
    }
    const merged = MATERIAL_PRESET_IDS.map((id) => nextMap.get(id)!);
    writeCache({ hasSaved: true, presets: merged });
    return merged;
  }
}
