/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { JST_OFFSET_MS, getJstTodayIso, parseIsoDateParts } from './jstDate.ts';

export type RankTierGroup = 'novice' | 'kyu' | 'dan' | 'master';

export interface RankTier {
  id: string;
  order: number;
  name: string;
  /** 段位ボーナス倍率（例: 1, 1.1, 3.5, 50） */
  bonus: number;
  /** 浮動小数点誤差を避けるための10倍整数値（例: 10, 11, 35, 500） */
  bonusTenths: number;
  /** 累計勉強時間の目安（時間） */
  minHours: number;
  /** 到達に必要な累計ポイント */
  minPoints: number;
  group: RankTierGroup;
}

/**
 * 23段階の段位テーブル（昇順: 原点 -> 刻励位）
 * 1期（4月1日〜翌年3月31日）ごとにリセットされる。
 */
export const RANK_TIERS: readonly RankTier[] = [
  { id: 'genten', order: 0, name: '原点', bonus: 1, bonusTenths: 10, minHours: 0, minPoints: 0, group: 'novice' },
  { id: 'shoshi', order: 1, name: '初志', bonus: 1, bonusTenths: 10, minHours: 10, minPoints: 600, group: 'novice' },
  { id: 'kyu_10', order: 2, name: '十級', bonus: 1, bonusTenths: 10, minHours: 20, minPoints: 1200, group: 'kyu' },
  { id: 'kyu_9', order: 3, name: '九級', bonus: 1.1, bonusTenths: 11, minHours: 40, minPoints: 2400, group: 'kyu' },
  { id: 'kyu_8', order: 4, name: '八級', bonus: 1.3, bonusTenths: 13, minHours: 80, minPoints: 5040, group: 'kyu' },
  { id: 'kyu_7', order: 5, name: '七級', bonus: 1.5, bonusTenths: 15, minHours: 120, minPoints: 8160, group: 'kyu' },
  { id: 'kyu_6', order: 6, name: '六級', bonus: 1.7, bonusTenths: 17, minHours: 180, minPoints: 13560, group: 'kyu' },
  { id: 'kyu_5', order: 7, name: '五級', bonus: 2, bonusTenths: 20, minHours: 240, minPoints: 19680, group: 'kyu' },
  { id: 'kyu_4', order: 8, name: '四級', bonus: 2.5, bonusTenths: 25, minHours: 300, minPoints: 26880, group: 'kyu' },
  { id: 'kyu_3', order: 9, name: '三級', bonus: 3, bonusTenths: 30, minHours: 380, minPoints: 38880, group: 'kyu' },
  { id: 'kyu_2', order: 10, name: '二級', bonus: 3.5, bonusTenths: 35, minHours: 480, minPoints: 56880, group: 'kyu' },
  { id: 'kyu_1', order: 11, name: '一級', bonus: 4, bonusTenths: 40, minHours: 560, minPoints: 73680, group: 'kyu' },
  { id: 'dan_1', order: 12, name: '初段', bonus: 5, bonusTenths: 50, minHours: 660, minPoints: 97680, group: 'dan' },
  { id: 'dan_2', order: 13, name: '二段', bonus: 6, bonusTenths: 60, minHours: 760, minPoints: 127680, group: 'dan' },
  { id: 'dan_3', order: 14, name: '三段', bonus: 7, bonusTenths: 70, minHours: 860, minPoints: 163680, group: 'dan' },
  { id: 'dan_4', order: 15, name: '四段', bonus: 8, bonusTenths: 80, minHours: 980, minPoints: 214080, group: 'dan' },
  { id: 'dan_5', order: 16, name: '五段', bonus: 9, bonusTenths: 90, minHours: 1100, minPoints: 271680, group: 'dan' },
  { id: 'dan_6', order: 17, name: '六段', bonus: 10, bonusTenths: 100, minHours: 1220, minPoints: 336480, group: 'dan' },
  { id: 'dan_7', order: 18, name: '七段', bonus: 15, bonusTenths: 150, minHours: 1360, minPoints: 420480, group: 'dan' },
  { id: 'dan_8', order: 19, name: '八段', bonus: 20, bonusTenths: 200, minHours: 1500, minPoints: 546480, group: 'dan' },
  { id: 'dan_9', order: 20, name: '九段', bonus: 30, bonusTenths: 300, minHours: 1640, minPoints: 714480, group: 'dan' },
  { id: 'dan_10', order: 21, name: '十段', bonus: 40, bonusTenths: 400, minHours: 1780, minPoints: 966480, group: 'dan' },
  { id: 'kokureii', order: 22, name: '刻励位', bonus: 50, bonusTenths: 500, minHours: 2000, minPoints: 1494480, group: 'master' },
];

export const HIGHEST_RANK_TIER: RankTier = RANK_TIERS[RANK_TIERS.length - 1];
export const INITIAL_RANK_TIER: RankTier = RANK_TIERS[0];

/** 表示用の降順段位テーブル（刻励位 -> 原点） */
export const RANK_TIERS_DESC: readonly RankTier[] = [...RANK_TIERS].reverse();

export interface FiscalYearRange {
  fiscalYear: number;
  startDate: string;
  endDate: string;
}

export interface RankRecordInput {
  id: string;
  userId: string;
  date: string;
  durationMinutes: number;
  createdAt?: string;
}

export interface RankStudentInput {
  id: string;
  name: string;
  grade?: number;
  classRoom?: string;
  avatarUrl?: string;
}

export interface UserRankSummary {
  points: number;
  fiscalYearMinutes: number;
  rank: RankTier;
  nextRank: RankTier | null;
  pointsIntoCurrentRank: number;
  pointsForNextRankSpan: number;
  pointsToNextRank: number;
  progressPercent: number;
  isMaxRank: boolean;
}

export interface RankingEntry extends UserRankSummary {
  position: number;
  userId: string;
  name: string;
  grade?: number;
  classRoom?: string;
  avatarUrl?: string;
}

export const DEMO_STUDENT_IDS = new Set([
  'student-002',
  'student-003',
  'student-004',
  'student-005',
  'student-006',
]);

export const DEMO_STUDENT_NAMES = new Set([
  '田中 陽翔',
  '伊藤 葵',
  '渡辺 蓮',
  '小林 結衣',
  '高橋 湊',
]);

/**
 * 指定日（日本時間 YYYY-MM-DD、省略時は本日）の年度範囲（4月1日〜翌年3月31日）を返す。
 */
export function getFiscalYearRange(baseDateIso?: string): FiscalYearRange {
  const iso = baseDateIso && parseIsoDateParts(baseDateIso) ? baseDateIso.trim() : getJstTodayIso();
  const parts = parseIsoDateParts(iso) ?? parseIsoDateParts(getJstTodayIso())!;
  const fiscalYear = parts.month >= 4 ? parts.year : parts.year - 1;
  return {
    fiscalYear,
    startDate: `${fiscalYear}-04-01`,
    endDate: `${fiscalYear + 1}-03-31`,
  };
}

/**
 * 指定した西暦年度の開始日・終了日（4月1日〜翌年3月31日）を返す。
 */
export function getFiscalYearRangeByYear(fiscalYear: number): FiscalYearRange {
  const year = Math.trunc(fiscalYear);
  return {
    fiscalYear: year,
    startDate: `${year}-04-01`,
    endDate: `${year + 1}-03-31`,
  };
}

/**
 * 記録時刻（日本時間）に応じた倍率（10倍整数値）を返す。
 * - 00:00〜04:30 -> 8  (x0.8)
 * - 04:31〜08:30 -> 13 (x1.3)
 * - それ以外 / 不正値 -> 10 (x1.0)
 */
export function getRecordTimeMultiplierTenths(createdAt?: string): number {
  if (!createdAt || typeof createdAt !== 'string') return 10;
  const parsedMs = new Date(createdAt).getTime();
  if (Number.isNaN(parsedMs)) return 10;
  const jst = new Date(parsedMs + JST_OFFSET_MS);
  const minuteOfDay = jst.getUTCHours() * 60 + jst.getUTCMinutes();
  if (minuteOfDay <= 4 * 60 + 30) return 8;
  if (minuteOfDay <= 8 * 60 + 30) return 13;
  return 10;
}

/**
 * 累計ポイントに対応する現在の段位を返す。
 */
export function getRankForPoints(points: number): RankTier {
  const safePoints = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (safePoints >= RANK_TIERS[i].minPoints) {
      return RANK_TIERS[i];
    }
  }
  return INITIAL_RANK_TIER;
}

/**
 * 1件の記録から獲得するポイントを厳密な整数演算で算出する（小数点以下切り捨て）。
 * 基本勉強時間(分) × 段位ボーナス × 記録時刻倍率
 */
export function calculateRecordPoints(
  durationMinutes: number,
  rankBonusTenths: number,
  timeMultiplierTenths: number
): number {
  const safeMinutes = Number.isFinite(durationMinutes) ? Math.max(0, Math.floor(durationMinutes)) : 0;
  if (safeMinutes <= 0) return 0;
  return Math.floor((safeMinutes * rankBonusTenths * timeMultiplierTenths) / 100);
}

/**
 * 累計ポイントと今年度勉強時間から段位サマリーを組み立てる。
 */
export function buildUserRankSummary(points: number, fiscalYearMinutes: number): UserRankSummary {
  const safePoints = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
  const safeMinutes = Number.isFinite(fiscalYearMinutes) ? Math.max(0, Math.floor(fiscalYearMinutes)) : 0;
  const rank = getRankForPoints(safePoints);
  const nextRank = rank.order < RANK_TIERS.length - 1 ? RANK_TIERS[rank.order + 1] : null;
  const isMaxRank = nextRank === null;

  if (isMaxRank || !nextRank) {
    return {
      points: safePoints,
      fiscalYearMinutes: safeMinutes,
      rank,
      nextRank: null,
      pointsIntoCurrentRank: safePoints - rank.minPoints,
      pointsForNextRankSpan: 0,
      pointsToNextRank: 0,
      progressPercent: 100,
      isMaxRank: true,
    };
  }

  const pointsIntoCurrentRank = Math.max(0, safePoints - rank.minPoints);
  const pointsForNextRankSpan = Math.max(1, nextRank.minPoints - rank.minPoints);
  const pointsToNextRank = Math.max(0, nextRank.minPoints - safePoints);
  const progressPercent = Math.min(100, Math.max(0, Math.floor((pointsIntoCurrentRank / pointsForNextRankSpan) * 100)));

  return {
    points: safePoints,
    fiscalYearMinutes: safeMinutes,
    rank,
    nextRank,
    pointsIntoCurrentRank,
    pointsForNextRankSpan,
    pointsToNextRank,
    progressPercent,
    isMaxRank: false,
  };
}

function getRecordTimestampKey(record: RankRecordInput): number {
  if (record.createdAt) {
    const ms = new Date(record.createdAt).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  const dateParts = parseIsoDateParts(record.date);
  if (dateParts) {
    // 記録時刻が欠損している場合は当該日の12:00 JSTをフォールバックの並び順基準にする
    return Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, 3, 0, 0);
  }
  return 0;
}

/**
 * 対象年度の学習記録を時系列に再生して累計ポイントと段位を算出する。
 * 記録が後から取り消された場合も残存記録のみを先頭から再計算するため、
 * 各記録時点の段位ボーナス倍率に応じた正確な減算・降格が自動的に行われる。
 */
export function calculateUserRank(
  records: readonly RankRecordInput[],
  range: FiscalYearRange = getFiscalYearRange()
): UserRankSummary {
  const fiscalRecords = records.filter((r) => {
    if (!r || typeof r.date !== 'string') return false;
    return r.date >= range.startDate && r.date <= range.endDate;
  });

  if (fiscalRecords.length === 0) {
    return buildUserRankSummary(0, 0);
  }

  const sorted = [...fiscalRecords].sort((a, b) => {
    const diffMs = getRecordTimestampKey(a) - getRecordTimestampKey(b);
    if (diffMs !== 0) return diffMs;
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return String(a.id).localeCompare(String(b.id));
  });

  let totalPoints = 0;
  let totalMinutes = 0;
  let currentRank = INITIAL_RANK_TIER;

  for (const record of sorted) {
    const minutes = Number.isFinite(record.durationMinutes)
      ? Math.max(0, Math.floor(record.durationMinutes))
      : 0;
    if (minutes <= 0) continue;

    const timeTenths = getRecordTimeMultiplierTenths(record.createdAt);
    const earned = calculateRecordPoints(minutes, currentRank.bonusTenths, timeTenths);
    totalPoints += earned;
    totalMinutes += minutes;
    currentRank = getRankForPoints(totalPoints);
  }

  return buildUserRankSummary(totalPoints, totalMinutes);
}

/**
 * ランキング画面で <img src> に安全に渡せるアバターURLか判定する。
 * https:// / http:// / 同一オリジン相対パス（単一スラッシュ開始）のみ許可し、
 * javascript: や data:、プロトコル相対 // は拒否する。
 */
export function isSafeAvatarUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * 複数ソース（サーバー / Supabase / ローカル）の学習記録を重複排除して統合する。
 * メモ等の私的フィールドは扱わず、IDとタイムスタンプ・分数の組で重複を除去する。
 */
export function deduplicateRankRecords(records: readonly RankRecordInput[]): RankRecordInput[] {
  const byId = new Map<string, RankRecordInput>();
  for (const r of records) {
    if (!r || !r.id || !r.userId || typeof r.date !== 'string') continue;
    const existing = byId.get(r.id);
    if (!existing) {
      byId.set(r.id, r);
    } else if (!existing.createdAt && r.createdAt) {
      byId.set(r.id, { ...existing, createdAt: r.createdAt });
    }
  }

  const deduped: RankRecordInput[] = [];
  const seenKey = new Set<string>();
  for (const r of byId.values()) {
    const minutes = Number.isFinite(r.durationMinutes) ? Math.max(0, Math.floor(r.durationMinutes)) : 0;
    const key = r.createdAt
      ? `${r.userId}|${r.date}|${minutes}|${r.createdAt}`
      : `id:${r.id}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    deduped.push({
      id: String(r.id),
      userId: String(r.userId),
      date: r.date.trim().slice(0, 10),
      durationMinutes: minutes,
      createdAt: r.createdAt ? String(r.createdAt) : undefined,
    });
  }
  return deduped;
}

/**
 * 生徒一覧と学習記録から、同率順位付き（1, 1, 3...）のランキング配列を生成する。
 * ソート順: ポイント降順 -> 今年度勉強時間降順 -> 表示名昇順 -> ID昇順
 */
export function buildRankingEntries(
  students: readonly RankStudentInput[],
  records: readonly RankRecordInput[],
  range: FiscalYearRange = getFiscalYearRange()
): RankingEntry[] {
  const recordsByUser = new Map<string, RankRecordInput[]>();
  for (const record of deduplicateRankRecords(records)) {
    const list = recordsByUser.get(record.userId);
    if (list) {
      list.push(record);
    } else {
      recordsByUser.set(record.userId, [record]);
    }
  }

  const studentMap = new Map<string, RankStudentInput>();
  for (const student of students) {
    if (!student || !student.id) continue;
    if (!studentMap.has(student.id)) {
      studentMap.set(student.id, student);
    }
  }

  const computed = Array.from(studentMap.values()).map((student) => {
    const userRecords = recordsByUser.get(student.id) ?? [];
    const summary = calculateUserRank(userRecords, range);
    return {
      userId: student.id,
      name: student.name || '生徒',
      grade: typeof student.grade === 'number' && Number.isFinite(student.grade) ? student.grade : undefined,
      classRoom: student.classRoom || undefined,
      avatarUrl: isSafeAvatarUrl(student.avatarUrl) ? student.avatarUrl.trim() : undefined,
      ...summary,
    };
  });

  computed.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.fiscalYearMinutes !== a.fiscalYearMinutes) return b.fiscalYearMinutes - a.fiscalYearMinutes;
    const nameDiff = a.name.localeCompare(b.name, 'ja');
    if (nameDiff !== 0) return nameDiff;
    return a.userId.localeCompare(b.userId);
  });

  const entries: RankingEntry[] = [];
  for (let i = 0; i < computed.length; i++) {
    const item = computed[i];
    const prev = i > 0 ? entries[i - 1] : null;
    const position =
      prev && prev.points === item.points && prev.fiscalYearMinutes === item.fiscalYearMinutes
        ? prev.position
        : i + 1;
    entries.push({ ...item, position });
  }

  return entries;
}

/**
 * ランキング画面でフィルタリングされた後の順位を振り直す（同率順位対応）。
 */
export function reassignRankingPositions(entries: readonly RankingEntry[]): RankingEntry[] {
  const result: RankingEntry[] = [];
  for (let i = 0; i < entries.length; i++) {
    const item = entries[i];
    const prev = i > 0 ? result[i - 1] : null;
    const position =
      prev && prev.points === item.points && prev.fiscalYearMinutes === item.fiscalYearMinutes
        ? prev.position
        : i + 1;
    result.push({ ...item, position });
  }
  return result;
}
