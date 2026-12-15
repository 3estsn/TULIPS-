/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ComprehensiveStatistics,
  Material,
  MaterialTargetTrack,
  RegularTestTask,
  StudentTask,
  StudentTrack,
  StudyRecord,
  Subject,
  User,
  UserRole,
  isFixedSystemAdminEmail,
} from '../../domain/models/index.ts';
import {
  IAuthRepository,
  IMaterialRepository,
  IStudentTaskRepository,
  IStudyRecordRepository,
  ITaskRepository,
} from '../../domain/repositories/index.ts';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleAuthProvider } from '../firebase.ts';
import { getSupabaseClient } from '../supabase.ts';
import {
  clearClientSessionUidCookie,
  getClientSessionUidCookie,
  setClientSessionUidCookie,
} from '../../utils/sessionCookie.ts';
import {
  INITIAL_MATERIALS,
  INITIAL_STUDENTS,
  INITIAL_STUDENT_TASKS,
  INITIAL_SUBJECTS,
  INITIAL_TASKS,
  INITIAL_TEACHER,
  INITIAL_SYSTEM,
  INITIAL_USER,
} from '../seedData.ts';
import {
  ConoHaAuthRepository,
  ConoHaMaterialRepository,
  ConoHaStudentTaskRepository,
  ConoHaStudyRecordRepository,
  ConoHaTaskRepository,
} from './ApiRepositories.ts';
import { calculateComprehensiveStatistics } from '../../utils/statisticsCalculator.ts';

// --- 学習記録 (Study Records) ---
export class SupabaseStudyRecordRepository implements IStudyRecordRepository {
  private fallback = new ConoHaStudyRecordRepository();

  async getRecordsByUser(userId: string): Promise<StudyRecord[]> {
    const recordsMap = new Map<string, StudyRecord>();

    // 1. ConoHa サーバーから取得
    try {
      const serverRecords = await this.fallback.getRecordsByUser(userId);
      for (const r of serverRecords) {
        if (r && r.id) recordsMap.set(r.id, r);
      }
    } catch {}

    // 2. Supabase から取得して統合
    const client = getSupabaseClient();
    if (client) {
      try {
        const { data, error } = await client
          .from('study_records')
          .select('*')
          .eq('user_id', userId)
          .order('date', { ascending: false });

        if (!error && data) {
          for (const raw of data) {
            const mapped = toStudyRecord(raw);
            recordsMap.set(mapped.id, mapped);
          }
        }
      } catch (err) {
        console.warn('[Supabase] getRecordsByUser error:', err);
      }
    }

    const all = Array.from(recordsMap.values());

    // サーバーとSupabase・ローカルストレージ間でIDが異なって二重化されたレコードを内容で名寄せ（同一ユーザー、日付、教材、学習時間、メモ、計測方法）
    const deduplicated: StudyRecord[] = [];
    const seenContent = new Set<string>();

    for (const r of all) {
      // 5分以内の重複作成かつ同一内容のものを名寄せ
      const contentKey = `${r.userId}|${r.date}|${r.materialId}|${r.durationMinutes}|${r.method}|${r.notes || ''}`;
      if (!seenContent.has(contentKey)) {
        seenContent.add(contentKey);
        deduplicated.push(r);
      }
    }

    deduplicated.sort((a, b) => (b.date === a.date ? (b.createdAt > a.createdAt ? 1 : -1) : b.date > a.date ? 1 : -1));
    return deduplicated;
  }

  async getRecordsByDateRange(userId: string, startDate: string, endDate: string): Promise<StudyRecord[]> {
    const all = await this.getRecordsByUser(userId);
    return all.filter((r) => r.date >= startDate && r.date <= endDate);
  }

  async getAllRecords(): Promise<StudyRecord[]> {
    const recordsMap = new Map<string, StudyRecord>();

    // 1. ConoHa サーバーから取得
    try {
      const serverRecords = await this.fallback.getAllRecords();
      for (const r of serverRecords) {
        if (r && r.id) recordsMap.set(r.id, r);
      }
    } catch {}

    // 2. Supabase から取得
    const client = getSupabaseClient();
    if (client) {
      try {
        const { data, error } = await client
          .from('study_records')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data) {
          for (const raw of data) {
            const mapped = toStudyRecord(raw);
            recordsMap.set(mapped.id, mapped);
          }
        }
      } catch (err) {
        console.warn('[Supabase] getAllRecords error:', err);
      }
    }

    const all = Array.from(recordsMap.values());
    const deduplicated: StudyRecord[] = [];
    const seenContent = new Set<string>();

    for (const r of all) {
      const contentKey = `${r.userId}|${r.date}|${r.materialId}|${r.durationMinutes}|${r.method}|${r.notes || ''}`;
      if (!seenContent.has(contentKey)) {
        seenContent.add(contentKey);
        deduplicated.push(r);
      }
    }

    deduplicated.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    return deduplicated;
  }

  async addRecord(record: Omit<StudyRecord, 'id' | 'createdAt'>): Promise<StudyRecord> {
    const id = `rec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = new Date().toISOString();
    let created: StudyRecord = { ...record, id, createdAt };

    // 1. ConoHa サーバーへの確実な送信（全クライアントへ即時SSEブロードキャスト発火）
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(created),
      });
      if (res.ok) {
        const saved = await res.json();
        if (saved?.id) created = saved;
      }
    } catch {}

    // 2. Supabase へ送信
    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('study_records').insert({
          id: created.id,
          user_id: created.userId,
          subject_id: created.subjectId,
          material_id: created.materialId,
          material_name: created.materialName,
          date: created.date,
          duration_minutes: created.durationMinutes,
          notes: created.notes || null,
          method: created.method || 'manual',
          created_at: created.createdAt,
        });
        if (error) {
          console.warn('[Supabase] Failed to insert record:', error);
        }
      } catch (err) {
        console.warn('[Supabase] insert record exception:', err);
      }
    }

    // 3. ローカル側にもフォールバック保存
    try {
      await this.fallback.addRecord(created);
    } catch {}

    // 4. 同一ブラウザの別タブおよび同アプリ内への即時イベント通知
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tulips:record_added', { detail: created }));
      try {
        const bc = new BroadcastChannel('tulips_sync');
        bc.postMessage({ type: 'record_added', record: created });
        bc.close();
      } catch {}
    }

    return created;
  }

  async deleteRecord(id: string): Promise<boolean> {
    try {
      await fetch(`/api/records/${id}`, { method: 'DELETE' });
    } catch {}

    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('study_records').delete().eq('id', id);
      } catch (err) {
        console.warn('[Supabase] delete record error:', err);
      }
    }
    return this.fallback.deleteRecord(id);
  }

  async calculateStatistics(userId: string, targetDate?: string): Promise<ComprehensiveStatistics> {
    const records = await this.getRecordsByUser(userId);
    return calculateComprehensiveStatistics(records, targetDate);
  }
}

// --- 定期テスト課題 (Regular Test Tasks) ---
export class SupabaseTaskRepository implements ITaskRepository {
  private fallback = new ConoHaTaskRepository();

  async getTasks(filter?: { grade?: number; classRoom?: string }): Promise<RegularTestTask[]> {
    const client = getSupabaseClient();
    if (!client) return this.fallback.getTasks(filter);

    try {
      let q = client.from('regular_test_tasks').select('*').order('created_at', { ascending: false });
      if (filter?.grade !== undefined) {
        q = q.eq('target_grade', filter.grade);
      }
      if (filter?.classRoom && filter.classRoom !== '全クラス') {
        q = q.or(`target_class.eq.全クラス,target_class.eq.${filter.classRoom}`);
      }

      const { data, error } = await q;
      if (error) throw error;
      if (data && data.length > 0) {
        return data.map(toRegularTestTask);
      } else {
        // テーブルが空なら初期シードを登録
        for (const t of INITIAL_TASKS) {
          try {
            await client.from('regular_test_tasks').upsert({
              id: t.id,
              teacher_id: t.teacherId,
              teacher_name: t.teacherName,
              title: t.title,
              subject_id: t.subjectId,
              target_grade: t.targetGrade,
              target_class: t.targetClass,
              scope: t.scope,
              deadline: t.deadline,
              notes: t.notes || null,
              material_ids: t.materialIds || [],
              created_at: t.createdAt,
            });
          } catch {}
        }
        return [...INITIAL_TASKS];
      }
    } catch (err) {
      console.warn('[Supabase] getTasks error, using fallback:', err);
    }
    return this.fallback.getTasks(filter);
  }

  async getTaskById(id: string): Promise<RegularTestTask | null> {
    const client = getSupabaseClient();
    if (!client) return this.fallback.getTaskById(id);

    try {
      const { data, error } = await client
        .from('regular_test_tasks')
        .select('*')
        .eq('id', id)
        .single();
      if (!error && data) return toRegularTestTask(data);
    } catch {}
    return this.fallback.getTaskById(id);
  }

  async addTask(task: Omit<RegularTestTask, 'id' | 'createdAt'>): Promise<RegularTestTask> {
    const id = `rtt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = new Date().toISOString();
    const created: RegularTestTask = { ...task, id, createdAt };

    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('regular_test_tasks').insert({
          id,
          teacher_id: task.teacherId,
          teacher_name: task.teacherName,
          title: task.title,
          subject_id: task.subjectId,
          target_grade: task.targetGrade,
          target_class: task.targetClass,
          scope: task.scope,
          deadline: task.deadline,
          notes: task.notes || null,
          material_ids: task.materialIds || [],
          created_at: createdAt,
        });
      } catch (err) {
        console.warn('[Supabase] addTask error:', err);
      }
    }

    try {
      await this.fallback.addTask(task);
    } catch {}
    return created;
  }

  async updateTask(
    id: string,
    updates: Partial<Omit<RegularTestTask, 'id' | 'createdAt'>>
  ): Promise<RegularTestTask> {
    const client = getSupabaseClient();
    if (client) {
      try {
        const payload: any = {};
        if (updates.title !== undefined) payload.title = updates.title;
        if (updates.subjectId !== undefined) payload.subject_id = updates.subjectId;
        if (updates.targetGrade !== undefined) payload.target_grade = updates.targetGrade;
        if (updates.targetClass !== undefined) payload.target_class = updates.targetClass;
        if (updates.scope !== undefined) payload.scope = updates.scope;
        if (updates.deadline !== undefined) payload.deadline = updates.deadline;
        if (updates.notes !== undefined) payload.notes = updates.notes;
        if (updates.materialIds !== undefined) payload.material_ids = updates.materialIds;

        await client.from('regular_test_tasks').update(payload).eq('id', id);
      } catch (err) {
        console.warn('[Supabase] updateTask error:', err);
      }
    }
    return this.fallback.updateTask(id, updates);
  }

  async deleteTask(id: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('regular_test_tasks').delete().eq('id', id);
      } catch (err) {
        console.warn('[Supabase] deleteTask error:', err);
      }
    }
    return this.fallback.deleteTask(id);
  }
}

// --- 生徒学習タスク (Student Tasks) ---
export class SupabaseStudentTaskRepository implements IStudentTaskRepository {
  private fallback = new ConoHaStudentTaskRepository();

  async getTasksByUser(userId: string): Promise<StudentTask[]> {
    const client = getSupabaseClient();
    if (!client) return this.fallback.getTasksByUser(userId);

    try {
      const { data, error } = await client
        .from('student_tasks')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data && data.length > 0) {
        return data.map(toStudentTask);
      } else {
        // 初回シード投入
        for (const st of INITIAL_STUDENT_TASKS) {
          if (st.userId === userId) {
            try {
              await client.from('student_tasks').upsert({
                id: st.id,
                user_id: st.userId,
                title: st.title,
                subject_id: st.subjectId,
                material_id: st.materialId,
                material_name: st.materialName,
                regular_test_task_id: st.regularTestTaskId || null,
                deadline: st.deadline,
                buffer_days: st.bufferDays,
                items: st.items,
                created_at: st.createdAt,
                updated_at: st.updatedAt,
              });
            } catch {}
          }
        }
        return INITIAL_STUDENT_TASKS.filter((st) => st.userId === userId);
      }
    } catch (err) {
      console.warn('[Supabase] getTasksByUser error, using fallback:', err);
    }
    return this.fallback.getTasksByUser(userId);
  }

  async getAllTasks(): Promise<StudentTask[]> {
    const tasksMap = new Map<string, StudentTask>();
    try {
      const serverTasks = await this.fallback.getAllTasks();
      for (const st of serverTasks) {
        if (st && st.id) tasksMap.set(st.id, st);
      }
    } catch {}

    const client = getSupabaseClient();
    if (client) {
      try {
        const { data, error } = await client
          .from('student_tasks')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) {
          for (const raw of data) {
            const mapped = toStudentTask(raw);
            tasksMap.set(mapped.id, mapped);
          }
        }
      } catch (err) {
        console.warn('[Supabase] getAllTasks error:', err);
      }
    }

    return Array.from(tasksMap.values());
  }

  async getTaskById(id: string): Promise<StudentTask | null> {
    const client = getSupabaseClient();
    if (!client) return this.fallback.getTaskById(id);

    try {
      const { data, error } = await client
        .from('student_tasks')
        .select('*')
        .eq('id', id)
        .single();
      if (!error && data) return toStudentTask(data);
    } catch {}
    return this.fallback.getTaskById(id);
  }

  async addTask(task: Omit<StudentTask, 'id' | 'createdAt' | 'updatedAt'>): Promise<StudentTask> {
    const id = `stask-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();
    const created: StudentTask = { ...task, id, createdAt: nowIso, updatedAt: nowIso };

    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('student_tasks').insert({
          id,
          user_id: task.userId,
          title: task.title,
          subject_id: task.subjectId,
          material_id: task.materialId,
          material_name: task.materialName,
          regular_test_task_id: task.regularTestTaskId || null,
          deadline: task.deadline,
          buffer_days: task.bufferDays,
          items: task.items,
          created_at: nowIso,
          updated_at: nowIso,
        });
      } catch (err) {
        console.warn('[Supabase] addTask error:', err);
      }
    }

    try {
      await this.fallback.addTask(task);
    } catch {}
    return created;
  }

  async updateTask(
    id: string,
    updates: Partial<Omit<StudentTask, 'id' | 'createdAt'>>
  ): Promise<StudentTask> {
    const nowIso = new Date().toISOString();
    const client = getSupabaseClient();
    if (client) {
      try {
        const payload: any = { updated_at: nowIso };
        if (updates.title !== undefined) payload.title = updates.title;
        if (updates.subjectId !== undefined) payload.subject_id = updates.subjectId;
        if (updates.materialId !== undefined) payload.material_id = updates.materialId;
        if (updates.materialName !== undefined) payload.material_name = updates.materialName;
        if (updates.deadline !== undefined) payload.deadline = updates.deadline;
        if (updates.bufferDays !== undefined) payload.buffer_days = updates.bufferDays;
        if (updates.items !== undefined) payload.items = updates.items;

        await client.from('student_tasks').update(payload).eq('id', id);
      } catch (err) {
        console.warn('[Supabase] updateTask error:', err);
      }
    }
    return this.fallback.updateTask(id, updates);
  }

  async toggleItemCompletion(
    taskId: string,
    itemId: string,
    isCompleted: boolean
  ): Promise<StudentTask> {
    const task = await this.getTaskById(taskId);
    if (!task) throw new Error('Task not found');

    const updatedItems = task.items.map((it) =>
      it.id === itemId
        ? {
            ...it,
            isCompleted,
            completedAt: isCompleted ? new Date().toISOString() : undefined,
          }
        : it
    );

    return this.updateTask(taskId, { items: updatedItems });
  }

  async deleteTask(id: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('student_tasks').delete().eq('id', id);
      } catch (err) {
        console.warn('[Supabase] deleteTask error:', err);
      }
    }
    return this.fallback.deleteTask(id);
  }
}

// --- 教材マスター (Materials) ---
export class SupabaseMaterialRepository implements IMaterialRepository {
  private fallback = new ConoHaMaterialRepository();

  async getSubjects(): Promise<Subject[]> {
    const client = getSupabaseClient();
    if (!client) return this.fallback.getSubjects();

    try {
      const { data, error } = await client.from('subjects').select('*');
      if (!error && data && data.length > 0) {
        return data as Subject[];
      } else if (client) {
        // 初期シード投入
        for (const s of INITIAL_SUBJECTS) {
          try {
            await client.from('subjects').upsert(s);
          } catch {}
        }
        return [...INITIAL_SUBJECTS];
      }
    } catch {}
    return this.fallback.getSubjects();
  }

  private hasSeededMaterials(): boolean {
    try {
      return localStorage.getItem('tulips_materials_seeded') === '1';
    } catch {
      return false;
    }
  }

  private markMaterialsSeeded(): void {
    try {
      localStorage.setItem('tulips_materials_seeded', '1');
    } catch {}
  }

  async getMaterials(subjectId?: string): Promise<Material[]> {
    const client = getSupabaseClient();
    if (!client) return this.fallback.getMaterials(subjectId);

    try {
      let q = client.from('materials').select('*');
      if (subjectId) q = q.eq('subject_id', subjectId);

      const { data, error } = await q;
      if (!error && Array.isArray(data)) {
        if (data.length > 0) {
          this.markMaterialsSeeded();
          return data.map(toMaterial);
        }
        if (subjectId || this.hasSeededMaterials()) {
          return [];
        }
        // 初回のみ初期シード投入（エラー時や削除後には再投入しない）
        for (const m of INITIAL_MATERIALS) {
          try {
            await client.from('materials').upsert({
              id: m.id,
              subject_id: m.subjectId,
              name: m.name,
              is_default: m.isDefault ?? false,
              structure: {
                ...(m.structure || { chapters: [] }),
                ...(m.materialCategory ? { materialCategory: m.materialCategory } : {}),
                ...(Array.isArray(m.targetGrades) ? { targetGrades: m.targetGrades } : {}),
                ...(Array.isArray(m.targetTracks) ? { targetTracks: m.targetTracks } : {}),
                ...(Array.isArray(m.targetElectiveSubjects)
                  ? { targetElectiveSubjects: m.targetElectiveSubjects }
                  : {}),
              },
            });
          } catch {}
        }
        this.markMaterialsSeeded();
        return [...INITIAL_MATERIALS];
      }
      if (error) {
        console.warn('[Supabase] getMaterials error:', error.message);
      }
    } catch (err) {
      console.warn('[Supabase] getMaterials error:', err);
    }
    return this.fallback.getMaterials(subjectId);
  }

  async addMaterial(material: Omit<Material, 'id'>): Promise<Material> {
    const id =
      (material as Partial<Material>).id ||
      `mat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const resolvedCategory = material.materialCategory || material.structure?.materialCategory;
    const resolvedTracks = Array.isArray(material.targetTracks)
      ? material.targetTracks
      : (material.structure as any)?.targetTracks;
    const resolvedElectives = Array.isArray(material.targetElectiveSubjects)
      ? material.targetElectiveSubjects
      : (material.structure as any)?.targetElectiveSubjects;
    const structureWithCategory = {
      ...(material.structure || { chapters: [] }),
      ...(resolvedCategory ? { materialCategory: resolvedCategory } : {}),
      ...(material.imageUrl ? { imageUrl: material.imageUrl } : {}),
      ...(material.isbn ? { isbn: material.isbn } : {}),
      ...(Array.isArray(material.targetGrades) ? { targetGrades: material.targetGrades } : {}),
      ...(Array.isArray(resolvedTracks) ? { targetTracks: resolvedTracks } : {}),
      ...(Array.isArray(resolvedElectives) ? { targetElectiveSubjects: resolvedElectives } : {}),
      ...(material.createdByUserId ? { createdByUserId: material.createdByUserId } : {}),
      ...(material.createdByRole ? { createdByRole: material.createdByRole } : {}),
    };
    const created: Material = {
      ...material,
      id,
      ...(resolvedCategory ? { materialCategory: resolvedCategory } : {}),
      ...(material.imageUrl ? { imageUrl: material.imageUrl } : { imageUrl: undefined }),
      ...(material.isbn ? { isbn: material.isbn } : { isbn: undefined }),
      ...(Array.isArray(material.targetGrades) ? { targetGrades: material.targetGrades } : {}),
      ...(Array.isArray(resolvedTracks) ? { targetTracks: resolvedTracks } : {}),
      ...(Array.isArray(resolvedElectives) ? { targetElectiveSubjects: resolvedElectives } : {}),
      ...(material.createdByUserId ? { createdByUserId: material.createdByUserId } : {}),
      ...(material.createdByRole ? { createdByRole: material.createdByRole } : {}),
      structure: structureWithCategory,
    };

    let supabaseSaved = false;
    let supabasePostgrestError: string | null = null;
    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('materials').upsert(
          {
            id,
            subject_id: material.subjectId,
            name: material.name,
            is_default: material.isDefault ?? false,
            structure: structureWithCategory,
          },
          { onConflict: 'id' }
        );
        if (error) {
          console.warn('[Supabase] addMaterial error:', error.message);
          if (error.code) {
            supabasePostgrestError = error.message;
          }
        } else {
          supabaseSaved = true;
          this.markMaterialsSeeded();
        }
      } catch (err) {
        console.warn('[Supabase] addMaterial error:', err);
      }
    }

    if (supabasePostgrestError) {
      throw new Error(`教材の保存に失敗しました: ${supabasePostgrestError}`);
    }

    let fallbackSaved = false;
    try {
      await this.fallback.addMaterial(created);
      fallbackSaved = true;
    } catch (err) {
      console.warn('[Fallback] addMaterial error:', err);
    }

    if (!supabaseSaved && !fallbackSaved) {
      throw new Error('教材の保存に失敗しました。通信状況をご確認ください。');
    }
    return created;
  }

  async updateMaterial(id: string, updates: Partial<Omit<Material, 'id'>>): Promise<Material> {
    const hasMetaOrStructure =
      updates.structure !== undefined ||
      updates.materialCategory !== undefined ||
      updates.imageUrl !== undefined ||
      updates.isbn !== undefined ||
      updates.targetGrades !== undefined ||
      updates.targetTracks !== undefined ||
      updates.targetElectiveSubjects !== undefined ||
      updates.createdByUserId !== undefined ||
      updates.createdByRole !== undefined;

    const client = getSupabaseClient();
    let existingStructure: Record<string, any> | undefined;
    if (hasMetaOrStructure && updates.structure === undefined && client) {
      try {
        const { data } = await client.from('materials').select('structure').eq('id', id).single();
        if (data?.structure && typeof data.structure === 'object') {
          existingStructure = data.structure as Record<string, any>;
        }
      } catch {}
    }

    let mergedStructure: Material['structure'] | undefined;
    if (hasMetaOrStructure) {
      const structObj: Record<string, any> = {
        ...(updates.structure || existingStructure || { chapters: [] }),
      };
      if (updates.materialCategory !== undefined) {
        if (updates.materialCategory) structObj.materialCategory = updates.materialCategory;
        else delete structObj.materialCategory;
      }
      if (updates.imageUrl !== undefined) {
        if (updates.imageUrl) structObj.imageUrl = updates.imageUrl;
        else delete structObj.imageUrl;
      }
      if (updates.isbn !== undefined) {
        if (updates.isbn) structObj.isbn = updates.isbn;
        else delete structObj.isbn;
      }
      if (updates.targetGrades !== undefined) {
        if (Array.isArray(updates.targetGrades)) structObj.targetGrades = updates.targetGrades;
        else delete structObj.targetGrades;
      }
      if (updates.targetTracks !== undefined) {
        if (Array.isArray(updates.targetTracks)) structObj.targetTracks = updates.targetTracks;
        else delete structObj.targetTracks;
      }
      if (updates.targetElectiveSubjects !== undefined) {
        if (Array.isArray(updates.targetElectiveSubjects)) {
          structObj.targetElectiveSubjects = updates.targetElectiveSubjects;
        } else {
          delete structObj.targetElectiveSubjects;
        }
      }
      if (updates.createdByUserId !== undefined) {
        if (updates.createdByUserId) structObj.createdByUserId = updates.createdByUserId;
        else delete structObj.createdByUserId;
      }
      if (updates.createdByRole !== undefined) {
        if (updates.createdByRole) structObj.createdByRole = updates.createdByRole;
        else delete structObj.createdByRole;
      }
      mergedStructure = structObj as Material['structure'];
    }

    if (client) {
      try {
        const payload: any = {};
        if (updates.name !== undefined) payload.name = updates.name;
        if (updates.subjectId !== undefined) payload.subject_id = updates.subjectId;
        if (updates.isDefault !== undefined) payload.is_default = updates.isDefault;
        if (mergedStructure !== undefined) payload.structure = mergedStructure;

        const { error } = await client.from('materials').update(payload).eq('id', id);
        if (error) {
          console.warn('[Supabase] updateMaterial error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] updateMaterial error:', err);
      }
    }
    const updated = await this.fallback.updateMaterial(
      id,
      mergedStructure ? { ...updates, structure: mergedStructure } : updates
    );
    const updatedStruct = updated.structure as
      | (Material['structure'] & {
          imageUrl?: string;
          isbn?: string;
          targetGrades?: number[];
          targetTracks?: MaterialTargetTrack[];
          targetElectiveSubjects?: string[];
          createdByUserId?: string;
          createdByRole?: UserRole;
        })
      | undefined;
    return {
      ...updated,
      materialCategory:
        updated.materialCategory || updated.structure?.materialCategory,
      imageUrl:
        updates.imageUrl === '' ? undefined : updated.imageUrl || updatedStruct?.imageUrl || undefined,
      isbn: updates.isbn === '' ? undefined : updated.isbn || updatedStruct?.isbn || undefined,
      targetGrades: updated.targetGrades ?? updatedStruct?.targetGrades,
      targetTracks: updated.targetTracks ?? updatedStruct?.targetTracks,
      targetElectiveSubjects:
        updated.targetElectiveSubjects ?? updatedStruct?.targetElectiveSubjects,
      createdByUserId: updated.createdByUserId || updatedStruct?.createdByUserId,
      createdByRole: updated.createdByRole || updatedStruct?.createdByRole,
    };
  }

  async deleteMaterial(id: string): Promise<boolean> {
    let deletedInSupabase = false;
    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('materials').delete().eq('id', id);
        if (error) {
          console.warn('[Supabase] deleteMaterial error:', error.message);
          if (error.code) {
            return false;
          }
        } else {
          deletedInSupabase = true;
        }
      } catch (err) {
        console.warn('[Supabase] deleteMaterial error:', err);
      }
    }

    let deletedInFallback = false;
    try {
      deletedInFallback = await this.fallback.deleteMaterial(id);
    } catch (err) {
      console.warn('[Fallback] deleteMaterial error:', err);
    }

    return deletedInSupabase || deletedInFallback;
  }
}

// --- ユーザー & 認証 (Auth - Firebase Auth Google連携 + Cookieセッション + ConoHa/Firestore/Supabase同期) ---
function toFirestoreUserDoc(user: User): Record<string, any> {
  const payload: Record<string, any> = {
    id: String(user.id).slice(0, 128),
    name: String(user.name || '生徒').slice(0, 100),
    email: String(user.email || '').slice(0, 150),
    role: user.role,
  };
  if (user.authEmail !== undefined) payload.authEmail = String(user.authEmail).slice(0, 150);
  if ((user.role === 'student' || user.role === 'teacher') && typeof user.grade === 'number' && user.grade >= 1 && user.grade <= 3) {
    payload.grade = user.grade;
  }
  if (user.classRoom !== undefined && user.classRoom !== null) {
    payload.classRoom = String(user.classRoom).slice(0, 50);
  }
  if (user.role === 'student' && typeof user.studentNumber === 'number' && user.studentNumber >= 1 && user.studentNumber <= 100) {
    payload.studentNumber = user.studentNumber;
  }
  if (user.avatarUrl !== undefined && user.avatarUrl !== null) {
    payload.avatarUrl = String(user.avatarUrl).slice(0, 500);
  }
  if (user.isGoogleAccount !== undefined) payload.isGoogleAccount = Boolean(user.isGoogleAccount);
  if (user.profileInitialized !== undefined) payload.profileInitialized = Boolean(user.profileInitialized);
  if (typeof user.weeklyGoalMinutes === 'number' && user.weeklyGoalMinutes >= 0 && user.weeklyGoalMinutes <= 10080) {
    payload.weeklyGoalMinutes = user.weeklyGoalMinutes;
  }
  if (user.focusSubjectId !== undefined && user.focusSubjectId !== null) {
    payload.focusSubjectId = String(user.focusSubjectId).slice(0, 50);
  }
  if (user.track === 'humanities' || user.track === 'science' || user.track === 'undecided') {
    payload.track = user.track;
  }
  if (Array.isArray(user.electiveSubjects)) {
    payload.electiveSubjects = user.electiveSubjects
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return payload;
}

function waitForFirebaseAuthReady(timeoutMs = 1500): Promise<void> {
  return new Promise((resolve) => {
    if (auth.currentUser) {
      resolve();
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        unsubscribe();
        resolve();
      }
    }, timeoutMs);
    const unsubscribe = onAuthStateChanged(auth, () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        unsubscribe();
        resolve();
      }
    });
  });
}

export class SupabaseAuthRepository implements IAuthRepository {
  private localUser: User | null = null;
  private conohaAuth = new ConoHaAuthRepository();
  private authInitialized = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const isLoggedOut = localStorage.getItem('tulips_logged_out') === 'true';
      if (isLoggedOut) {
        this.localUser = null;
      } else {
        try {
          const raw = localStorage.getItem('tulips_current_user');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.id) {
              this.localUser = this.enforceSystemRole(parsed as User);
            }
          }
        } catch {}
      }
    }
  }

  private enforceSystemRole(user: User): User {
    if (isFixedSystemAdminEmail(user.authEmail) || isFixedSystemAdminEmail(user.email)) {
      return { ...user, role: 'system' };
    }
    return user;
  }

  private persistLocalSession(user: User | null): void {
    this.localUser = user;
    if (typeof window === 'undefined') return;
    try {
      if (user) {
        localStorage.removeItem('tulips_logged_out');
        localStorage.setItem('tulips_current_user', JSON.stringify(user));
        const roleKey =
          user.role === 'teacher'
            ? 'tulips_teacher_user'
            : user.role === 'system'
            ? 'tulips_system_user'
            : 'tulips_student_user';
        localStorage.setItem(roleKey, JSON.stringify(user));
        setClientSessionUidCookie(user.id);
      } else {
        localStorage.setItem('tulips_logged_out', 'true');
        localStorage.removeItem('tulips_current_user');
        localStorage.removeItem('tulips_teacher_user');
        localStorage.removeItem('tulips_student_user');
        localStorage.removeItem('tulips_system_user');
        clearClientSessionUidCookie();
      }
    } catch {}
  }

  private async syncUserToSupabase(user: User): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    const basePayload = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      grade: (user.role === 'student' || user.role === 'teacher') ? user.grade || null : null,
      class_room: user.classRoom || null,
      student_number: user.role === 'student' ? user.studentNumber || null : null,
      weekly_goal_minutes: user.weeklyGoalMinutes || 900,
      focus_subject_id: user.focusSubjectId || 'math',
    };
    const extendedPayload = {
      ...basePayload,
      track: user.track || 'undecided',
      elective_subjects: Array.isArray(user.electiveSubjects) ? user.electiveSubjects : [],
    };
    try {
      const { error } = await client.from('users').upsert(extendedPayload);
      if (
        error &&
        (error.code === 'PGRST204' ||
          error.code === '42703' ||
          error.message?.includes('track') ||
          error.message?.includes('elective_subjects'))
      ) {
        await client.from('users').upsert(basePayload);
      }
    } catch (err) {
      console.warn('[Supabase] syncUserToSupabase warning:', err);
    }
  }

  private async syncUserToFirestore(user: User, isAdminAction = false): Promise<void> {
    if (!auth.currentUser) return;
    if (!isAdminAction && auth.currentUser.uid !== user.id) return;

    try {
      const userRef = doc(db, 'users', user.id);
      const snap = await getDoc(userRef);
      const payload = toFirestoreUserDoc(user);

      if (!snap.exists()) {
        if (isAdminAction || user.role === 'student' || isFixedSystemAdminEmail(auth.currentUser.email)) {
          await setDoc(userRef, payload);
        }
      } else if (isAdminAction || isFixedSystemAdminEmail(auth.currentUser.email)) {
        const updatePayload = { ...payload };
        delete updatePayload.id;
        await updateDoc(userRef, updatePayload);
      } else if (snap.data()?.role === user.role) {
        const selfPayload: Record<string, any> = {};
        const selfKeys = [
          'name',
          'grade',
          'classRoom',
          'studentNumber',
          'avatarUrl',
          'isGoogleAccount',
          'profileInitialized',
          'weeklyGoalMinutes',
          'focusSubjectId',
          'track',
          'electiveSubjects',
        ];
        for (const k of selfKeys) {
          if (payload[k] !== undefined) selfPayload[k] = payload[k];
        }
        if (Object.keys(selfPayload).length > 0) {
          await updateDoc(userRef, selfPayload);
        }
      }
    } catch (err) {
      console.warn('[Firestore] syncUserToFirestore warning:', err);
    }
  }

  async getCurrentUser(): Promise<User | null> {
    if (typeof window !== 'undefined' && localStorage.getItem('tulips_logged_out') === 'true') {
      this.localUser = null;
      return null;
    }

    if (!this.authInitialized) {
      await waitForFirebaseAuthReady();
      this.authInitialized = true;
    }

    const fbUser = auth.currentUser;
    const cookieUid = getClientSessionUidCookie();
    const uidHint = fbUser?.uid || cookieUid || this.localUser?.id;

    // 1. ConoHa サーバーの署名済みCookieセッション / UID照会で最新プロファイルを取得
    try {
      const serverUser = await this.conohaAuth.getCurrentUser(uidHint || undefined);
      if (serverUser && serverUser.id) {
        const resolved = this.enforceSystemRole(serverUser);
        this.persistLocalSession(resolved);
        return { ...resolved };
      }
    } catch {}

    // 2. サーバーDB初期化直後等でサーバー未登録だがFirebase Authが生きている場合、FirestoreまたはGoogle情報でセッション再構築
    if (fbUser) {
      const fbAuthEmail = fbUser.email || '';
      const isFixedAdmin = isFixedSystemAdminEmail(fbAuthEmail);
      let candidateUser: User = {
        id: fbUser.uid,
        name: fbUser.displayName || (fbAuthEmail ? fbAuthEmail.split('@')[0] : '生徒'),
        email: fbAuthEmail,
        authEmail: fbAuthEmail,
        role: isFixedAdmin ? 'system' : 'student',
        grade: isFixedAdmin ? undefined : 2,
        classRoom: isFixedAdmin ? 'システム管理' : '1組',
        studentNumber: isFixedAdmin ? undefined : 1,
        avatarUrl: fbUser.photoURL || '',
        isGoogleAccount: true,
        profileInitialized: isFixedAdmin,
        weeklyGoalMinutes: 900,
        focusSubjectId: 'math',
      };

      try {
        const snap = await getDoc(doc(db, 'users', fbUser.uid));
        if (snap.exists()) {
          candidateUser = this.enforceSystemRole({ ...candidateUser, ...(snap.data() as Partial<User>), id: fbUser.uid });
        }
      } catch {}

      const sessionUser = await this.conohaAuth.createSession(candidateUser);
      const resolved = this.enforceSystemRole(sessionUser || candidateUser);
      this.persistLocalSession(resolved);
      return { ...resolved };
    }

    // 3. Cookieまたはローカルキャッシュに有効なセッションがある場合はSupabaseで確認
    const fallbackUid = cookieUid || this.localUser?.id;
    if (fallbackUid) {
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data } = await client.from('users').select('*').eq('id', fallbackUid).single();
          if (data) {
            const mapped = this.enforceSystemRole({
              ...this.localUser,
              ...toUser(data),
            });
            this.persistLocalSession(mapped);
            return { ...mapped };
          }
        } catch {}
      }
      if (this.localUser) {
        return { ...this.localUser };
      }
    }

    return null;
  }

  async loginWithGoogle(_intendedRole: UserRole = 'student'): Promise<User> {
    googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

    let fbUser;
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      fbUser = result.user;
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Googleログインのポップアップが閉じられました。もう一度お試しください。');
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('ブラウザによりポップアップがブロックされました。ポップアップを許可して再試行してください。');
      }
      if (code === 'auth/unauthorized-domain') {
        throw new Error('このドメインはFirebase認証で許可されていません。');
      }
      throw new Error(err?.message || 'Googleアカウントでのログインに失敗しました。');
    }

    const authEmail = (fbUser.email || '').trim();
    const isFixedAdmin = isFixedSystemAdminEmail(authEmail);
    const defaultName =
      (fbUser.displayName || '').trim() ||
      (authEmail ? authEmail.split('@')[0] : '') ||
      (isFixedAdmin ? 'システム管理者' : '生徒');

    // Firestore に既存の個人プロファイルがあれば初期値として参照（サーバー側台帳がある場合はそちらを優先）
    let firestoreProfile: Partial<User> | null = null;
    try {
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      if (snap.exists()) {
        firestoreProfile = snap.data() as Partial<User>;
      }
    } catch {}

    const initialPayload: Partial<User> = {
      id: fbUser.uid,
      name: firestoreProfile?.name || defaultName,
      email: firestoreProfile?.email || authEmail,
      authEmail,
      role: isFixedAdmin ? 'system' : firestoreProfile?.role || 'student',
      grade: isFixedAdmin ? undefined : firestoreProfile?.grade ?? 2,
      classRoom: isFixedAdmin ? 'システム管理' : firestoreProfile?.classRoom || '1組',
      studentNumber: isFixedAdmin ? undefined : firestoreProfile?.studentNumber ?? 1,
      avatarUrl: fbUser.photoURL || firestoreProfile?.avatarUrl || '',
      isGoogleAccount: true,
      profileInitialized: isFixedAdmin ? true : Boolean(firestoreProfile?.profileInitialized ?? false),
      weeklyGoalMinutes: firestoreProfile?.weeklyGoalMinutes || 900,
      focusSubjectId: firestoreProfile?.focusSubjectId || 'math',
      ...(firestoreProfile?.track ? { track: firestoreProfile.track } : {}),
      ...(Array.isArray(firestoreProfile?.electiveSubjects)
        ? { electiveSubjects: firestoreProfile.electiveSubjects }
        : {}),
    };

    // サーバーセッション作成 & Cookie 発行（既存ユーザーの場合は管理者が変更したロール/表示名/メアドを保持）
    const sessionUser = await this.conohaAuth.createSession(initialPayload);
    const resolved = this.enforceSystemRole(
      sessionUser || {
        ...(initialPayload as User),
        id: fbUser.uid,
        name: initialPayload.name || defaultName,
        email: initialPayload.email || authEmail,
        role: isFixedAdmin ? 'system' : initialPayload.role || 'student',
      }
    );

    this.persistLocalSession(resolved);
    await Promise.all([
      this.syncUserToSupabase(resolved),
      this.syncUserToFirestore(resolved, isFixedAdmin),
    ]);

    return { ...resolved };
  }

  async logout(): Promise<void> {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('[Firebase] SignOut error:', e);
    }
    try {
      await this.conohaAuth.logout();
    } catch {}
    this.persistLocalSession(null);
  }

  async switchRole(role: UserRole): Promise<User> {
    if (this.localUser && isFixedSystemAdminEmail(this.localUser.authEmail || this.localUser.email)) {
      const updated = { ...this.localUser, role: 'system' as UserRole };
      this.persistLocalSession(updated);
      return { ...updated };
    }
    if (this.localUser) {
      return { ...this.localUser };
    }
    const base = role === 'teacher' ? INITIAL_TEACHER : role === 'system' ? INITIAL_SYSTEM : INITIAL_USER;
    const fallbackUser = { ...base, role };
    this.persistLocalSession(fallbackUser);
    return { ...fallbackUser };
  }

  async updateProfile(updates: Partial<Omit<User, 'id' | 'email'>>): Promise<User> {
    if (!this.localUser) {
      throw new Error('ログインセッションが見つかりません。再度ログインしてください。');
    }

    const merged = this.enforceSystemRole({
      ...this.localUser,
      ...updates,
      id: this.localUser.id,
      role: this.localUser.role, // 本人設定画面からの自己ロール昇格を禁止
    });

    this.persistLocalSession(merged);

    try {
      const serverUpdated = await this.conohaAuth.updateProfile({
        ...updates,
        userId: merged.id,
      });
      if (serverUpdated && serverUpdated.id) {
        const reconciled = this.enforceSystemRole({ ...merged, ...serverUpdated });
        this.persistLocalSession(reconciled);
      }
    } catch {}

    const finalUser = this.localUser || merged;
    await Promise.all([
      this.syncUserToSupabase(finalUser),
      this.syncUserToFirestore(finalUser, isFixedSystemAdminEmail(finalUser.authEmail || finalUser.email)),
    ]);

    return { ...finalUser };
  }

  async getStudentsList(): Promise<User[]> {
    const DEMO_IDS = new Set(['student-002', 'student-003', 'student-004', 'student-005', 'student-006']);
    const DEMO_NAMES = new Set(['田中 陽翔', '伊藤 葵', '渡辺 蓮', '小林 結衣', '高橋 湊']);
    const isRealStudent = (u: User) =>
      u.role === 'student' && !DEMO_IDS.has(u.id) && !DEMO_NAMES.has(u.name);

    const mergedMap = new Map<string, User>();

    try {
      const serverStudents = await this.conohaAuth.getStudentsList();
      for (const s of serverStudents) {
        if (isRealStudent(s)) mergedMap.set(s.id, s);
      }
    } catch {}

    const client = getSupabaseClient();
    if (client) {
      try {
        const { data, error } = await client.from('users').select('*').eq('role', 'student');
        if (!error && data) {
          for (const row of data) {
            const mapped = toUser(row);
            if (!isRealStudent(mapped)) continue;
            const existing = mergedMap.get(mapped.id);
            if (!existing) {
              mergedMap.set(mapped.id, mapped);
            }
          }
        }
      } catch {}
    }

    return Array.from(mergedMap.values());
  }

  async getAllUsers(): Promise<User[]> {
    const DEMO_IDS = new Set(['student-002', 'student-003', 'student-004', 'student-005', 'student-006']);
    const DEMO_NAMES = new Set(['田中 陽翔', '伊藤 葵', '渡辺 蓮', '小林 結衣', '高橋 湊']);
    const mergedMap = new Map<string, User>();

    try {
      const serverUsers = await this.conohaAuth.getAllUsers();
      for (const u of serverUsers) {
        if (!u?.id || DEMO_IDS.has(u.id) || DEMO_NAMES.has(u.name)) continue;
        mergedMap.set(u.id, this.enforceSystemRole(u));
      }
    } catch {}

    const client = getSupabaseClient();
    if (client) {
      try {
        const { data, error } = await client.from('users').select('*').order('name');
        if (!error && data) {
          for (const row of data) {
            const mapped = this.enforceSystemRole(toUser(row));
            if (DEMO_IDS.has(mapped.id) || DEMO_NAMES.has(mapped.name)) continue;
            if (!mergedMap.has(mapped.id)) {
              mergedMap.set(mapped.id, mapped);
            }
          }
        }
      } catch (err) {
        console.warn('[Supabase] getAllUsers error:', err);
      }
    }

    if (mergedMap.size === 0 && this.localUser) {
      mergedMap.set(this.localUser.id, this.localUser);
    }

    const roleOrder: Record<UserRole, number> = { system: 0, teacher: 1, student: 2 };
    return Array.from(mergedMap.values()).sort((a, b) => {
      const diff = (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9);
      if (diff !== 0) return diff;
      return (a.name || '').localeCompare(b.name || '', 'ja');
    });
  }

  async updateAnyUser(userId: string, updates: Partial<User>): Promise<User> {
    let resultUser: User | null = null;
    try {
      resultUser = await this.conohaAuth.updateAnyUser(userId, updates);
    } catch {}

    const mergedUser = this.enforceSystemRole({
      ...(resultUser || {}),
      ...updates,
      id: userId,
      name: (updates.name ?? resultUser?.name ?? 'ユーザー').trim(),
      email: (updates.email ?? resultUser?.email ?? '').trim(),
      role: (updates.role ?? resultUser?.role ?? 'student') as UserRole,
    } as User);

    await Promise.all([
      this.syncUserToSupabase(mergedUser),
      this.syncUserToFirestore(mergedUser, true),
    ]);

    if (this.localUser && this.localUser.id === userId) {
      this.persistLocalSession({ ...this.localUser, ...mergedUser });
    }

    return mergedUser;
  }

  async deleteUser(userId: string): Promise<boolean> {
    const ok = await this.conohaAuth.deleteUser(userId);
    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('users').delete().eq('id', userId);
      } catch (err) {
        console.warn('[Supabase] deleteUser error:', err);
      }
    }
    return ok;
  }
}

// --- マッピングヘルパー ---
function toStudyRecord(row: any): StudyRecord {
  return {
    id: row.id,
    userId: row.user_id,
    subjectId: row.subject_id,
    materialId: row.material_id,
    materialName: row.material_name,
    date: row.date,
    durationMinutes: Number(row.duration_minutes) || 0,
    notes: row.notes || undefined,
    method: row.method || 'manual',
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function toRegularTestTask(row: any): RegularTestTask {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    teacherName: row.teacher_name,
    title: row.title,
    subjectId: row.subject_id,
    targetGrade: Number(row.target_grade) || 2,
    targetClass: row.target_class || '全クラス',
    scope: row.scope || '',
    deadline: row.deadline || '',
    notes: row.notes || undefined,
    materialIds: Array.isArray(row.material_ids) ? row.material_ids : [],
    targetScopes: Array.isArray(row.target_scopes) ? row.target_scopes : undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function toStudentTask(row: any): StudentTask {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    subjectId: row.subject_id,
    materialId: row.material_id,
    materialName: row.material_name,
    regularTestTaskId: row.regular_test_task_id || undefined,
    deadline: row.deadline,
    bufferDays: Number(row.buffer_days) ?? 1,
    items: Array.isArray(row.items) ? row.items : [],
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function toMaterial(row: any): Material {
  const struct = row.structure as Record<string, any> | undefined;
  const seedFallback = INITIAL_MATERIALS.find((m) => m.id === row.id);
  const rawGrades = row.target_grades ?? struct?.targetGrades;
  const parsedGrades = Array.isArray(rawGrades)
    ? rawGrades.map((n: any) => Number(n)).filter((n: number) => n >= 1 && n <= 3)
    : seedFallback?.targetGrades;
  const rawTracks = row.target_tracks ?? struct?.targetTracks;
  const parsedTracks = Array.isArray(rawTracks)
    ? rawTracks.filter((t: any): t is MaterialTargetTrack => t === 'humanities' || t === 'science')
    : seedFallback?.targetTracks;
  const rawElectives = row.target_elective_subjects ?? struct?.targetElectiveSubjects;
  const parsedElectives = Array.isArray(rawElectives)
    ? rawElectives.map((s: any) => String(s).trim()).filter(Boolean)
    : seedFallback?.targetElectiveSubjects;
  return {
    id: row.id,
    subjectId: row.subject_id,
    name: row.name,
    isDefault: Boolean(row.is_default),
    materialCategory: row.material_category || struct?.materialCategory || undefined,
    imageUrl: row.image_url || struct?.imageUrl || undefined,
    isbn: row.isbn || struct?.isbn || undefined,
    targetGrades: parsedGrades,
    targetTracks: parsedTracks,
    targetElectiveSubjects: parsedElectives,
    createdByUserId: row.created_by_user_id || struct?.createdByUserId || undefined,
    createdByRole: row.created_by_role || struct?.createdByRole || undefined,
    structure: row.structure || undefined,
  };
}

function toUser(row: any): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email || '',
    authEmail: row.auth_email || row.email || undefined,
    role: row.role as UserRole,
    grade: row.grade ? Number(row.grade) : undefined,
    classRoom: row.class_room || undefined,
    studentNumber: row.student_number ? Number(row.student_number) : undefined,
    avatarUrl: row.avatar_url || undefined,
    isGoogleAccount: row.is_google_account !== undefined ? Boolean(row.is_google_account) : undefined,
    profileInitialized: row.profile_initialized !== undefined ? Boolean(row.profile_initialized) : undefined,
    weeklyGoalMinutes: Number(row.weekly_goal_minutes) || 900,
    focusSubjectId: row.focus_subject_id || 'math',
    track:
      row.track === 'humanities' || row.track === 'science' || row.track === 'undecided'
        ? (row.track as StudentTrack)
        : undefined,
    electiveSubjects: Array.isArray(row.elective_subjects)
      ? row.elective_subjects.map((s: any) => String(s))
      : undefined,
  };
}
