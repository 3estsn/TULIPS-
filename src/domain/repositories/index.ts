/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ComprehensiveStatistics,
  Material,
  MaterialPreset,
  MaterialPresetId,
  RegularTestTask,
  StudentTask,
  StudyRecord,
  Subject,
  User,
  UserMaterialCategory,
  UserMaterialVisibility,
  UserRole,
} from '../models/index.ts';

/**
 * 学習記録リポジトリのインターフェイス (DDD Repository Interface)
 * ConoHa サーバー (Node.js+Express) / LocalStorage / Firebase の
 * いずれのバックエンド・データベース構成でも差し替え可能に設計。
 */
export interface IStudyRecordRepository {
  /** 指定ユーザーの全学習記録を取得 */
  getRecordsByUser(userId: string): Promise<StudyRecord[]>;

  /** 指定ユーザーの指定日付範囲の学習記録を取得 */
  getRecordsByDateRange(userId: string, startDate: string, endDate: string): Promise<StudyRecord[]>;

  /** 先生用: 全生徒の学習記録を取得 */
  getAllRecords(): Promise<StudyRecord[]>;

  /** 新しい学習記録を保存 */
  addRecord(record: Omit<StudyRecord, 'id' | 'createdAt'>): Promise<StudyRecord>;

  /** 学習記録を削除 */
  deleteRecord(id: string): Promise<boolean>;

  /** ユーザーの統計情報を算出（ホームおよび統計画面で使用） */
  calculateStatistics(userId: string, targetDate?: string): Promise<ComprehensiveStatistics>;
}

/**
 * 定期テスト課題リポジトリのインターフェイス (DDD Repository Interface)
 * 先生が打ち込んだ定期テスト課題範囲を保存・取得・更新・削除する。
 */
export interface ITaskRepository {
  /** 課題一覧を取得（学年・クラスで絞り込み可能） */
  getTasks(filter?: { grade?: number; classRoom?: string }): Promise<RegularTestTask[]>;

  /** 指定IDの課題を取得 */
  getTaskById(id: string): Promise<RegularTestTask | null>;

  /** 先生が新しい定期テスト課題を作成 */
  addTask(task: Omit<RegularTestTask, 'id' | 'createdAt'>): Promise<RegularTestTask>;

  /** 定期テスト課題を更新 */
  updateTask(id: string, updates: Partial<Omit<RegularTestTask, 'id' | 'createdAt'>>): Promise<RegularTestTask>;

  /** 定期テスト課題を削除 */
  deleteTask(id: string): Promise<boolean>;
}

/**
 * 生徒学習タスクリポジトリのインターフェイス (DDD Repository Interface)
 * 参考書・問題集の構造から作成したタスク、完了チェック、日割りノルマ管理を行う。
 */
export interface IStudentTaskRepository {
  /** ユーザーの全タスクを取得 */
  getTasksByUser(userId: string): Promise<StudentTask[]>;

  /** 先生・管理用: 全生徒の学習タスクを取得 */
  getAllTasks(): Promise<StudentTask[]>;

  /** 指定IDのタスクを取得 */
  getTaskById(id: string): Promise<StudentTask | null>;

  /** 新しいタスクを追加 */
  addTask(task: Omit<StudentTask, 'id' | 'createdAt' | 'updatedAt'>): Promise<StudentTask>;

  /** タスクを更新 */
  updateTask(id: string, updates: Partial<Omit<StudentTask, 'id' | 'createdAt'>>): Promise<StudentTask>;

  /** タスク内アイテムの完了・未完了をトグル */
  toggleItemCompletion(taskId: string, itemId: string, isCompleted: boolean): Promise<StudentTask>;

  /** タスクを削除 */
  deleteTask(id: string): Promise<boolean>;
}

/**
 * 教材・科目リポジトリのインターフェイス (DDD Repository Interface)
 */
export interface IMaterialRepository {
  /** 全科目リストを取得 */
  getSubjects(): Promise<Subject[]>;

  /** 教材一覧を取得（科目別フィルタ可） */
  getMaterials(subjectId?: string): Promise<Material[]>;

  /** 教材を新規登録 */
  addMaterial(material: Omit<Material, 'id'>): Promise<Material>;

  /** 教材情報・構造（章節・連番）を更新 */
  updateMaterial(id: string, updates: Partial<Omit<Material, 'id'>>): Promise<Material>;

  /** 教材を削除 */
  deleteMaterial(id: string): Promise<boolean>;
}

/**
 * アカウント別ユーザー定義教材カテゴリリポジトリのインターフェイス
 * 1つの教材を複数カテゴリ（教科自動分類＋ユーザー独自カテゴリ）へ同時所属可能。
 */
export interface IUserMaterialCategoryRepository {
  /** 指定ユーザーの独自カテゴリ一覧を取得 */
  getCategories(userId: string): Promise<UserMaterialCategory[]>;

  /** 新しいユーザー定義カテゴリを作成 */
  createCategory(
    userId: string,
    input: { name: string; color?: string; sortOrder?: number; materialIds?: string[] }
  ): Promise<UserMaterialCategory>;

  /** カテゴリ名・色・並び順・所属教材リストを更新 */
  updateCategory(
    userId: string,
    categoryId: string,
    updates: Partial<Pick<UserMaterialCategory, 'name' | 'color' | 'sortOrder' | 'materialIds'>>
  ): Promise<UserMaterialCategory>;

  /** ユーザー定義カテゴリを削除（教材本体は保持） */
  deleteCategory(userId: string, categoryId: string): Promise<boolean>;
}

/**
 * 教材プリセット（固定16ブロック）リポジトリのインターフェイス
 */
export interface IMaterialPresetRepository {
  /** 保存済みプリセット一覧を取得（未保存時は hasSaved: false） */
  getPresets(): Promise<{ presets: MaterialPreset[]; hasSaved: boolean }>;

  /** リアルタイム購読（Firestore onSnapshot ＋ オフライン/デモ用キャッシュ同期） */
  subscribePresets(
    onUpdate: (payload: { presets: MaterialPreset[]; hasSaved: boolean }) => void,
    onError?: (error: unknown) => void
  ): () => void;

  /** 単一プリセットブロックを更新（必要に応じて初回移行用に全ブロックを同時確定） */
  savePreset(
    presetId: MaterialPresetId,
    materialIds: string[],
    seedAllPresets?: readonly MaterialPreset[]
  ): Promise<MaterialPreset[]>;

  /** 複数プリセットブロックをバッチ保存（初回移行確定・教材削除時のクリーンアップ用） */
  savePresetsBatch(
    entries: readonly { id: MaterialPresetId; materialIds: string[] }[]
  ): Promise<MaterialPreset[]>;
}

/**
 * 生徒別・学校指定教材の表示カスタマイズ差分リポジトリのインターフェイス
 */
export interface IUserMaterialVisibilityRepository {
  /** 指定ユーザーの表示差分を取得 */
  getVisibility(userId: string): Promise<UserMaterialVisibility>;

  /** リアルタイム購読 */
  subscribeVisibility(
    userId: string,
    onUpdate: (visibility: UserMaterialVisibility) => void,
    onError?: (error: unknown) => void
  ): () => void;

  /** 表示差分（追加ID・非表示ID）を保存 */
  saveVisibility(
    userId: string,
    input: { addedSchoolMaterialIds: string[]; hiddenSchoolMaterialIds: string[] }
  ): Promise<UserMaterialVisibility>;
}

/**
 * 認証・ユーザー管理リポジトリのインターフェイス (DDD Repository Interface)
 * Firebase Auth / Supabase Auth / LocalAuth の統一抽象化。
 */
export interface IAuthRepository {
  /** 現在ログイン中のユーザー情報を取得 */
  getCurrentUser(): Promise<User | null>;

  /** Google アカウントでログイン (Firebase Auth プロバイダ等と連携) */
  loginWithGoogle(intendedRole?: UserRole): Promise<User>;

  /** ログアウト */
  logout(): Promise<void>;

  /** 生徒と先生のロールを切り替える */
  switchRole(role: UserRole): Promise<User>;

  /** プロフィール（氏名、学年、クラス、出席番号など）の更新 */
  updateProfile(updates: Partial<Omit<User, 'id' | 'email'>>): Promise<User>;

  /** 先生用: 生徒一覧の取得 */
  getStudentsList(): Promise<User[]>;

  /** システム管理者用: 全ユーザー（生徒/先生/システム）一覧の取得 */
  getAllUsers(): Promise<User[]>;

  /** システム管理者用: 他アカウント情報の編集（ロール、学年、クラス、出席番号、メールアドレス等） */
  updateAnyUser(userId: string, updates: Partial<User>): Promise<User>;

  /** システム管理者用: アカウントの削除 */
  deleteUser(userId: string): Promise<boolean>;
}
