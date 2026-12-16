/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { diffIsoDays, getJstTodayIso, toJstDateString } from '../../utils/jstDate.ts';

export type UserRole = 'student' | 'teacher' | 'system';

export const FIXED_SYSTEM_ADMIN_EMAIL = '3es.tsn@gmail.com';

export function isFixedSystemAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === FIXED_SYSTEM_ADMIN_EMAIL.toLowerCase();
}

export type StudentTrack = 'humanities' | 'science' | 'undecided';
export type MaterialTargetTrack = 'humanities' | 'science';

export interface ElectiveSubjectOption {
  id: string;
  label: string;
  subjectId: string;
  recommendedTracks: MaterialTargetTrack[];
  curriculumGroup: 'grade1_core' | 'track_choice' | 'extra';
}

export const ELECTIVE_SUBJECT_OPTIONS: readonly ElectiveSubjectOption[] = [
  // 1年次共通・理科/社会基礎
  { id: 'biology', label: '生物', subjectId: 'science', recommendedTracks: ['science'], curriculumGroup: 'track_choice' },
  { id: 'physics', label: '物理', subjectId: 'science', recommendedTracks: ['science'], curriculumGroup: 'track_choice' },
  { id: 'chemistry', label: '化学', subjectId: 'science', recommendedTracks: ['humanities', 'science'], curriculumGroup: 'grade1_core' },
  { id: 'geography', label: '地理', subjectId: 'social', recommendedTracks: ['science'], curriculumGroup: 'grade1_core' },
  { id: 'modern_history', label: '歴史総合', subjectId: 'social', recommendedTracks: ['humanities', 'science'], curriculumGroup: 'grade1_core' },
  { id: 'public_civics', label: '公共', subjectId: 'social', recommendedTracks: ['humanities', 'science'], curriculumGroup: 'grade1_core' },
  // 2・3年 文系/理系 選択科目
  { id: 'japanese_history', label: '日本史', subjectId: 'social', recommendedTracks: ['humanities'], curriculumGroup: 'track_choice' },
  { id: 'world_history', label: '世界史', subjectId: 'social', recommendedTracks: ['humanities'], curriculumGroup: 'track_choice' },
  { id: 'politics_economics', label: '政治・経済', subjectId: 'social', recommendedTracks: ['humanities'], curriculumGroup: 'track_choice' },
  // その他・発展選択科目
  { id: 'math_3c', label: '数学III・C', subjectId: 'math', recommendedTracks: ['science'], curriculumGroup: 'extra' },
  { id: 'earth_science', label: '地学', subjectId: 'science', recommendedTracks: ['humanities', 'science'], curriculumGroup: 'extra' },
  { id: 'ethics', label: '倫理', subjectId: 'social', recommendedTracks: ['humanities'], curriculumGroup: 'extra' },
];

export const SCHOOL_CURRICULUM = {
  grade1: {
    coreSubjectNames: ['国語', '英語', '数学', '生物', '物理', '地理', '歴史総合', '公共'] as readonly string[],
    autoElectiveIds: ['biology', 'physics', 'geography', 'modern_history', 'public_civics'] as readonly string[],
  },
  grade23: {
    commonSubjectNames: ['国語', '英語', '数学'] as readonly string[],
    humanities: {
      commonSubjectNames: ['国語', '英語', '数学', '化学', '政治・経済'] as readonly string[],
      autoElectiveIds: ['chemistry', 'politics_economics'] as readonly string[],
      exclusiveElectiveIds: ['japanese_history', 'world_history'] as readonly string[],
    },
    science: {
      commonSubjectNames: ['国語', '英語', '数学', '化学', '地理'] as readonly string[],
      autoElectiveIds: ['chemistry', 'geography'] as readonly string[],
      exclusiveElectiveIds: ['biology', 'physics'] as readonly string[],
    },
  },
  extraElectiveIds: ['math_3c', 'earth_science', 'ethics'] as readonly string[],
} as const;

export interface User {
  id: string;
  name: string;
  email: string;
  authEmail?: string; // Google認証時の実メールアドレス（管理者が表示用emailを変更しても識別可能にする）
  role: UserRole;
  grade?: number; // 1, 2, 3
  classRoom?: string; // "1組", "2組" など
  studentNumber?: number; // 出席番号
  track?: StudentTrack; // 文理選択 ('humanities' | 'science' | 'undecided')
  electiveSubjects?: string[]; // 選択科目IDの配列 (ELECTIVE_SUBJECT_OPTIONS)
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
  targetTracks?: MaterialTargetTrack[]; // 対象文理 (未指定・空・両方=文理共通, ['humanities']=文系, ['science']=理系)
  targetElectiveSubjects?: string[]; // 対象選択科目 (未指定・空=全生徒共通)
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
 * 導入校の学年・文理カリキュラムを踏まえた「実質履修中の選択科目ID」を返す
 */
export function getEffectiveStudentElectives(
  user?: Pick<User, 'grade' | 'track' | 'electiveSubjects'> | null
): string[] {
  const explicit = Array.isArray(user?.electiveSubjects)
    ? user.electiveSubjects.filter(Boolean)
    : [];
  const merged = new Set<string>(explicit);
  const grade = Number(user?.grade);

  if (grade === 1) {
    for (const id of SCHOOL_CURRICULUM.grade1.autoElectiveIds) {
      merged.add(id);
    }
    return Array.from(merged);
  }

  if (user?.track === 'humanities') {
    for (const id of SCHOOL_CURRICULUM.grade23.humanities.autoElectiveIds) {
      merged.add(id);
    }
  } else if (user?.track === 'science') {
    for (const id of SCHOOL_CURRICULUM.grade23.science.autoElectiveIds) {
      merged.add(id);
    }
  }

  return Array.from(merged);
}

/**
 * 学年または文理の切替時に、導入校カリキュラムに沿って文理・選択科目配列を整形する
 */
export function applyCurriculumForGradeAndTrack(
  nextGrade: number | undefined,
  nextTrack: StudentTrack,
  currentElectives: string[] = [],
  prevGrade?: number
): { track: StudentTrack; electiveSubjects: string[] } {
  const extras = currentElectives.filter((id) =>
    (SCHOOL_CURRICULUM.extraElectiveIds as readonly string[]).includes(id)
  );

  if (Number(nextGrade) === 1) {
    return {
      track: 'undecided',
      electiveSubjects: Array.from(
        new Set([...SCHOOL_CURRICULUM.grade1.autoElectiveIds, ...extras])
      ),
    };
  }

  if (nextTrack === 'humanities') {
    const pickedExclusive = currentElectives.find((id) =>
      (SCHOOL_CURRICULUM.grade23.humanities.exclusiveElectiveIds as readonly string[]).includes(id)
    );
    return {
      track: 'humanities',
      electiveSubjects: Array.from(
        new Set([
          ...SCHOOL_CURRICULUM.grade23.humanities.autoElectiveIds,
          ...(pickedExclusive ? [pickedExclusive] : []),
          ...extras,
        ])
      ),
    };
  }

  if (nextTrack === 'science') {
    const pickedExclusive = currentElectives.find((id) =>
      (SCHOOL_CURRICULUM.grade23.science.exclusiveElectiveIds as readonly string[]).includes(id)
    );
    return {
      track: 'science',
      electiveSubjects: Array.from(
        new Set([
          ...SCHOOL_CURRICULUM.grade23.science.autoElectiveIds,
          ...(pickedExclusive ? [pickedExclusive] : []),
          ...extras,
        ])
      ),
    };
  }

  // 1年 -> 2/3年(文理未選択)へ移行した場合は1年共通バンドルを外して未設定状態に戻す
  if (Number(prevGrade) === 1) {
    return {
      track: 'undecided',
      electiveSubjects: extras,
    };
  }

  return {
    track: 'undecided',
    electiveSubjects: Array.from(new Set(currentElectives)),
  };
}

/**
 * 生徒の「記録する」等に教材を表示すべきかを判定
 * - 教員・標準教材: targetGrades / targetTracks / targetElectiveSubjects が生徒属性と合致する場合に表示
 * - 生徒個人追加教材: 本人が追加したもののみ表示
 */
export function canUserViewMaterialInRecord(
  material: Material,
  user?: Pick<User, 'id' | 'role' | 'grade' | 'track' | 'electiveSubjects'> | null
): boolean {
  if (!user) return true;
  const isTeacherManaged = isTeacherManagedMaterial(material);

  if (user.role === 'student') {
    if (isTeacherManaged) {
      // 1. 学年一致チェック
      const grades = material.targetGrades;
      if (Array.isArray(grades) && grades.length > 0) {
        const studentGrade = Number(user.grade);
        if (!Number.isFinite(studentGrade) || studentGrade < 1) return false;
        if (!grades.includes(studentGrade)) return false;
      }

      // 2. 文理選択チェック（教材側で文系/理系のいずれかのみに限定されている場合）
      const tracks = material.targetTracks;
      if (Array.isArray(tracks) && tracks.length === 1) {
        if (!user.track || user.track === 'undecided') return false;
        if (!tracks.includes(user.track)) return false;
      }

      // 3. 選択科目チェック（導入校カリキュラムによる自動履修科目も含めて1つ以上一致すれば表示）
      const matElectives = material.targetElectiveSubjects;
      if (Array.isArray(matElectives) && matElectives.length > 0) {
        const effectiveElectives = getEffectiveStudentElectives(user);
        if (effectiveElectives.length === 0) return false;
        const hasMatch = matElectives.some((el) => effectiveElectives.includes(el));
        if (!hasMatch) return false;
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
 * 記録画面で、生徒の文理・選択科目（2・3年の択一など）が未設定のために非表示になっている教員教材があるか判定
 */
export function needsStudentCurriculumSetup(
  user: Pick<User, 'id' | 'role' | 'grade' | 'track' | 'electiveSubjects'> | null | undefined,
  materials: Material[]
): boolean {
  if (!user || user.role !== 'student') return false;
  const studentGrade = Number(user.grade);
  const effectiveElectives = getEffectiveStudentElectives(user);

  const isGrade1 = studentGrade === 1;
  const hasUnsetTrack = !isGrade1 && (!user.track || user.track === 'undecided');
  const needsHumanitiesExclusive =
    !isGrade1 &&
    user.track === 'humanities' &&
    !SCHOOL_CURRICULUM.grade23.humanities.exclusiveElectiveIds.some((id) =>
      effectiveElectives.includes(id)
    );
  const needsScienceExclusive =
    !isGrade1 &&
    user.track === 'science' &&
    !SCHOOL_CURRICULUM.grade23.science.exclusiveElectiveIds.some((id) =>
      effectiveElectives.includes(id)
    );

  if (!hasUnsetTrack && !needsHumanitiesExclusive && !needsScienceExclusive) {
    return false;
  }

  return materials.some((m) => {
    if (!isTeacherManagedMaterial(m)) return false;
    if (Array.isArray(m.targetGrades) && m.targetGrades.length > 0) {
      if (!Number.isFinite(studentGrade) || !m.targetGrades.includes(studentGrade)) return false;
    }
    if (canUserViewMaterialInRecord(m, user)) return false;

    const blockedByTrack =
      hasUnsetTrack && Array.isArray(m.targetTracks) && m.targetTracks.length === 1;
    const blockedByExclusive =
      (hasUnsetTrack || needsHumanitiesExclusive || needsScienceExclusive) &&
      Array.isArray(m.targetElectiveSubjects) &&
      m.targetElectiveSubjects.length > 0;
    return blockedByTrack || blockedByExclusive;
  });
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

export function formatStudentTrackLabel(track?: StudentTrack | null): string {
  if (track === 'humanities') return '文系';
  if (track === 'science') return '理系';
  return '文理未選択';
}

export function formatTargetTracksLabel(targetTracks?: MaterialTargetTrack[]): string {
  if (!Array.isArray(targetTracks) || targetTracks.length === 0 || targetTracks.length >= 2) {
    return '文理共通';
  }
  return targetTracks[0] === 'humanities' ? '文系のみ' : '理系のみ';
}

export function getElectiveSubjectLabel(id: string): string {
  const found = ELECTIVE_SUBJECT_OPTIONS.find((opt) => opt.id === id);
  return found ? found.label : id;
}

export function formatElectiveSubjectsLabel(electives?: string[]): string {
  if (!Array.isArray(electives) || electives.length === 0) {
    return '指定なし';
  }
  return electives.map(getElectiveSubjectLabel).join('・');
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
export function calculateTaskPace(task: StudentTask, referenceDate: string = getJstTodayIso()): TaskPaceInfo {
  const totalItems = task.items.length;
  const completedItems = task.items.filter((i) => i.isCompleted).length;
  const remainingItems = totalItems - completedItems;
  const isCompleted = remainingItems === 0;

  // 日数計算（日本時間・カレンダー日付基準）
  const refIso = toJstDateString(referenceDate);
  const rawDeadline = typeof task.deadline === 'string' ? task.deadline.trim() : '';
  const deadlineIso = rawDeadline.includes('T') ? toJstDateString(rawDeadline) : rawDeadline;
  const daysRemaining = diffIsoDays(refIso, deadlineIso) + 1; // 当日を含めるため +1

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
