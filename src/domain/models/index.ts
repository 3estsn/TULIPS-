/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'student' | 'teacher' | 'system';

export const FIXED_SYSTEM_ADMIN_EMAIL = '3es.tsn@gmail.com';

export function isFixedSystemAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === FIXED_SYSTEM_ADMIN_EMAIL.toLowerCase();
}

export interface User {
  id: string;
  name: string;
  email: string;
  authEmail?: string; // Google認証時の実メールアドレス（管理者が表示用emailを変更しても識別可能にする）
  role: UserRole;
  grade?: number; // 1, 2, 3
  classRoom?: string; // "1組", "2組" など
  studentNumber?: number; // 出席番号
  avatarUrl?: string;
  isGoogleAccount?: boolean;
  profileInitialized?: boolean; // 初回Googleログイン時のプロフィール初期確認済みフラグ
  weeklyGoalMinutes?: number; // 1週間の目標学習時間（分）
  focusSubjectId?: string; // 重視する科目ID
}

export type SubjectCategory = 'japanese' | 'math' | 'english' | 'science' | 'social' | 'info' | 'other';

export interface Subject {
  id: string;
  name: string;
  category: SubjectCategory;
  color: string;
}

export type MaterialItemType = 'numbered' | 'page';
export type MaterialCategory = 'workbook' | 'textbook';

export interface MaterialUnitItem {
  id: string;
  type: MaterialItemType; // 連番型 (例題1〜45等) or ページ型 (p.10〜25)
  label: string;          // 例: "例題 1", "問 3", "p.42", "Step 1"
  itemNumber?: number;    // ソート・連番用
  page?: number;          // 該当ページ
}

export interface MaterialSection {
  id: string;
  title: string;          // 例: "第1節 2次方程式とその解"
  items: MaterialUnitItem[];
}

export interface MaterialChapter {
  id: string;
  chapterNumber?: number;
  title: string;          // 例: "第1章 数と式"
  pageStart?: number;
  pageEnd?: number;
  sections: MaterialSection[];
}

export interface MaterialStructure {
  materialCategory?: MaterialCategory; // 演習教材('workbook') or 教科書('textbook')
  itemTypeDefault?: MaterialItemType;  // デフォルト項目種別
  prefixDefault?: string;              // デフォルト接頭辞 (例: "例題", "問", "Step")
  suffixDefault?: string;              // デフォルト接尾辞 (例: "番", "")
  pageStart?: number;                  // 教材全体の開始ページ
  pageEnd?: number;                    // 教材全体の終了ページ
  chapters: MaterialChapter[];
}

export interface Material {
  id: string;
  subjectId: string;
  name: string;
  isDefault?: boolean;
  materialCategory?: MaterialCategory;
  imageUrl?: string;
  isbn?: string;
  targetGrades?: number[]; // 表示対象の生徒学年 (例: [1], [1, 2], [1, 2, 3])
  createdByUserId?: string;
  createdByRole?: UserRole;
  structure?: MaterialStructure;
}

/**
 * 教材種別を判定（教科書はタスク登録対象外、参考書・問題集などの演習教材のみ対象）
 */
export function getMaterialCategory(material?: Partial<Material> | null): MaterialCategory {
  if (!material) return 'workbook';
  if (material.materialCategory) return material.materialCategory;
  if (material.structure?.materialCategory) return material.structure.materialCategory;
  const name = material.name || '';
  if (
    name.includes('教科書') &&
    !name.includes('問題集') &&
    !name.includes('ワーク') &&
    !name.includes('演習') &&
    !name.includes('プリント')
  ) {
    return 'textbook';
  }
  return 'workbook';
}

export function isPracticeMaterial(material?: Partial<Material> | null): boolean {
  return getMaterialCategory(material) === 'workbook';
}

/**
 * 教員・学校が登録した標準教材（生徒側で削除不可）かどうかを判定
 */
export function isTeacherManagedMaterial(material?: Partial<Material> | null): boolean {
  if (!material) return false;
  if (material.isDefault) return true;
  if (material.createdByRole === 'teacher' || material.createdByRole === 'system') return true;
  return false;
}

/**
 * 生徒の「記録する」等に教材を表示すべきかを判定
 * - 教員・標準教材: targetGrades に生徒の学年が含まれる場合のみ表示（未指定時は全学年共通）
 * - 生徒個人追加教材: 本人が追加したもののみ表示
 */
export function canUserViewMaterialInRecord(
  material: Material,
  user?: Pick<User, 'id' | 'role' | 'grade'> | null
): boolean {
  if (!user) return true;
  const isTeacherManaged = isTeacherManagedMaterial(material);

  if (user.role === 'student') {
    if (isTeacherManaged) {
      const grades = material.targetGrades;
      if (Array.isArray(grades) && grades.length > 0) {
        const studentGrade = Number(user.grade);
        if (!Number.isFinite(studentGrade) || studentGrade < 1) return false;
        return grades.includes(studentGrade);
      }
      return true;
    }
    if (material.createdByUserId) {
      return material.createdByUserId === user.id;
    }
    return true;
  }

  // 教員・システム管理者
  if (isTeacherManaged) return true;
  if (material.createdByUserId) {
    return material.createdByUserId === user.id;
  }
  return true;
}

/**
 * ユーザーが教材を削除できるかを判定（教員/標準教材は生徒側で削除不可）
 */
export function canUserDeleteMaterial(
  material: Material,
  user?: Pick<User, 'id' | 'role'> | null
): boolean {
  if (!user) return false;
  if (user.role === 'teacher' || user.role === 'system') return true;
  if (isTeacherManagedMaterial(material)) return false;
  if (material.createdByUserId && material.createdByUserId !== user.id) return false;
  return true;
}

export function formatTargetGradesLabel(targetGrades?: number[]): string {
  if (!Array.isArray(targetGrades) || targetGrades.length === 0) {
    return '全学年';
  }
  const unique = Array.from(new Set(targetGrades.filter((g) => g >= 1 && g <= 3))).sort(
    (a, b) => a - b
  );
  if (unique.length === 0 || unique.length === 3) {
    return '全学年';
  }
  return unique.map((g) => `${g}年`).join('・');
}

export const USER_CATEGORY_COLOR_PALETTE = [
  '#22c55e', // グリーン（参考画像のデフォルト風）
  '#3b82f6', // ブルー
  '#f59e0b', // アンバー
  '#ef4444', // レッド
  '#8b5cf6', // パープル
  '#06b6d4', // シアン
  '#ec4899', // ピンク
  '#64748b', // スレート
] as const;

export interface UserMaterialCategory {
  id: string;
  userId: string;
  name: string;
  color: string; // #RRGGBB
  sortOrder: number;
  materialIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type StudyMethod = 'manual' | 'timer_countup' | 'timer_countdown';

export interface StudyRecord {
  id: string;
  userId: string;
  subjectId: string;
  materialId: string;
  materialName: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  notes?: string;
  method: StudyMethod;
  createdAt: string; // ISO 8601
}

/**
 * 定期テスト課題の演習教材別・構造化範囲指定
 */
export interface RegularTestTargetScope {
  materialId: string;
  materialName?: string;
  chapterIds?: string[];
  sectionIds?: string[];
  itemIds?: string[];
  rangeStart?: number;
  rangeEnd?: number;
  label?: string;
}

/**
 * 定期テスト課題（先生が設定し生徒が確認する課題範囲）
 */
export interface RegularTestTask {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string; // 例: "1学期期末考査", "2学期中間考査", "学年末考査"
  subjectId: string;
  targetGrade: number; // 1, 2, 3
  targetClass: string; // "全クラス", "1組", "2組" など
  scope: string; // 例: "教科書 p.45〜p.92、問題集『チャート式』例題40〜85、プリントNo.1〜8"
  deadline: string; // YYYY-MM-DD
  notes?: string; // 補足注意事項（例: "ワークは別冊解答を外してノートに途中式を記入して提出"）
  createdAt: string;
  materialIds?: string[]; // 関連する教材ID
  targetScopes?: RegularTestTargetScope[]; // 演習教材ごとの構造化範囲
}

/**
 * 生徒が教材構造から作成した学習タスク項目
 */
export interface StudentTaskItem {
  id: string;
  materialItemId?: string; // 教材マスタの項目ID
  label: string;           // 例: "例題 12", "p.45"
  chapterTitle?: string;
  sectionTitle?: string;
  page?: number;
  isCompleted: boolean;
  completedAt?: string;    // 完了日時 ISO
}

/**
 * 生徒が設定する学習タスク（定期テストや日々の課題対策）
 */
export interface StudentTask {
  id: string;
  userId: string;
  title: string;             // 例: "2学期期末考査 青チャート対策"
  subjectId: string;
  materialId: string;
  materialName: string;
  regularTestTaskId?: string; // 先生の定期テスト課題との紐付け
  deadline: string;          // YYYY-MM-DD
  bufferDays: number;        // 予備日数 (デフォルト 1〜2日)
  items: StudentTaskItem[];
  createdAt: string;
  updatedAt: string;
}

/**
 * 1日の推奨ノルマ計算結果
 */
export interface TaskPaceInfo {
  taskId: string;
  taskTitle: string;
  totalItems: number;
  completedItems: number;
  remainingItems: number;
  daysRemaining: number;      // 締切までの実日数 (今日含む)
  bufferDays: number;         // 予備日数
  effectiveStudyDays: number; // 予備日を除いた学習可能日数 (最低1日)
  dailyQuota: number;         // 本日こなすべき推奨個数 (Math.ceil(remainingItems / effectiveStudyDays))
  isCompleted: boolean;       // 全問完了したか
  isInBufferPeriod: boolean;  // 予備日期間に突入しているか (残り日数 <= bufferDays かつ未完了あり)
  isOverdue: boolean;         // 期日超過
  todayItems: StudentTaskItem[]; // 今日やるべき推奨未完了アイテムリスト
}

/**
 * 期日と予備日を考慮した日割りペース計算
 */
export function calculateTaskPace(task: StudentTask, referenceDate: string = new Date().toISOString().split('T')[0]): TaskPaceInfo {
  const totalItems = task.items.length;
  const completedItems = task.items.filter((i) => i.isCompleted).length;
  const remainingItems = totalItems - completedItems;
  const isCompleted = remainingItems === 0;

  // 日数計算
  const refDateObj = new Date(referenceDate + 'T00:00:00');
  const deadlineObj = new Date(task.deadline + 'T00:00:00');
  const diffTime = deadlineObj.getTime() - refDateObj.getTime();
  const daysRemaining = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1; // 当日を含めるため +1

  const isOverdue = daysRemaining < 1 && !isCompleted;
  const bufferDays = Math.max(0, task.bufferDays || 0);

  // 実質学習可能日数（予備日を差し引く、ただし最低1日）
  let effectiveStudyDays: number;
  let isInBufferPeriod = false;

  if (daysRemaining <= 0) {
    effectiveStudyDays = 1;
  } else if (daysRemaining <= bufferDays) {
    // すでに予備日期間に入っている
    isInBufferPeriod = true;
    effectiveStudyDays = Math.max(1, daysRemaining);
  } else {
    effectiveStudyDays = Math.max(1, daysRemaining - bufferDays);
  }

  // 1日のノルマ計算
  const dailyQuota = isCompleted ? 0 : Math.ceil(remainingItems / effectiveStudyDays);

  // 本日推奨の未完了アイテム（未完了アイテムの先頭からdailyQuota個）
  const uncompletedItems = task.items.filter((i) => !i.isCompleted);
  const todayItems = uncompletedItems.slice(0, dailyQuota);

  return {
    taskId: task.id,
    taskTitle: task.title,
    totalItems,
    completedItems,
    remainingItems,
    daysRemaining,
    bufferDays,
    effectiveStudyDays,
    dailyQuota,
    isCompleted,
    isInBufferPeriod,
    isOverdue,
    todayItems,
  };
}

/**
 * 集計・統計情報モデル
 */
export interface StudyPeriodStats {
  totalMinutes: number;
  averageMinutesPerDay: number;
  activeDaysCount: number;
}

export interface ComprehensiveStatistics {
  streakDays: number;
  // ホームで表示する今週の情報
  thisWeek: {
    totalMinutes: number;
    averageMinutesPerDay: number;
    dailyBreakdown: {
      day: string;
      date: string;
      minutes: number;
      subjectsBreakdown: { subjectId: string; subjectName: string; color: string; minutes: number }[];
    }[]; // 月〜日
  };
  // 統計画面で表示する追加指標
  today: {
    totalMinutes: number;
    averageMinutesPerDay: number; // 今日1日の学習時間と同値
  };
  thisMonth: {
    totalMinutes: number;
    averageMinutesPerDay: number;
  };
  thisFiscalYear: {
    // 高校の年度（4月1日〜翌年3月31日）
    totalMinutes: number;
    averageMinutesPerDay: number;
  };
  cumulative: {
    // 累計
    totalMinutes: number;
    averageMinutesPerDay: number;
  };
  subjectBreakdown: {
    subjectId: string;
    subjectName: string;
    color: string;
    minutes: number;
    percentage: number;
  }[];
}
