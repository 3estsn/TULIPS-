export const JST_TIME_ZONE = 'Asia/Tokyo';
export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const JAPANESE_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export interface IsoDateParts {
  year: number;
  month: number;
  day: number;
}

export function parseIsoDateParts(isoDate: string): IsoDateParts | null {
  const match = ISO_DATE_REGEX.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatUtcDateToIso(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toUtcMidnightMs(isoDate: string): number {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return Number.NaN;
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

/**
 * Date / epoch ms / ISO文字列を日本時間 (Asia/Tokyo, UTC+9) の YYYY-MM-DD に変換する。
 * すでに YYYY-MM-DD 形式のカレンダー日付文字列の場合はそのまま返す。
 */
export function toJstDateString(input?: Date | number | string): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (parseIsoDateParts(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return formatUtcDateToIso(new Date(parsed.getTime() + JST_OFFSET_MS));
    }
    return getJstTodayIso();
  }

  const timeMs =
    input instanceof Date
      ? input.getTime()
      : typeof input === 'number'
        ? input
        : Date.now();

  if (Number.isNaN(timeMs)) {
    return getJstTodayIso();
  }
  return formatUtcDateToIso(new Date(timeMs + JST_OFFSET_MS));
}

/**
 * 日本時間 (Asia/Tokyo) 基準の本日日付 (YYYY-MM-DD) を返す。
 */
export function getJstTodayIso(now: Date = new Date()): string {
  const timeMs = Number.isNaN(now.getTime()) ? Date.now() : now.getTime();
  return formatUtcDateToIso(new Date(timeMs + JST_OFFSET_MS));
}

/**
 * YYYY-MM-DD に指定日数を加算した YYYY-MM-DD を返す（タイムゾーン・夏時間の影響を受けない）。
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const baseMs = toUtcMidnightMs(toJstDateString(isoDate));
  return formatUtcDateToIso(new Date(baseMs + days * MS_PER_DAY));
}

/**
 * 基準日（省略時は日本時間の本日）から指定日数ずらした YYYY-MM-DD を返す。
 */
export function getJstDateOffsetIso(days: number, baseDate?: string | Date): string {
  const baseIso = baseDate ? toJstDateString(baseDate) : getJstTodayIso();
  return addDaysToIsoDate(baseIso, days);
}

/**
 * YYYY-MM-DD の曜日番号を返す（0: 日曜 〜 6: 土曜）。
 */
export function getJstDayOfWeek(isoDate: string): number {
  const ms = toUtcMidnightMs(toJstDateString(isoDate));
  return new Date(ms).getUTCDay();
}

/**
 * fromIso から toIso までの日数差 (toIso - fromIso) を返す。不正な日付の場合は NaN。
 */
export function diffIsoDays(fromIso: string, toIso: string): number {
  const fromMs = toUtcMidnightMs(fromIso);
  const toMs = toUtcMidnightMs(toIso);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return Number.NaN;
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/**
 * 次の日本時間 00:00:00 までのミリ秒数を返す（境界直前に発火しないよう 150ms の余裕を加算）。
 */
export function getMsUntilNextJstMidnight(now: Date = new Date()): number {
  const timeMs = Number.isNaN(now.getTime()) ? Date.now() : now.getTime();
  const jstMs = timeMs + JST_OFFSET_MS;
  const elapsedTodayMs = ((jstMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  return MS_PER_DAY - elapsedTodayMs + 150;
}

/**
 * YYYY-MM-DD を「YYYY年M月D日（曜）」形式に整形する。
 */
export function formatJstDateLabel(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const weekday =
    JAPANESE_WEEKDAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return `${parts.year}年${parts.month}月${parts.day}日（${weekday}）`;
}
