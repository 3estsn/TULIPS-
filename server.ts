/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import https from 'https';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import {
  INITIAL_MATERIALS,
  INITIAL_STUDENT_TASKS,
  INITIAL_STUDENTS,
  INITIAL_SUBJECTS,
  INITIAL_TASKS,
  INITIAL_TEACHER,
  INITIAL_SYSTEM,
} from './src/infrastructure/seedData.ts';
import {
  FIXED_SYSTEM_ADMIN_EMAIL,
  Material,
  RegularTestTask,
  StudentTask,
  StudyRecord,
  Subject,
  User,
  isFixedSystemAdminEmail,
} from './src/domain/models/index.ts';
import {
  DEMO_STUDENT_IDS,
  DEMO_STUDENT_NAMES,
  RankRecordInput,
  RankStudentInput,
  buildRankingEntries,
  getFiscalYearRange,
  getFiscalYearRangeByYear,
  isSafeAvatarUrl,
} from './src/utils/rankCalculator.ts';

import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';

// 環境変数の読み込み (.env または .env.conoha)
dotenv.config();

const serverFirebaseApp = getApps().length === 0
  ? initializeApp(firebaseConfig, 'server-app')
  : getApps()[0];
const serverDb = getFirestore(serverFirebaseApp, firebaseConfig.firestoreDatabaseId);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.CONOHA_SERVER_HOST || process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'conoha_tulips_db.json');

// JSONパーサーとCORS設定
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// --- セッション Cookie 署名・検証ヘルパー ---
const SESSION_COOKIE_NAME = 'tulips_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30日間維持
const SESSION_SECRET = process.env.SESSION_SECRET || 'tulips-session-signing-key-v1';

interface SessionPayload {
  uid: string;
  authEmail?: string;
  iat: number;
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!decoded || typeof decoded.uid !== 'string' || !decoded.uid) return null;
    return decoded;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string' && forwarded.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

function setSessionCookie(req: Request, res: Response, payload: SessionPayload): void {
  const token = signSessionToken(payload);
  const https = isHttpsRequest(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function getSessionFromRequest(req: Request): SessionPayload | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return null;
  return verifySessionToken(raw);
}

function sanitizeResolvedUser(user: User): User {
  if (isFixedSystemAdminEmail(user.authEmail) || isFixedSystemAdminEmail(user.email)) {
    return { ...user, role: 'system' };
  }
  return user;
}

// --- ConoHa サーバー永続化データベース構造 (ファイルDB) ---
interface ConoHaDatabase {
  users: User[];
  subjects: Subject[];
  materials: Material[];
  tasks: RegularTestTask[];
  studentTasks: StudentTask[];
  records: StudyRecord[];
}

function loadDatabase(): ConoHaDatabase {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const loaded = JSON.parse(raw) as ConoHaDatabase;
      // サンプル例として入っていた生徒（student-002〜006）およびサンプル氏名を完全削除
      const DEMO_STUDENT_IDS = new Set(['student-002', 'student-003', 'student-004', 'student-005', 'student-006']);
      const DEMO_STUDENT_NAMES = new Set(['田中 陽翔', '伊藤 葵', '渡辺 蓮', '小林 結衣', '高橋 湊']);
      loaded.users = (loaded.users || []).filter(
        (u) => !DEMO_STUDENT_IDS.has(u.id) && !DEMO_STUDENT_NAMES.has(u.name)
      );
      // サンプル初期学習記録 (rec-init-1) も削除
      loaded.records = (loaded.records || []).filter((r) => r.id !== 'rec-init-1');
      // 既存の教材で旧 structure に格納されていたメタ情報を昇格し、構造データを除去
      const seedMaterialMap = new Map(INITIAL_MATERIALS.map((m) => [m.id, m]));
      loaded.materials = (loaded.materials || []).map((rawMat: any) => {
        const m = normalizeMaterialPayload(rawMat);
        const seed = seedMaterialMap.get(m.id);
        if (!seed) return m;
        let patched = m;
        if (patched.targetGrades === undefined && seed.targetGrades) {
          patched = { ...patched, targetGrades: seed.targetGrades };
        }
        if (patched.targetTracks === undefined && seed.targetTracks) {
          patched = { ...patched, targetTracks: seed.targetTracks };
        }
        if (patched.targetElectiveSubjects === undefined && seed.targetElectiveSubjects) {
          patched = { ...patched, targetElectiveSubjects: seed.targetElectiveSubjects };
        }
        return patched;
      });
      return loaded;
    }
  } catch (err) {
    console.error('[ConoHa Server] Failed to read database file, initializing defaults:', err);
  }

  // 初期シードデータ（サンプル生徒は含めず、実在する登録生徒のみ管理）
  const initialDb: ConoHaDatabase = {
    users: [INITIAL_TEACHER],
    subjects: INITIAL_SUBJECTS,
    materials: INITIAL_MATERIALS,
    tasks: INITIAL_TASKS,
    studentTasks: INITIAL_STUDENT_TASKS,
    records: [],
  };

  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2), 'utf-8');
  } catch (err) {
    console.error('[ConoHa Server] Failed to save initial database file:', err);
  }

  return initialDb;
}

const sseClients: Response[] = [];

function notifyClients(event = 'data_changed') {
  for (const clientRes of sseClients) {
    try {
      clientRes.write(`data: ${JSON.stringify({ event, time: Date.now() })}\n\n`);
    } catch {}
  }
}

function saveDatabase(db: ConoHaDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
    notifyClients();
  } catch (err) {
    console.error('[ConoHa Server] Failed to write database file:', err);
  }
}

let db = loadDatabase();

// --- Realtime SSE (全端末瞬時同期) ---
app.get('/api/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.push(res);
  res.write(`data: ${JSON.stringify({ event: 'connected', time: Date.now() })}\n\n`);

  req.on('close', () => {
    const idx = sseClients.indexOf(res);
    if (idx !== -1) sseClients.splice(idx, 1);
  });
});

// --- ヘルスチェック & サーバー情報 ---
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    server: 'ConoHa Server (Node.js + Express)',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    nodeVersion: process.version,
    dataDirectory: DATA_DIR,
    firebaseProject: firebaseConfig.projectId,
  });
});

// --- 管理者用 データベース完全初期化（全データ削除） ---
app.post('/api/admin/reset-db', (_req: Request, res: Response) => {
  try {
    const fixedAdminUser = db.users.find(
      (u) => isFixedSystemAdminEmail(u.authEmail) || isFixedSystemAdminEmail(u.email)
    );
    const freshSystemUser: User = fixedAdminUser
      ? { ...fixedAdminUser, role: 'system' }
      : {
          ...INITIAL_SYSTEM,
          email: FIXED_SYSTEM_ADMIN_EMAIL,
          authEmail: FIXED_SYSTEM_ADMIN_EMAIL,
        };
    const freshDb: ConoHaDatabase = {
      users: [INITIAL_TEACHER, freshSystemUser],
      subjects: INITIAL_SUBJECTS,
      materials: INITIAL_MATERIALS,
      tasks: INITIAL_TASKS,
      studentTasks: [],
      records: [],
    };
    saveDatabase(freshDb);
    db = freshDb;
    res.json({ success: true, message: 'データベースの全データを正常に初期化・削除しました。' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to reset database' });
  }
});

// --- Firebase Firestore 疎通確認エンドポイント ---
app.get('/api/firebase-status', async (_req: Request, res: Response) => {
  try {
    await getDoc(doc(serverDb, 'test', 'connection'));
    res.json({
      status: 'ok',
      connected: true,
      projectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
      message: 'ConoHa サーバーから Firebase Firestore への疎通接続が正常に確認できました。',
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.json({
      status: 'warning',
      connected: false,
      error: err?.message || String(err),
      projectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
    });
  }
});

// --- 4つの書籍API（国立国会図書館サーチ / openAPI / 楽天ブックスAPI / Google Books API）統合プロキシ ---
type BookApiSourceId = 'ndl' | 'openbd' | 'openlibrary' | 'rakuten' | 'google';

const BOOK_SOURCE_LABELS: Record<BookApiSourceId, string> = {
  ndl: '国立国会図書館サーチ',
  openbd: 'openAPI (openBD)',
  openlibrary: 'openAPI (Open Library)',
  rakuten: '楽天ブックスAPI',
  google: 'Google Books API',
};

interface PartialBookMetadata {
  source: BookApiSourceId;
  title?: string;
  author?: string;
  publisher?: string;
  publishedDate?: string;
  coverUrls?: string[];
}

interface NdlCoverCacheEntry {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

const ndlCoverCache = new Map<string, NdlCoverCacheEntry>();
const NDL_COVER_CACHE_TTL_MS = 1000 * 60 * 60; // 1時間

interface BookLookupCacheEntry {
  payload: Record<string, unknown>;
  cachedAt: number;
}
const bookLookupCache = new Map<string, BookLookupCacheEntry>();
const BOOK_LOOKUP_CACHE_TTL_MS = 1000 * 60 * 60; // 1時間

function getCachedBookLookup(isbn13: string): Record<string, unknown> | null {
  const entry = bookLookupCache.get(isbn13);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > BOOK_LOOKUP_CACHE_TTL_MS) {
    bookLookupCache.delete(isbn13);
    return null;
  }
  return entry.payload;
}

function setCachedBookLookup(isbn13: string, payload: Record<string, unknown>) {
  if (bookLookupCache.size >= 300) {
    const oldestKey = bookLookupCache.keys().next().value;
    if (oldestKey) bookLookupCache.delete(oldestKey);
  }
  bookLookupCache.set(isbn13, { payload, cachedAt: Date.now() });
}

function cacheNdlCover(isbn13: string, buffer: Buffer, contentType: string) {
  if (ndlCoverCache.size >= 150) {
    const oldestKey = ndlCoverCache.keys().next().value;
    if (oldestKey) ndlCoverCache.delete(oldestKey);
  }
  ndlCoverCache.set(isbn13, {
    buffer,
    contentType,
    cachedAt: Date.now(),
  });
}

function getCachedNdlCover(isbn13: string): NdlCoverCacheEntry | null {
  const entry = ndlCoverCache.get(isbn13);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > NDL_COVER_CACHE_TTL_MS) {
    ndlCoverCache.delete(isbn13);
    return null;
  }
  return entry;
}

function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isbn13ToIsbn10(isbn13: string): string | null {
  if (!/^978\d{10}$/.test(isbn13)) return null;
  const core = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(core[i]) * (10 - i);
  }
  const rem = (11 - (sum % 11)) % 11;
  const check = rem === 10 ? 'X' : String(rem);
  return `${core}${check}`;
}

function normalizeIsbnInput(raw: string): { isbn13?: string; error?: string } {
  const halfWidth = raw
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0))
    .replace(/[‐‑‒–—―ー−－\s]/g, '')
    .toUpperCase();

  if (!halfWidth) {
    return { error: 'ISBNまたはバーコード番号を入力してください。' };
  }

  if (/^192\d{10}$/.test(halfWidth)) {
    return {
      error:
        '「192」から始まるバーコードは書籍の分類・価格コードです。上段にある「978」または「979」から始まるISBNバーコードを読み取ってください。',
    };
  }

  if (/^\d{9}[\dX]$/.test(halfWidth)) {
    const body = `978${halfWidth.slice(0, 9)}`;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const d = Number(body[i]);
      sum += d * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    return { isbn13: `${body}${check}` };
  }

  if (/^97[89]\d{10}$/.test(halfWidth)) {
    return { isbn13: halfWidth };
  }

  if (/^\d{13}$/.test(halfWidth)) {
    return {
      error: '書籍用のISBNバーコード（978 または 979 から始まる13桁）を読み取ってください。',
    };
  }

  return {
    error: 'ISBNの形式が正しくありません（10桁または978/979から始まる13桁の数字を入力してください）。',
  };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tagPattern: string): string {
  const regex = new RegExp(`<${tagPattern}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagPattern}>`, 'i');
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
}

function extractXmlTags(block: string, tagPattern: string): string[] {
  const regex = new RegExp(`<${tagPattern}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagPattern}>`, 'gi');
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(block)) !== null) {
    const val = decodeXmlEntities(match[1]);
    if (val) results.push(val);
  }
  return results;
}

interface NodeHttpResponse {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  buffer: Buffer;
}

function fetchUrlWithNode(
  rawUrl: string,
  opts: { headers?: Record<string, string>; timeoutMs?: number; maxRedirects?: number } = {}
): Promise<NodeHttpResponse> {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const maxRedirects = opts.maxRedirects ?? 4;

  const attempt = (currentUrl: string, redirectsLeft: number): Promise<NodeHttpResponse> => {
    if (!isSafeExternalHttpUrl(currentUrl)) {
      return Promise.reject(new Error('Unsafe URL'));
    }

    return new Promise((resolve, reject) => {
      let parsed: URL;
      try {
        parsed = new URL(currentUrl);
      } catch (err) {
        reject(err);
        return;
      }

      const client = parsed.protocol === 'http:' ? http : https;
      let settled = false;
      const done = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      const req = client.get(
        parsed,
        {
          headers: {
            'User-Agent': 'TULIPS-Study-Tracker/1.0',
            ...(opts.headers || {}),
          },
        },
        (res) => {
          const status = res.statusCode || 0;
          const loc = res.headers.location;
          if (loc && status >= 300 && status < 400 && redirectsLeft > 0) {
            res.resume();
            try {
              const nextUrl = new URL(loc, parsed).toString();
              done(() => {
                attempt(nextUrl, redirectsLeft - 1).then(resolve, reject);
              });
            } catch (err) {
              done(() => reject(err));
            }
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          const MAX_BYTES = 5 * 1024 * 1024;
          res.on('data', (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes <= MAX_BYTES) {
              chunks.push(chunk);
            } else {
              res.destroy();
              done(() => reject(new Error('Response too large')));
            }
          });
          res.on('end', () => {
            done(() =>
              resolve({
                statusCode: status,
                headers: res.headers,
                buffer: Buffer.concat(chunks),
              })
            );
          });
          res.on('error', (err) => done(() => reject(err)));
        }
      );

      req.setTimeout(timeoutMs, () => {
        req.destroy(new Error(`Request timeout after ${timeoutMs}ms`));
      });
      req.on('error', (err) => done(() => reject(err)));
    });
  };

  return attempt(rawUrl, maxRedirects);
}

async function fetchImageBufferIfValid(url: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!isSafeExternalHttpUrl(url)) return null;
  try {
    const res = await fetchUrlWithNode(url, {
      headers: {
        Accept: 'image/*,*/*;q=0.8',
      },
      timeoutMs: 3800,
    });
    if (res.statusCode < 200 || res.statusCode >= 300) return null;
    const rawCt = res.headers['content-type'];
    const ct = (Array.isArray(rawCt) ? rawCt[0] : rawCt || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;
    if (res.buffer.length < 512) return null;
    return { buffer: res.buffer, contentType: ct.split(';')[0] || 'image/jpeg' };
  } catch {
    return null;
  }
}

// 1. 国立国会図書館サーチ（NDLサーチ）API
async function fetchFromNdlApi(isbn13: string): Promise<PartialBookMetadata | null> {
  let title = '';
  let author = '';
  let publisher = '';
  let publishedDate = '';

  const isbn10 = isbn13ToIsbn10(isbn13);
  const parseOpenSearchXml = (xml: string) => {
    const itemMatches = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
    const firstItem = itemMatches[0];
    if (!firstItem) return false;
    const dcTitle = extractXmlTag(firstItem, 'dc:title');
    const rssTitle = extractXmlTag(firstItem, 'title');
    const seriesTitle = extractXmlTag(firstItem, 'dcndl:seriesTitle');
    const volume = extractXmlTag(firstItem, 'dcndl:volume');
    const baseTitle = dcTitle || rssTitle;
    let combinedTitle = baseTitle;
    if (volume && combinedTitle && !combinedTitle.includes(volume)) {
      combinedTitle = `${combinedTitle} ${volume}`;
    }
    if (seriesTitle && combinedTitle && !combinedTitle.includes(seriesTitle) && seriesTitle.length <= 30) {
      combinedTitle = `${seriesTitle} ${combinedTitle}`;
    }
    title = combinedTitle;

    const creators = extractXmlTags(firstItem, 'dc:creator');
    const authors = extractXmlTags(firstItem, 'author');
    author = (creators[0] || authors[0] || '').replace(/,\s*$/, '').trim();

    const publishers = extractXmlTags(firstItem, 'dc:publisher');
    publisher = publishers[0] || '';
    publishedDate =
      extractXmlTag(firstItem, 'dcterms:issued') ||
      extractXmlTag(firstItem, 'dc:date') ||
      extractXmlTag(firstItem, 'pubDate');
    return Boolean(title || author || publisher);
  };

  let shouldTryFallback = true;
  for (const candidateIsbn of isbn10 ? [isbn13, isbn10] : [isbn13]) {
    try {
      const ndlRes = await fetchUrlWithNode(
        `https://ndlsearch.ndl.go.jp/api/opensearch?isbn=${encodeURIComponent(candidateIsbn)}`,
        {
          headers: {
            Accept: 'application/xml, application/rss+xml, text/xml;q=0.9',
          },
          timeoutMs: 4500,
        }
      );

      if (ndlRes.statusCode >= 200 && ndlRes.statusCode < 300) {
        const xml = ndlRes.buffer.toString('utf-8');
        if (parseOpenSearchXml(xml)) break;
      } else if (ndlRes.statusCode === 429 || ndlRes.statusCode >= 500) {
        shouldTryFallback = false;
        break;
      }
    } catch (err) {
      console.warn('[Book Lookup][NDL OpenSearch] error:', err);
      shouldTryFallback = false;
      break;
    }
  }

  // OpenSearchが正常応答で未ヒット時のみ SRU API (dcndl) をフォールバック試行
  if (!title && shouldTryFallback) {
    try {
      const sruQuery = isbn10
        ? `isbn="${isbn13}" OR isbn="${isbn10}"`
        : `isbn="${isbn13}"`;
      const sruRes = await fetchUrlWithNode(
        `https://ndlsearch.ndl.go.jp/api/sru?operation=searchRetrieve&query=${encodeURIComponent(sruQuery)}&recordSchema=dcndl`,
        {
          headers: {
            Accept: 'application/xml, text/xml;q=0.9',
          },
          timeoutMs: 4500,
        }
      );
      if (sruRes.statusCode >= 200 && sruRes.statusCode < 300) {
        const sruXml = sruRes.buffer.toString('utf-8');
        const recordMatches = sruXml.match(/<recordData\b[^>]*>[\s\S]*?<\/recordData>/gi) || [];
        const firstRecord = recordMatches[0];
        if (firstRecord) {
          const dcTitle =
            extractXmlTag(firstRecord, 'dcterms:title') || extractXmlTag(firstRecord, 'dc:title');
          const volume = extractXmlTag(firstRecord, 'dcndl:volume');
          title = volume && dcTitle && !dcTitle.includes(volume) ? `${dcTitle} ${volume}` : dcTitle;
          author = author || extractXmlTag(firstRecord, 'dc:creator').replace(/,\s*$/, '').trim();
          publisher = publisher || extractXmlTag(firstRecord, 'dc:publisher');
          publishedDate = publishedDate || extractXmlTag(firstRecord, 'dcterms:issued');
        }
      }
    } catch {}
  }

  const coverUrls = [`https://ndlsearch.ndl.go.jp/thumbnail/${isbn13}.jpg`];
  if (!title && !author && !publisher && !publishedDate) {
    return { source: 'ndl', coverUrls };
  }
  return {
    source: 'ndl',
    title: title || undefined,
    author: author || undefined,
    publisher: publisher || undefined,
    publishedDate: publishedDate || undefined,
    coverUrls,
  };
}

// 2a. openAPI — openBD API (日本の出版書誌オープンAPI)
async function fetchFromOpenBdApi(isbn13: string): Promise<PartialBookMetadata | null> {
  try {
    const res = await fetchUrlWithNode(
      `https://api.openbd.jp/v1/get?isbn=${encodeURIComponent(isbn13)}`,
      { timeoutMs: 5000 }
    );
    if (res.statusCode < 200 || res.statusCode >= 300) return null;
    const data = JSON.parse(res.buffer.toString('utf-8'));
    const entry = Array.isArray(data) ? data[0] : null;
    const summary = entry?.summary;
    if (!summary) return null;

    const coverUrls: string[] = [];
    if (typeof summary.cover === 'string' && summary.cover.trim()) {
      coverUrls.push(summary.cover.trim().replace(/^http:\/\//i, 'https://'));
    }

    return {
      source: 'openbd',
      title: typeof summary.title === 'string' && summary.title.trim() ? summary.title.trim() : undefined,
      author: typeof summary.author === 'string' && summary.author.trim() ? summary.author.trim() : undefined,
      publisher:
        typeof summary.publisher === 'string' && summary.publisher.trim()
          ? summary.publisher.trim()
          : undefined,
      publishedDate:
        typeof summary.pubdate === 'string' && summary.pubdate.trim()
          ? summary.pubdate.trim()
          : undefined,
      coverUrls,
    };
  } catch {
    return null;
  }
}

// 2b. openAPI — Open Library API (国際オープン書籍API)
async function fetchFromOpenLibraryApi(isbn13: string): Promise<PartialBookMetadata | null> {
  const isbn10 = isbn13ToIsbn10(isbn13);
  const keys = isbn10 ? `ISBN:${isbn13},ISBN:${isbn10}` : `ISBN:${isbn13}`;
  try {
    const res = await fetchUrlWithNode(
      `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(keys)}&format=json&jscmd=data`,
      { timeoutMs: 5000 }
    );
    if (res.statusCode < 200 || res.statusCode >= 300) return null;
    const data = JSON.parse(res.buffer.toString('utf-8')) as Record<string, any>;
    const record = data[`ISBN:${isbn13}`] || (isbn10 ? data[`ISBN:${isbn10}`] : null);

    const coverUrls: string[] = [];
    if (record?.cover?.large) coverUrls.push(String(record.cover.large));
    if (record?.cover?.medium) coverUrls.push(String(record.cover.medium));
    coverUrls.push(`https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`);

    if (!record) {
      return { source: 'openlibrary', coverUrls };
    }

    const baseTitle = typeof record.title === 'string' ? record.title.trim() : '';
    const subtitle = typeof record.subtitle === 'string' ? record.subtitle.trim() : '';
    const title =
      baseTitle && subtitle && !baseTitle.includes(subtitle)
        ? `${baseTitle} ${subtitle}`
        : baseTitle;
    const author = Array.isArray(record.authors)
      ? record.authors
          .map((a: any) => (typeof a?.name === 'string' ? a.name.trim() : ''))
          .filter(Boolean)
          .join(', ')
      : '';
    const publisher = Array.isArray(record.publishers)
      ? record.publishers
          .map((p: any) => (typeof p?.name === 'string' ? p.name.trim() : ''))
          .filter(Boolean)
          .join(', ')
      : '';
    const publishedDate =
      typeof record.publish_date === 'string' ? record.publish_date.trim() : '';

    return {
      source: 'openlibrary',
      title: title || undefined,
      author: author || undefined,
      publisher: publisher || undefined,
      publishedDate: publishedDate || undefined,
      coverUrls,
    };
  } catch {
    return null;
  }
}

// 3. 楽天ブックス書籍検索API
async function fetchFromRakutenBooksApi(isbn13: string): Promise<PartialBookMetadata | null> {
  const applicationId = (process.env.RAKUTEN_APPLICATION_ID || '').trim();
  if (!applicationId) return null;

  try {
    const params = new URLSearchParams({
      format: 'json',
      isbn: isbn13,
      applicationId,
    });
    const affiliateId = (process.env.RAKUTEN_AFFILIATE_ID || '').trim();
    if (affiliateId) {
      params.set('affiliateId', affiliateId);
    }
    const accessKey = (process.env.RAKUTEN_ACCESS_KEY || '').trim();
    if (accessKey) {
      params.set('accessKey', accessKey);
    }

    const res = await fetchUrlWithNode(
      `https://app.rakuten.co.jp/services/api/BooksBook/Search/20170404?${params.toString()}`,
      { timeoutMs: 6000 }
    );
    if (res.statusCode < 200 || res.statusCode >= 300) return null;
    const data = JSON.parse(res.buffer.toString('utf-8')) as any;
    const item = data?.Items?.[0]?.Item;
    if (!item) return null;

    const baseTitle = typeof item.title === 'string' ? item.title.trim() : '';
    const subTitle = typeof item.subTitle === 'string' ? item.subTitle.trim() : '';
    const title =
      baseTitle && subTitle && subTitle.length <= 40 && !baseTitle.includes(subTitle)
        ? `${baseTitle} ${subTitle}`
        : baseTitle;

    const coverUrls = [item.largeImageUrl, item.mediumImageUrl, item.smallImageUrl]
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      .map((u) => u.trim().replace(/^http:\/\//i, 'https://').split('?')[0]);

    return {
      source: 'rakuten',
      title: title || undefined,
      author: typeof item.author === 'string' && item.author.trim() ? item.author.trim() : undefined,
      publisher:
        typeof item.publisherName === 'string' && item.publisherName.trim()
          ? item.publisherName.trim()
          : undefined,
      publishedDate:
        typeof item.salesDate === 'string' && item.salesDate.trim()
          ? item.salesDate.trim()
          : undefined,
      coverUrls,
    };
  } catch (err) {
    console.warn('[Book Lookup][Rakuten] error:', err);
    return null;
  }
}

// 4. Google Books API
async function fetchFromGoogleBooksApi(isbn13: string): Promise<PartialBookMetadata | null> {
  const apiKey = (process.env.GOOGLE_BOOKS_API_KEY || '').trim();
  const isbn10 = isbn13ToIsbn10(isbn13);
  const query = isbn10 ? `isbn:${isbn13} OR isbn:${isbn10}` : `isbn:${isbn13}`;

  try {
    const url = new URL('https://www.googleapis.com/books/v1/volumes');
    url.searchParams.set('q', query);
    url.searchParams.set('maxResults', '3');
    if (apiKey) {
      url.searchParams.set('key', apiKey);
    }

    const res = await fetchUrlWithNode(url.toString(), { timeoutMs: 6000 });
    if (res.statusCode < 200 || res.statusCode >= 300) return null;
    const data = JSON.parse(res.buffer.toString('utf-8')) as any;
    const items = Array.isArray(data?.items) ? data.items : [];
    const vol = items.find((it: any) => it?.volumeInfo?.title)?.volumeInfo || items[0]?.volumeInfo;
    if (!vol) return null;

    const baseTitle = typeof vol.title === 'string' ? vol.title.trim() : '';
    const subtitle = typeof vol.subtitle === 'string' ? vol.subtitle.trim() : '';
    const title =
      baseTitle && subtitle && subtitle.length <= 45 && !baseTitle.includes(subtitle)
        ? `${baseTitle} ${subtitle}`
        : baseTitle;

    const author = Array.isArray(vol.authors)
      ? vol.authors.map((a: unknown) => String(a || '').trim()).filter(Boolean).join(', ')
      : '';
    const publisher = typeof vol.publisher === 'string' ? vol.publisher.trim() : '';
    const publishedDate = typeof vol.publishedDate === 'string' ? vol.publishedDate.trim() : '';

    const links = vol.imageLinks || {};
    const coverUrls = [
      links.extraLarge,
      links.large,
      links.medium,
      links.thumbnail,
      links.smallThumbnail,
    ]
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      .map((u) => u.trim().replace(/^http:\/\//i, 'https://').replace(/&edge=curl/gi, ''));

    return {
      source: 'google',
      title: title || undefined,
      author: author || undefined,
      publisher: publisher || undefined,
      publishedDate: publishedDate || undefined,
      coverUrls,
    };
  } catch (err) {
    console.warn('[Book Lookup][Google Books] error:', err);
    return null;
  }
}

async function resolveCoverImageForIsbn(
  isbn13: string,
  orderedCandidates: string[] = []
): Promise<{ buffer: Buffer; contentType: string; matchedFromUrl?: string } | null> {
  const cached = getCachedNdlCover(isbn13);
  if (cached) return cached;

  const fallbackPool = [
    ...orderedCandidates,
    `https://ndlsearch.ndl.go.jp/thumbnail/${isbn13}.jpg`,
    `https://www.hanmoto.com/bd/img/${isbn13}.jpg`,
    `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`,
  ];

  // 候補が渡されていない場合（直接サムネイルエンドポイントへアクセス時）は openBD / Google Books も補完取得
  if (orderedCandidates.length === 0) {
    const [obd, rakuten, google] = await Promise.all([
      fetchFromOpenBdApi(isbn13),
      fetchFromRakutenBooksApi(isbn13),
      fetchFromGoogleBooksApi(isbn13),
    ]);
    for (const meta of [rakuten, obd, google]) {
      if (meta?.coverUrls) {
        fallbackPool.unshift(...meta.coverUrls);
      }
    }
    fallbackPool.unshift(`https://ndlsearch.ndl.go.jp/thumbnail/${isbn13}.jpg`);
  }

  const seen = new Set<string>();
  const uniqueUrls: string[] = [];
  for (const url of fallbackPool) {
    const trimmed = (url || '').trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    uniqueUrls.push(trimmed);
  }

  // 優先順を保ちつつ並列取得し、最初に有効な書影が取れたものを利用（待ち時間を短縮）
  const results = await Promise.all(
    uniqueUrls.map(async (url) => {
      const img = await fetchImageBufferIfValid(url);
      return img ? { ...img, matchedFromUrl: url } : null;
    })
  );
  const firstHit = results.find((r): r is NonNullable<typeof r> => r !== null);
  if (firstHit) {
    cacheNdlCover(isbn13, firstHit.buffer, firstHit.contentType);
    return firstHit;
  }

  return null;
}

async function handleUnifiedBookLookup(req: Request, res: Response) {
  const rawIsbn = String(req.query.isbn || '');
  const normalized = normalizeIsbnInput(rawIsbn);
  if (!normalized.isbn13) {
    res.status(400).json({ error: normalized.error || 'ISBNが不正です。' });
    return;
  }

  const isbn13 = normalized.isbn13;
  const cachedLookup = getCachedBookLookup(isbn13);
  if (cachedLookup) {
    res.json(cachedLookup);
    return;
  }

  // 4つのAPIを並列照会して欠損項目を相互補完
  const [ndlRes, openBdRes, openLibRes, rakutenRes, googleRes] = await Promise.all([
    fetchFromNdlApi(isbn13),
    fetchFromOpenBdApi(isbn13),
    fetchFromOpenLibraryApi(isbn13),
    fetchFromRakutenBooksApi(isbn13),
    fetchFromGoogleBooksApi(isbn13),
  ]);

  const orderedMetas: PartialBookMetadata[] = [
    ndlRes,
    rakutenRes,
    openBdRes,
    googleRes,
    openLibRes,
  ].filter((m): m is PartialBookMetadata => Boolean(m));

  const pickFirstField = (
    getter: (m: PartialBookMetadata) => string | undefined
  ): { value: string; source?: BookApiSourceId } => {
    for (const m of orderedMetas) {
      const val = getter(m)?.trim();
      if (val) return { value: val, source: m.source };
    }
    return { value: '' };
  };

  const titlePicked = pickFirstField((m) => m.title);
  const authorPicked = pickFirstField((m) => m.author);
  const publisherPicked = pickFirstField((m) => m.publisher);
  const publishedDatePicked = pickFirstField((m) => m.publishedDate);

  const contributingSources = new Set<BookApiSourceId>();
  for (const m of orderedMetas) {
    if (m.title || m.author || m.publisher || m.publishedDate) {
      contributingSources.add(m.source);
    }
  }

  // 書影候補を優先順で統合（楽天ブックス → openBD → Google Books → NDL → 版元ドットコム → Open Library）
  const coverUrlPriorityList: { url: string; source?: BookApiSourceId }[] = [
    ...(rakutenRes?.coverUrls || []).map((url) => ({ url, source: 'rakuten' as const })),
    ...(openBdRes?.coverUrls || []).map((url) => ({ url, source: 'openbd' as const })),
    ...(googleRes?.coverUrls || []).map((url) => ({ url, source: 'google' as const })),
    { url: `https://ndlsearch.ndl.go.jp/thumbnail/${isbn13}.jpg`, source: 'ndl' },
    { url: `https://www.hanmoto.com/bd/img/${isbn13}.jpg` },
    ...(openLibRes?.coverUrls || []).map((url) => ({ url, source: 'openlibrary' as const })),
  ];

  const cover = await resolveCoverImageForIsbn(
    isbn13,
    coverUrlPriorityList.map((c) => c.url)
  );
  if (cover?.matchedFromUrl) {
    const matchedCoverMeta = coverUrlPriorityList.find((c) => c.url === cover.matchedFromUrl);
    if (matchedCoverMeta?.source) {
      contributingSources.add(matchedCoverMeta.source);
    }
  }

  const imageUrl = cover ? `/api/books/thumbnail/${isbn13}` : null;
  const title = titlePicked.value;
  const author = authorPicked.value;
  const publisher = publisherPicked.value;
  const publishedDate = publishedDatePicked.value;

  if (!title && !imageUrl) {
    res.status(404).json({
      found: false,
      isbn: isbn13,
      error:
        '4つの書籍DB（国立国会図書館サーチ・openAPI・楽天ブックス・Google Books）で該当する書籍情報が見つかりませんでした。下の入力欄から手動で追加できます。',
    });
    return;
  }

  const sources = Array.from(contributingSources);
  const sourceLabels = Array.from(new Set(sources.map((s) => BOOK_SOURCE_LABELS[s])));

  const payload = {
    found: true,
    isbn: isbn13,
    title: title || `ISBN ${isbn13}`,
    author,
    publisher,
    publishedDate,
    imageUrl,
    source: titlePicked.source || sources[0] || 'none',
    sources,
    sourceLabels,
  };
  setCachedBookLookup(isbn13, payload);
  res.json(payload);
}

async function handleUnifiedBookThumbnail(req: Request, res: Response) {
  const isbn13 = String(req.params.isbn || '').replace(/[^0-9]/g, '');
  if (!/^\d{13}$/.test(isbn13)) {
    res.status(400).send('Invalid ISBN');
    return;
  }

  const cover = await resolveCoverImageForIsbn(isbn13);
  if (!cover) {
    res.status(404).send('Cover not found');
    return;
  }

  res.setHeader('Content-Type', cover.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(cover.buffer);
}

app.get('/api/books/lookup', handleUnifiedBookLookup);
app.get('/api/books/thumbnail/:isbn', handleUnifiedBookThumbnail);
app.get('/api/ndl/lookup', handleUnifiedBookLookup);
app.get('/api/ndl/thumbnail/:isbn', handleUnifiedBookThumbnail);

// --- 教科 (Subjects) ---
app.get('/api/subjects', (_req: Request, res: Response) => {
  res.json(db.subjects);
});

// --- 教材マスター (Materials) ---
app.get('/api/materials', (req: Request, res: Response) => {
  const subjectId = req.query.subjectId as string | undefined;
  if (subjectId) {
    res.json(db.materials.filter((m) => m.subjectId === subjectId));
  } else {
    res.json(db.materials);
  }
});

function normalizeMaterialPayload(mat: any): Material {
  const struct = mat?.structure && typeof mat.structure === 'object' ? (mat.structure as Record<string, any>) : undefined;
  const { structure: _dropped, ...rest } = mat || {};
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
  if (cleaned.imageUrl === '') {
    delete cleaned.imageUrl;
  }
  if (cleaned.isbn === '') {
    delete cleaned.isbn;
  }
  return cleaned;
}

app.post('/api/materials', (req: Request, res: Response) => {
  const matId =
    req.body?.id ||
    `mat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const existingIdx = db.materials.findIndex((m) => m.id === matId);
  if (existingIdx !== -1) {
    db.materials[existingIdx] = normalizeMaterialPayload({
      ...db.materials[existingIdx],
      ...req.body,
      id: matId,
    });
    saveDatabase(db);
    res.status(200).json(db.materials[existingIdx]);
    return;
  }
  const newMaterial: Material = normalizeMaterialPayload({
    ...req.body,
    id: matId,
  });
  db.materials.push(newMaterial);
  saveDatabase(db);
  res.status(201).json(newMaterial);
});

app.put('/api/materials/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = db.materials.findIndex((m) => m.id === id);
  if (idx === -1) {
    if (req.body && req.body.name && req.body.subjectId) {
      const upserted: Material = normalizeMaterialPayload({ ...req.body, id });
      db.materials.push(upserted);
      saveDatabase(db);
      res.json(upserted);
      return;
    }
    res.status(404).json({ error: 'Material not found' });
    return;
  }
  db.materials[idx] = normalizeMaterialPayload({ ...db.materials[idx], ...req.body, id });
  saveDatabase(db);
  res.json(db.materials[idx]);
});

app.delete('/api/materials/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const initialLen = db.materials.length;
  db.materials = db.materials.filter((m) => m.id !== id);
  if (db.materials.length < initialLen) {
    saveDatabase(db);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Material not found' });
  }
});

// --- 定期テスト課題 (Regular Test Tasks - 先生配信) ---
app.get('/api/tasks', (req: Request, res: Response) => {
  const grade = req.query.grade ? Number(req.query.grade) : undefined;
  const classRoom = req.query.classRoom as string | undefined;

  let results = db.tasks;
  if (grade !== undefined) {
    results = results.filter((t) => t.targetGrade === grade);
  }
  if (classRoom && classRoom !== '全クラス') {
    results = results.filter((t) => t.targetClass === '全クラス' || t.targetClass === classRoom);
  }
  res.json(results);
});

app.post('/api/tasks', (req: Request, res: Response) => {
  const newTask: RegularTestTask = {
    ...req.body,
    id: `rtt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  db.tasks.unshift(newTask);
  saveDatabase(db);
  res.status(201).json(newTask);
});

app.put('/api/tasks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = db.tasks.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  db.tasks[idx] = { ...db.tasks[idx], ...req.body, id };
  saveDatabase(db);
  res.json(db.tasks[idx]);
});

app.delete('/api/tasks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  db.tasks = db.tasks.filter((t) => t.id !== id);
  saveDatabase(db);
  res.json({ success: true });
});

// --- 生徒学習計画タスク (Student Tasks - 構造から作成・日割り計算) ---
app.get('/api/student-tasks', (req: Request, res: Response) => {
  const userId = req.query.userId as string | undefined;
  if (userId) {
    res.json(db.studentTasks.filter((t) => t.userId === userId));
  } else {
    res.json(db.studentTasks);
  }
});

app.post('/api/student-tasks', (req: Request, res: Response) => {
  const newTask: StudentTask = {
    ...req.body,
    id: `stask-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.studentTasks.unshift(newTask);
  saveDatabase(db);
  res.status(201).json(newTask);
});

app.put('/api/student-tasks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = db.studentTasks.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Student task not found' });
    return;
  }
  db.studentTasks[idx] = {
    ...db.studentTasks[idx],
    ...req.body,
    id,
    updatedAt: new Date().toISOString(),
  };
  saveDatabase(db);
  res.json(db.studentTasks[idx]);
});

app.patch('/api/student-tasks/:taskId/items/:itemId', (req: Request, res: Response) => {
  const { taskId, itemId } = req.params;
  const { isCompleted } = req.body;

  const tIdx = db.studentTasks.findIndex((t) => t.id === taskId);
  if (tIdx === -1) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const task = db.studentTasks[tIdx];
  const item = task.items.find((i) => i.id === itemId);
  if (!item) {
    res.status(404).json({ error: 'Task item not found' });
    return;
  }

  item.isCompleted = Boolean(isCompleted);
  item.completedAt = isCompleted ? new Date().toISOString() : undefined;
  task.updatedAt = new Date().toISOString();

  saveDatabase(db);
  res.json(task);
});

app.delete('/api/student-tasks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  db.studentTasks = db.studentTasks.filter((t) => t.id !== id);
  saveDatabase(db);
  res.json({ success: true });
});

// --- 学習記録 (Study Records) ---
app.get('/api/records', (req: Request, res: Response) => {
  const userId = req.query.userId as string | undefined;
  const startDate = req.query.startDate as string | undefined;
  const endDate = req.query.endDate as string | undefined;

  let results = db.records;
  if (userId) {
    results = results.filter((r) => r.userId === userId);
  }
  if (startDate && endDate) {
    results = results.filter((r) => r.date >= startDate && r.date <= endDate);
  }
  res.json(results);
});

app.post('/api/records', (req: Request, res: Response) => {
  const recordId = req.body.id || `rec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const createdAt = req.body.createdAt || new Date().toISOString();

  // 同一IDのレコードが既に存在する場合は重複登録を防ぎ既存データを返す
  const existingIndex = db.records.findIndex((r) => r.id === recordId);
  if (existingIndex !== -1) {
    res.status(200).json(db.records[existingIndex]);
    return;
  }

  const newRecord: StudyRecord = {
    ...req.body,
    id: recordId,
    createdAt,
  };
  db.records.unshift(newRecord);
  saveDatabase(db);
  res.status(201).json(newRecord);
});

app.delete('/api/records/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  db.records = db.records.filter((r) => r.id !== id);
  saveDatabase(db);
  res.json({ success: true });
});

// --- ユーザー & 認証 (Users & Auth + Cookie Session) ---
app.post('/api/auth/session', (req: Request, res: Response) => {
  const incoming = (req.body?.user || req.body) as Partial<User> | undefined;
  if (!incoming || !incoming.id) {
    res.status(400).json({ error: 'User id is required' });
    return;
  }

  const loginAuthEmail = (incoming.authEmail || incoming.email || '').trim();
  const normalizedAuthEmail = loginAuthEmail.toLowerCase();
  const isFixedAdmin = isFixedSystemAdminEmail(loginAuthEmail);

  // 1. まず UID (id) で既存ユーザーを検索（管理者が表示名やメールを変更しても同一アカウントとして扱う）
  let existingIndex = db.users.findIndex((u) => u.id === incoming.id);

  // 2. UID 未登録の場合のみ、認証メールまたはメールアドレスで既存登録を検索（管理者が事前登録したユーザーとの照合）
  if (existingIndex === -1 && normalizedAuthEmail) {
    existingIndex = db.users.findIndex(
      (u) =>
        (u.authEmail && u.authEmail.trim().toLowerCase() === normalizedAuthEmail) ||
        (u.email && u.email.trim().toLowerCase() === normalizedAuthEmail)
    );
  }

  let resolvedUser: User;
  if (existingIndex !== -1) {
    const existingUser = db.users[existingIndex];
    const oldId = existingUser.id;
    const nextId = incoming.id;

    // 旧仮ID（管理者事前作成ID等）からFirebase UIDへ切り替わる場合は関連データも移行
    if (oldId !== nextId) {
      for (const r of db.records) {
        if (r.userId === oldId) r.userId = nextId;
      }
      for (const st of db.studentTasks) {
        if (st.userId === oldId) st.userId = nextId;
      }
    }

    resolvedUser = {
      ...existingUser,
      id: nextId,
      authEmail: loginAuthEmail || existingUser.authEmail || existingUser.email,
      avatarUrl: incoming.avatarUrl || existingUser.avatarUrl,
      isGoogleAccount: incoming.isGoogleAccount ?? existingUser.isGoogleAccount ?? true,
      // 固定システムアカウントは常に 'system' を強制。それ以外は管理者の設定済みロールを優先保持。
      role: isFixedAdmin ? 'system' : existingUser.role || 'student',
    };
    db.users[existingIndex] = resolvedUser;
  } else {
    resolvedUser = {
      id: incoming.id,
      name: (incoming.name || '').trim() || (isFixedAdmin ? 'システム管理者' : '生徒'),
      email: (incoming.email || loginAuthEmail || '').trim(),
      authEmail: loginAuthEmail,
      role: isFixedAdmin ? 'system' : 'student',
      grade: isFixedAdmin ? undefined : incoming.grade ?? 2,
      classRoom: isFixedAdmin ? 'システム管理' : incoming.classRoom || '1組',
      studentNumber: isFixedAdmin ? undefined : incoming.studentNumber ?? 1,
      avatarUrl: incoming.avatarUrl || '',
      isGoogleAccount: Boolean(incoming.isGoogleAccount ?? true),
      profileInitialized: isFixedAdmin ? true : Boolean(incoming.profileInitialized ?? false),
      weeklyGoalMinutes: incoming.weeklyGoalMinutes || 900,
      focusSubjectId: incoming.focusSubjectId || 'math',
      ...(incoming.track ? { track: incoming.track } : {}),
      ...(Array.isArray(incoming.electiveSubjects)
        ? { electiveSubjects: incoming.electiveSubjects }
        : {}),
    };
    db.users.push(resolvedUser);
  }

  resolvedUser = sanitizeResolvedUser(resolvedUser);
  saveDatabase(db);
  setSessionCookie(req, res, {
    uid: resolvedUser.id,
    authEmail: resolvedUser.authEmail || resolvedUser.email,
    iat: Date.now(),
  });
  res.json({ user: resolvedUser });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  clearSessionCookie(req, res);
  res.json({ success: true });
});

app.get('/api/auth/me', (req: Request, res: Response) => {
  const session = getSessionFromRequest(req);
  const queryUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  const targetUserId = session?.uid || queryUserId;

  if (!targetUserId) {
    res.status(401).json({ user: null });
    return;
  }

  const found = db.users.find((u) => u.id === targetUserId);
  if (!found) {
    res.status(404).json({ user: null });
    return;
  }

  res.json(sanitizeResolvedUser(found));
});

app.get('/api/students', (_req: Request, res: Response) => {
  const DEMO_STUDENT_IDS = new Set(['student-002', 'student-003', 'student-004', 'student-005', 'student-006']);
  const DEMO_STUDENT_NAMES = new Set(['田中 陽翔', '伊藤 葵', '渡辺 蓮', '小林 結衣', '高橋 湊']);

  // デモ用サンプル生徒を確実に除外
  let students = db.users.filter((u) => {
    if (u.role !== 'student') return false;
    if (DEMO_STUDENT_IDS.has(u.id)) return false;
    if (DEMO_STUDENT_NAMES.has(u.name)) return false;
    return true;
  });

  // 学習記録が0件かつ名前が初期「生徒」かつメール未設定の完全未記入ダミー student-001 のみ除外
  const hasRecords = (uid: string) => db.records.some((r) => r.userId === uid);
  students = students.filter((s) => {
    if (s.id === 'student-001' && s.name === '生徒' && !s.email && !hasRecords('student-001')) {
      return false;
    }
    return true;
  });

  res.json(students);
});

app.get('/api/ranking', (req: Request, res: Response) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  let range = getFiscalYearRange();
  const rawFiscalYear = req.query.fiscalYear;
  if (rawFiscalYear !== undefined) {
    if (typeof rawFiscalYear !== 'string' || !/^\d{4}$/.test(rawFiscalYear.trim())) {
      res.status(400).json({ error: 'Invalid fiscalYear parameter' });
      return;
    }
    const parsedYear = Number(rawFiscalYear.trim());
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      res.status(400).json({ error: 'fiscalYear out of supported range' });
      return;
    }
    range = getFiscalYearRangeByYear(parsedYear);
  }

  const recordUserIds = new Set(db.records.map((r) => r.userId));
  const safeStudents: RankStudentInput[] = [];
  const validStudentIds = new Set<string>();

  for (const u of db.users) {
    if (u.role !== 'student') continue;
    if (DEMO_STUDENT_IDS.has(u.id) || DEMO_STUDENT_NAMES.has(u.name)) continue;
    if (u.id === 'student-001' && u.name === '生徒' && !u.email && !recordUserIds.has('student-001')) {
      continue;
    }
    validStudentIds.add(u.id);
    safeStudents.push({
      id: u.id,
      name: u.name || '生徒',
      grade: typeof u.grade === 'number' && Number.isFinite(u.grade) ? u.grade : undefined,
      classRoom: u.classRoom || undefined,
      avatarUrl: isSafeAvatarUrl(u.avatarUrl) ? u.avatarUrl.trim() : undefined,
    });
  }

  const safeRecords: RankRecordInput[] = [];
  const selfRecords: RankRecordInput[] = [];
  for (const r of db.records) {
    if (!r || !r.id || !r.userId || typeof r.date !== 'string') continue;
    if (r.date < range.startDate || r.date > range.endDate) continue;
    const stripped: RankRecordInput = {
      id: r.id,
      userId: r.userId,
      date: r.date,
      durationMinutes: Number.isFinite(Number(r.durationMinutes))
        ? Math.max(0, Math.floor(Number(r.durationMinutes)))
        : 0,
      createdAt: r.createdAt || undefined,
    };
    if (validStudentIds.has(r.userId)) {
      safeRecords.push(stripped);
    } else if (r.userId === session.uid) {
      selfRecords.push(stripped);
    }
  }

  const entries = buildRankingEntries(safeStudents, safeRecords, range);

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    fiscalYear: range.fiscalYear,
    startDate: range.startDate,
    endDate: range.endDate,
    students: safeStudents,
    records: safeRecords,
    selfRecords,
    entries,
  });
});

app.patch('/api/auth/profile', (req: Request, res: Response) => {
  const session = getSessionFromRequest(req);
  const { userId, role: _ignoredRole, ...updates } = req.body;
  const targetId = session?.uid || userId;
  if (!targetId) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const idx = db.users.findIndex((u) => u.id === targetId);
  if (idx !== -1) {
    const current = db.users[idx];
    const updated = sanitizeResolvedUser({
      ...current,
      ...updates,
      id: current.id,
      // 本人プロフィール保存ではロール昇格を防止（固定システムアカウントのみ 'system' を維持）
      role: current.role,
    });
    db.users[idx] = updated;
    saveDatabase(db);
    res.json(updated);
  } else {
    const newUser = sanitizeResolvedUser({
      id: targetId,
      name: updates.name || '生徒',
      email: updates.email || '',
      authEmail: updates.authEmail || updates.email || '',
      role: 'student',
      grade: updates.grade,
      classRoom: updates.classRoom,
      studentNumber: updates.studentNumber,
      weeklyGoalMinutes: updates.weeklyGoalMinutes || 900,
      focusSubjectId: updates.focusSubjectId || 'math',
      isGoogleAccount: Boolean(updates.isGoogleAccount),
      profileInitialized: Boolean(updates.profileInitialized),
      ...updates,
    });
    db.users.push(newUser);
    saveDatabase(db);
    res.json(newUser);
  }
});

// ユーザー・名簿同期 (Google アカウント連携や生徒・教員名簿更新)
app.post('/api/users/sync', (req: Request, res: Response) => {
  const { oldId, ...user } = req.body;
  if (!user || !user.id) {
    res.status(400).json({ error: 'User id is required' });
    return;
  }

  if (oldId && oldId !== user.id) {
    for (const r of db.records) {
      if (r.userId === oldId) r.userId = user.id;
    }
    for (const st of db.studentTasks) {
      if (st.userId === oldId) st.userId = user.id;
    }
    db.users = db.users.filter((u) => u.id !== oldId);
  }

  const idx = db.users.findIndex((u) => u.id === user.id);
  if (idx !== -1) {
    db.users[idx] = sanitizeResolvedUser({ ...db.users[idx], ...user, id: user.id });
  } else {
    db.users.push(sanitizeResolvedUser(user as User));
  }
  saveDatabase(db);
  res.json(db.users.find((u) => u.id === user.id));
});

app.post('/api/students', (req: Request, res: Response) => {
  const student: User = sanitizeResolvedUser({
    ...req.body,
    role: 'student',
    id: req.body.id || `student-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
  });
  const idx = db.users.findIndex((u) => u.id === student.id);
  if (idx !== -1) {
    db.users[idx] = { ...db.users[idx], ...student };
  } else {
    db.users.push(student);
  }
  saveDatabase(db);
  res.status(201).json(student);
});

// --- システム管理者用 ユーザー管理 API ---
app.get('/api/users', (_req: Request, res: Response) => {
  res.json(db.users.map(sanitizeResolvedUser));
});

app.put('/api/users/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) {
    const newUser = sanitizeResolvedUser({
      id,
      name: req.body.name || 'ユーザー',
      email: req.body.email || '',
      authEmail: req.body.authEmail || req.body.email || '',
      role: req.body.role || 'student',
      grade: req.body.grade,
      classRoom: req.body.classRoom,
      studentNumber: req.body.studentNumber,
      weeklyGoalMinutes: req.body.weeklyGoalMinutes || 900,
      focusSubjectId: req.body.focusSubjectId || 'math',
      isGoogleAccount: Boolean(req.body.isGoogleAccount),
      profileInitialized: Boolean(req.body.profileInitialized ?? true),
      ...req.body,
    });
    db.users.push(newUser);
    saveDatabase(db);
    res.json(newUser);
    return;
  }

  const updated = sanitizeResolvedUser({
    ...db.users[idx],
    ...req.body,
    id,
  });
  db.users[idx] = updated;
  saveDatabase(db);
  res.json(updated);
});

app.delete('/api/users/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const target = db.users.find((u) => u.id === id);
  if (target && (isFixedSystemAdminEmail(target.authEmail) || isFixedSystemAdminEmail(target.email))) {
    res.status(403).json({ error: '固定システムアカウントは削除できません。' });
    return;
  }
  const initialLen = db.users.length;
  db.users = db.users.filter((u) => u.id !== id);
  if (db.users.length < initialLen) {
    saveDatabase(db);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

// --- 全端末自動設定共有 (Supabase / サーバー環境) ---
const DEFAULT_SUPABASE_URL = 'https://kgiszkybhakkwoxmkxnh.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtnaXN6a3liaGFra3dveG1reG5oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1NjgyMDcsImV4cCI6MjEwODE0NDIwN30.rCKWekBKXlw9gvzgUfsXGT8rs3P4CxAgqWhgJZnX6lo';

function sanitizeUrl(raw: string): string {
  if (!raw) return '';
  return raw.trim().replace(/\/+\$0\/?$/i, '').replace(/\/\$0$/i, '').replace(/\/+$/, '');
}

app.get('/api/config', (_req: Request, res: Response) => {
  let url = sanitizeUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '');
  let anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

  if (!url || url.includes('yourapp-') || url.includes('ai-studio-tulips')) {
    url = DEFAULT_SUPABASE_URL;
  }
  if (!anonKey || anonKey.includes('ey.......') || anonKey.includes('tulips_default')) {
    anonKey = DEFAULT_SUPABASE_ANON_KEY;
  }

  res.json({
    supabaseUrl: url,
    supabaseAnonKey: anonKey,
  });
});

app.post('/api/config', (req: Request, res: Response) => {
  const { supabaseUrl, supabaseAnonKey } = req.body;
  if (supabaseUrl !== undefined) {
    process.env.VITE_SUPABASE_URL = sanitizeUrl(String(supabaseUrl));
  }
  if (supabaseAnonKey !== undefined) {
    process.env.VITE_SUPABASE_ANON_KEY = String(supabaseAnonKey).trim();
  }
  res.json({
    success: true,
    supabaseUrl: process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL,
    supabaseAnonKey: process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY,
  });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    // --- 本番環境静的ファイル配信 (Vite dist/) ---
    const distPath = path.join(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            if (
              filePath.endsWith('index.html') ||
              filePath.endsWith('sw.js') ||
              filePath.endsWith('.webmanifest') ||
              filePath.endsWith('.json')
            ) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
              res.setHeader('Pragma', 'no-cache');
              res.setHeader('Expires', '0');
            }
          },
        })
      );
      app.get('*', (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } else {
    // --- 開発環境 Vite ミドルウェア統合 ---
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // サーバー起動
  httpServer.listen(PORT, HOST, () => {
    console.log(`[ConoHa Server] Server running on http://${HOST}:${PORT}`);
    console.log(`[ConoHa Server] Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`[ConoHa Server] Database storage: ${DB_FILE}`);
  });
}

startServer().catch((err) => {
  console.error('[ConoHa Server] Failed to start server:', err);
  process.exit(1);
});

export default app;
