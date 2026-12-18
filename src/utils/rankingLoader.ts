/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { User } from '../domain/models/index.ts';
import { getApiBaseUrl } from '../infrastructure/repositories/ApiRepositories.ts';
import { LocalStorageStudyRecordRepository } from '../infrastructure/repositories/LocalStorageStudyRecordRepository.ts';
import { getSupabaseClient } from '../infrastructure/supabase.ts';
import {
  DEMO_STUDENT_IDS,
  DEMO_STUDENT_NAMES,
  FiscalYearRange,
  RankRecordInput,
  RankStudentInput,
  RankingEntry,
  UserRankSummary,
  buildRankingEntries,
  buildUserRankSummary,
  calculateUserRank,
  deduplicateRankRecords,
  getFiscalYearRange,
  isSafeAvatarUrl,
} from './rankCalculator.ts';

export interface RankingSnapshot {
  range: FiscalYearRange;
  entries: RankingEntry[];
  selfSummary: UserRankSummary;
  selfPosition: number | null;
  isIncludedInLeaderboard: boolean;
}

interface ServerRankingPayload {
  fiscalYear: number;
  startDate: string;
  endDate: string;
  students?: RankStudentInput[];
  records?: RankRecordInput[];
  selfRecords?: RankRecordInput[];
}

const SUPABASE_PAGE_SIZE = 1000;
const SUPABASE_MAX_PAGES = 20;

function isRealStudentBasic(id: string, name: string): boolean {
  if (!id) return false;
  if (DEMO_STUDENT_IDS.has(id)) return false;
  if (DEMO_STUDENT_NAMES.has(name)) return false;
  return true;
}

function normalizeGrade(value: unknown): number | undefined {
  const num = Number(value);
  if (Number.isInteger(num) && num >= 1 && num <= 3) return num;
  return undefined;
}

function normalizeMinutes(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
}

async function fetchServerRanking(fiscalYear: number): Promise<ServerRankingPayload | null> {
  try {
    const apiBase = getApiBaseUrl();
    const res = await fetch(`${apiBase}/ranking?fiscalYear=${encodeURIComponent(String(fiscalYear))}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ServerRankingPayload;
    if (!data || typeof data.fiscalYear !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

async function fetchSupabaseStudentsNarrow(): Promise<{ ok: boolean; students: RankStudentInput[] }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, students: [] };

  try {
    let rows: Record<string, unknown>[] | null = null;
    let queryError: unknown = null;

    const withAvatar = await client
      .from('users')
      .select('id, name, grade, class_room, avatar_url')
      .eq('role', 'student');

    if (!withAvatar.error && Array.isArray(withAvatar.data)) {
      rows = withAvatar.data as Record<string, unknown>[];
    } else {
      queryError = withAvatar.error;
      const withoutAvatar = await client
        .from('users')
        .select('id, name, grade, class_room')
        .eq('role', 'student');
      if (!withoutAvatar.error && Array.isArray(withoutAvatar.data)) {
        rows = withoutAvatar.data as Record<string, unknown>[];
        queryError = null;
      }
    }

    if (queryError || !rows) {
      return { ok: false, students: [] };
    }

    const students: RankStudentInput[] = [];
    for (const row of rows) {
      const id = typeof row.id === 'string' ? row.id : '';
      const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : '生徒';
      if (!isRealStudentBasic(id, name)) continue;
      const rawAvatar = typeof row.avatar_url === 'string' ? row.avatar_url : undefined;
      students.push({
        id,
        name,
        grade: normalizeGrade(row.grade),
        classRoom: typeof row.class_room === 'string' && row.class_room.trim() ? row.class_room.trim() : undefined,
        avatarUrl: isSafeAvatarUrl(rawAvatar) ? rawAvatar.trim() : undefined,
      });
    }
    return { ok: true, students };
  } catch {
    return { ok: false, students: [] };
  }
}

async function fetchSupabaseRecordsNarrow(
  range: FiscalYearRange
): Promise<{ ok: boolean; records: RankRecordInput[] }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, records: [] };

  try {
    const collected: RankRecordInput[] = [];
    for (let page = 0; page < SUPABASE_MAX_PAGES; page++) {
      const from = page * SUPABASE_PAGE_SIZE;
      const to = from + SUPABASE_PAGE_SIZE - 1;
      const { data, error } = await client
        .from('study_records')
        .select('id, user_id, date, duration_minutes, created_at')
        .gte('date', range.startDate)
        .lte('date', range.endDate)
        .order('created_at', { ascending: true })
        .range(from, to);

      if (error || !Array.isArray(data)) {
        return { ok: page > 0, records: collected };
      }

      for (const row of data as Record<string, unknown>[]) {
        const id = typeof row.id === 'string' ? row.id : '';
        const userId = typeof row.user_id === 'string' ? row.user_id : '';
        const date = typeof row.date === 'string' ? row.date.trim().slice(0, 10) : '';
        if (!id || !userId || !date) continue;
        collected.push({
          id,
          userId,
          date,
          durationMinutes: normalizeMinutes(row.duration_minutes),
          createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
        });
      }

      if (data.length < SUPABASE_PAGE_SIZE) {
        break;
      }
    }
    return { ok: true, records: collected };
  } catch {
    return { ok: false, records: [] };
  }
}

/**
 * ランキング画面に必要な最小限のフィールドのみを取得し、
 * ConoHaサーバー・Supabase・（完全オフライン時の）ローカル記録を統合して順位を算出する。
 * メールアドレス・出席番号・学習メモ等の私的情報は一切読み込まない。
 */
export async function loadRankingSnapshot(
  currentUser: User | null,
  currentJstDate?: string
): Promise<RankingSnapshot> {
  const range = getFiscalYearRange(currentJstDate);

  const [serverPayload, sbStudentsRes, sbRecordsRes] = await Promise.all([
    fetchServerRanking(range.fiscalYear),
    fetchSupabaseStudentsNarrow(),
    fetchSupabaseRecordsNarrow(range),
  ]);

  const studentMap = new Map<string, RankStudentInput>();

  if (serverPayload?.students) {
    for (const s of serverPayload.students) {
      if (!s || !isRealStudentBasic(s.id, s.name)) continue;
      studentMap.set(s.id, {
        id: s.id,
        name: s.name || '生徒',
        grade: normalizeGrade(s.grade),
        classRoom: s.classRoom || undefined,
        avatarUrl: isSafeAvatarUrl(s.avatarUrl) ? s.avatarUrl.trim() : undefined,
      });
    }
  }

  for (const s of sbStudentsRes.students) {
    const existing = studentMap.get(s.id);
    if (!existing) {
      studentMap.set(s.id, s);
    } else {
      studentMap.set(s.id, {
        ...existing,
        name: existing.name || s.name,
        grade: existing.grade ?? s.grade,
        classRoom: existing.classRoom || s.classRoom,
        avatarUrl: existing.avatarUrl || s.avatarUrl,
      });
    }
  }

  // ログイン中の生徒は未同期・0件でも必ず本人最新情報で一覧に含める
  if (currentUser?.role === 'student' && currentUser.id) {
    const existing = studentMap.get(currentUser.id);
    studentMap.set(currentUser.id, {
      id: currentUser.id,
      name: currentUser.name || existing?.name || '生徒',
      grade: normalizeGrade(currentUser.grade) ?? existing?.grade,
      classRoom: currentUser.classRoom || existing?.classRoom || undefined,
      avatarUrl: isSafeAvatarUrl(currentUser.avatarUrl)
        ? currentUser.avatarUrl.trim()
        : existing?.avatarUrl,
    });
  }

  const rawRecords: RankRecordInput[] = [];
  if (serverPayload?.records) {
    rawRecords.push(...serverPayload.records);
  }
  if (sbRecordsRes.records.length > 0) {
    rawRecords.push(...sbRecordsRes.records);
  }

  const serverOk = serverPayload !== null;
  const supabaseOk = sbRecordsRes.ok;

  // サーバー・Supabaseの両方に接続できないオフライン時のみ、ローカル保存された本人の記録を参照
  // （オンライン時に削除済みレコードが古いローカルキャッシュから復活するのを防ぐ）
  if (!serverOk && !supabaseOk && currentUser?.id) {
    try {
      const localRepo = new LocalStorageStudyRecordRepository();
      const localRecords = await localRepo.getRecordsByDateRange(
        currentUser.id,
        range.startDate,
        range.endDate
      );
      for (const r of localRecords) {
        if (!r || !r.id || r.userId !== currentUser.id) continue;
        rawRecords.push({
          id: r.id,
          userId: r.userId,
          date: r.date,
          durationMinutes: normalizeMinutes(r.durationMinutes),
          createdAt: r.createdAt,
        });
      }
    } catch {}
  }

  // 未記入ダミー student-001 は本人かつ記録ありでなければ除外
  const recordUserIds = new Set(rawRecords.map((r) => r.userId));
  const dummy = studentMap.get('student-001');
  if (
    dummy &&
    dummy.name === '生徒' &&
    currentUser?.id !== 'student-001' &&
    !recordUserIds.has('student-001')
  ) {
    studentMap.delete('student-001');
  }

  const students = Array.from(studentMap.values());
  const validStudentIds = new Set(students.map((s) => s.id));
  const studentRecords = rawRecords.filter((r) => validStudentIds.has(r.userId));

  const entries = buildRankingEntries(students, studentRecords, range);

  if (!currentUser) {
    return {
      range,
      entries,
      selfSummary: buildUserRankSummary(0, 0),
      selfPosition: null,
      isIncludedInLeaderboard: false,
    };
  }

  const selfEntry = entries.find((e) => e.userId === currentUser.id);
  if (selfEntry) {
    return {
      range,
      entries,
      selfSummary: selfEntry,
      selfPosition: selfEntry.position,
      isIncludedInLeaderboard: true,
    };
  }

  // 管理者アカウント等で生徒画面を確認している場合は本人の記録のみから段位を算出（順位表には含めない）
  const ownRecords: RankRecordInput[] = [];
  if (serverPayload?.selfRecords) {
    ownRecords.push(...serverPayload.selfRecords);
  }
  for (const r of rawRecords) {
    if (r.userId === currentUser.id) {
      ownRecords.push(r);
    }
  }
  const dedupedOwn = deduplicateRankRecords(ownRecords);
  return {
    range,
    entries,
    selfSummary: calculateUserRank(dedupedOwn, range),
    selfPosition: null,
    isIncludedInLeaderboard: false,
  };
}
