/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Material, Subject } from '../../domain/models/index.ts';
import { IMaterialRepository } from '../../domain/repositories/index.ts';
import { INITIAL_MATERIALS, INITIAL_SUBJECTS } from '../seedData.ts';

const STORAGE_KEY = 'tulips_materials';

function normalizeLegacyMaterial(raw: any): Material {
  const struct = raw?.structure && typeof raw.structure === 'object' ? raw.structure : undefined;
  const { structure: _dropped, ...rest } = raw || {};
  const cleaned: Material = {
    ...rest,
    ...(rest.materialCategory === undefined && struct?.materialCategory
      ? { materialCategory: struct.materialCategory }
      : {}),
    ...(rest.imageUrl === undefined && struct?.imageUrl ? { imageUrl: struct.imageUrl } : {}),
    ...(rest.isbn === undefined && struct?.isbn ? { isbn: struct.isbn } : {}),
    ...(rest.targetGrades === undefined && Array.isArray(struct?.targetGrades)
      ? { targetGrades: struct.targetGrades }
      : {}),
    ...(rest.targetTracks === undefined && Array.isArray(struct?.targetTracks)
      ? { targetTracks: struct.targetTracks }
      : {}),
    ...(rest.targetElectiveSubjects === undefined && Array.isArray(struct?.targetElectiveSubjects)
      ? { targetElectiveSubjects: struct.targetElectiveSubjects }
      : {}),
    ...(rest.createdByUserId === undefined && struct?.createdByUserId
      ? { createdByUserId: struct.createdByUserId }
      : {}),
    ...(rest.createdByRole === undefined && struct?.createdByRole
      ? { createdByRole: struct.createdByRole }
      : {}),
  };
  if (cleaned.imageUrl === '') delete cleaned.imageUrl;
  if (cleaned.isbn === '') delete cleaned.isbn;
  return cleaned;
}

export class LocalStorageMaterialRepository implements IMaterialRepository {
  private materials: Material[] = [];

  constructor() {
    this.init();
  }

  private init() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const seedMap = new Map(INITIAL_MATERIALS.map((m) => [m.id, m]));
          this.materials = parsed.map((entry: any) => {
            const m = normalizeLegacyMaterial(entry);
            const seed = seedMap.get(m.id);
            if (seed && m.targetGrades === undefined && seed.targetGrades) {
              return { ...m, targetGrades: seed.targetGrades };
            }
            return m;
          });
          return;
        }
      } catch (e) {
        console.error('Failed to parse materials from localStorage', e);
      }
    }
    this.materials = [...INITIAL_MATERIALS];
    this.save();
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.materials));
    } catch (e) {
      console.error('Failed to save materials to localStorage', e);
    }
  }

  async getSubjects(): Promise<Subject[]> {
    return [...INITIAL_SUBJECTS];
  }

  async getMaterials(subjectId?: string): Promise<Material[]> {
    if (subjectId) {
      return this.materials.filter((m) => m.subjectId === subjectId);
    }
    return [...this.materials];
  }

  async addMaterial(material: Omit<Material, 'id'>): Promise<Material> {
    const providedId = (material as Partial<Material>).id;
    const matId =
      providedId || `mat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const existingIdx = this.materials.findIndex((m) => m.id === matId);
    const newMaterial: Material = {
      ...material,
      id: matId,
    };
    if (existingIdx !== -1) {
      this.materials[existingIdx] = newMaterial;
    } else {
      this.materials.push(newMaterial);
    }
    this.save();
    return newMaterial;
  }

  async updateMaterial(id: string, updates: Partial<Omit<Material, 'id'>>): Promise<Material> {
    const index = this.materials.findIndex((m) => m.id === id);
    if (index === -1) {
      if (updates.name && updates.subjectId) {
        const upserted: Material = {
          id,
          name: updates.name,
          subjectId: updates.subjectId,
          ...updates,
        };
        this.materials.push(upserted);
        this.save();
        return upserted;
      }
      throw new Error(`Material not found with id: ${id}`);
    }
    const updated: Material = {
      ...this.materials[index],
      ...updates,
    };
    if (updates.imageUrl === '') delete updated.imageUrl;
    if (updates.isbn === '') delete updated.isbn;
    this.materials[index] = updated;
    this.save();
    return updated;
  }

  async deleteMaterial(id: string): Promise<boolean> {
    const prevLen = this.materials.length;
    this.materials = this.materials.filter((m) => m.id !== id);
    if (this.materials.length !== prevLen) {
      this.save();
      return true;
    }
    return false;
  }
}

