/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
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

app.post('/api/materials', (req: Request, res: Response) => {
  const matId =
    req.body?.id ||
    `mat-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const existingIdx = db.materials.findIndex((m) => m.id === matId);
  if (existingIdx !== -1) {
    db.materials[existingIdx] = { ...db.materials[existingIdx], ...req.body, id: matId };
    saveDatabase(db);
    res.status(200).json(db.materials[existingIdx]);
    return;
  }
  const newMaterial: Material = {
    ...req.body,
    id: matId,
  };
  db.materials.push(newMaterial);
  saveDatabase(db);
  res.status(201).json(newMaterial);
});

app.put('/api/materials/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const idx = db.materials.findIndex((m) => m.id === id);
  if (idx === -1) {
    if (req.body && req.body.name && req.body.subjectId) {
      const upserted: Material = { ...req.body, id };
      db.materials.push(upserted);
      saveDatabase(db);
      res.json(upserted);
      return;
    }
    res.status(404).json({ error: 'Material not found' });
    return;
  }
  db.materials[idx] = { ...db.materials[idx], ...req.body, id };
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
