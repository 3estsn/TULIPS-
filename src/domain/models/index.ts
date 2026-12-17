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
 * - 教員・標準教材:
 *   - プリセット配列が渡された場合: 該当固定ブロックの和集合に生徒の差分設定（追加/非表示）を適用
 *   - プリセット未指定（後方互換）: 従来の targetGrades / targetTracks / targetElectiveSubjects で判定
 * - 生徒個人追加教材: 本人が追加したもののみ表示
 */
export function canUserViewMaterialInRecord(
  material: Material,
  user?: Pick<User, 'id' | 'role' | 'grade' | 'track' | 'electiveSubjects'> | null,
  presets?: readonly MaterialPreset[] | null,
  visibility?: UserMaterialVisibility | null
): boolean {
  if (!user) return true;
  const isTeacherManaged = isTeacherManagedMaterial(material);

  if (user.role === 'student') {
    if (isTeacherManaged) {
      if (Array.isArray(presets)) {
        const hidden = visibility?.hiddenSchoolMaterialIds || [];
        if (hidden.includes(material.id)) return false;
        const added = visibility?.addedSchoolMaterialIds || [];
        if (added.includes(material.id)) return true;
        const presetSet = getPresetMaterialIdSetForStudent(user, presets);
        return presetSet.has(material.id);
      }

      // 後方互換フォールバック（プリセット未渡しの呼び出し用）
      const grades = material.targetGrades;
      if (Array.isArray(grades) && grades.length > 0) {
        const studentGrade = Number(user.grade);
        if (!Number.isFinite(studentGrade) || studentGrade < 1) return false;
        if (!grades.includes(studentGrade)) return false;
      }

      const tracks = material.targetTracks;
      if (Array.isArray(tracks) && tracks.length === 1) {
        if (!user.track || user.track === 'undecided') return false;
        if (!tracks.includes(user.track)) return false;
      }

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
 * 記録画面で、生徒の文理・選択科目（2・3年の択一など）が未設定のために未表示の標準教材があるか判定
 */
export function needsStudentCurriculumSetup(
  user: Pick<User, 'id' | 'role' | 'grade' | 'track' | 'electiveSubjects'> | null | undefined,
  materials: Material[],
  presets?: readonly MaterialPreset[] | null
): boolean {
  if (!user || user.role !== 'student') return false;
  const studentGrade = Number(user.grade);
  if (studentGrade !== 2 && studentGrade !== 3) return false;

  const effectiveElectives = getEffectiveStudentElectives(user);
  const hasUnsetTrack = !user.track || user.track === 'undecided';
  const needsHumanitiesExclusive =
    user.track === 'humanities' &&
    !SCHOOL_CURRICULUM.grade23.humanities.exclusiveElectiveIds.some((id) =>
      effectiveElectives.includes(id)
    );
  const needsScienceExclusive =
    user.track === 'science' &&
    !SCHOOL_CURRICULUM.grade23.science.exclusiveElectiveIds.some((id) =>
      effectiveElectives.includes(id)
    );

  if (!hasUnsetTrack && !needsHumanitiesExclusive && !needsScienceExclusive) {
    return false;
  }

  if (presets != null) {
    const existingSchoolIds = new Set(
      materials.filter((m) => isTeacherManagedMaterial(m)).map((m) => m.id)
    );
    const currentSet = getPresetMaterialIdSetForStudent(user, presets);
    const prefix = `g${studentGrade}` as 'g2' | 'g3';

    const candidateBlockIds: MaterialPresetId[] = [];
    if (hasUnsetTrack) {
      candidateBlockIds.push(
        `${prefix}_humanities_common`,
        `${prefix}_japanese_history`,
        `${prefix}_world_history`,
        `${prefix}_science_common`,
        `${prefix}_biology`,
        `${prefix}_physics`
      );
    } else if (needsHumanitiesExclusive) {
      candidateBlockIds.push(`${prefix}_japanese_history`, `${prefix}_world_history`);
    } else if (needsScienceExclusive) {
      candidateBlockIds.push(`${prefix}_biology`, `${prefix}_physics`);
    }

    const presetMap = new Map<MaterialPresetId, MaterialPreset>(
      presets.map((p) => [p.id, p])
    );
    return candidateBlockIds.some((blockId) => {
      const preset = presetMap.get(blockId);
      if (!preset) return false;
      return preset.materialIds.some((mid) => existingSchoolIds.has(mid) && !currentSet.has(mid));
    });
  }

  return materials.some((m) => {
    if (!isTeacherManagedMaterial(m)) return false;
    if (Array.isArray(m.targetGrades) && m.targetGrades.length > 0) {
      if (!m.targetGrades.includes(studentGrade)) return false;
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

// --- 教材プリセット（共通＋選択 固定16ブロック） & 生徒別表示カスタマイズ ---

export const MATERIAL_PRESET_IDS = [
  'all_common',
  'g1_common',
  'g2_common',
  'g2_humanities_common',
  'g2_japanese_history',
  'g2_world_history',
  'g2_science_common',
  'g2_biology',
  'g2_physics',
  'g3_common',
  'g3_humanities_common',
  'g3_japanese_history',
  'g3_world_history',
  'g3_science_common',
  'g3_biology',
  'g3_physics',
] as const;

export type MaterialPresetId = (typeof MATERIAL_PRESET_IDS)[number];
export type MaterialPresetGradeScope = 'all' | 1 | 2 | 3;
export type MaterialPresetGroup = 'all' | 'common' | 'humanities' | 'science';

export interface MaterialPresetDefinition {
  id: MaterialPresetId;
  grade: MaterialPresetGradeScope;
  group: MaterialPresetGroup;
  label: string;
  shortLabel: string;
  description: string;
  electiveId?: 'japanese_history' | 'world_history' | 'biology' | 'physics';
}

export const MATERIAL_PRESET_DEFINITIONS: readonly MaterialPresetDefinition[] = [
  {
    id: 'all_common',
    grade: 'all',
    group: 'all',
    label: '全学年共通',
    shortLabel: '全学年共通',
    description: '1〜3年生の全生徒に自動表示 · 通年の単語帳・復習ノートなど',
  },
  {
    id: 'g1_common',
    grade: 1,
    group: 'common',
    label: '1年共通',
    shortLabel: '1年共通',
    description: '1年生全員に自動表示 · 国・英・数・生・物・地・歴史総合・公共',
  },
  {
    id: 'g2_common',
    grade: 2,
    group: 'common',
    label: '2年共通',
    shortLabel: '2年共通',
    description: '2年生全員（文理共通）に自動表示 · 国語・英語・数学など',
  },
  {
    id: 'g2_humanities_common',
    grade: 2,
    group: 'humanities',
    label: '2年 文系共通',
    shortLabel: '2年 文系共通',
    description: '2年・文系の生徒に自動表示 · 化学・政治経済など',
  },
  {
    id: 'g2_japanese_history',
    grade: 2,
    group: 'humanities',
    label: '2年 日本史選択',
    shortLabel: '2年 日本史',
    description: '2年・文系で日本史を選択した生徒に自動表示',
    electiveId: 'japanese_history',
  },
  {
    id: 'g2_world_history',
    grade: 2,
    group: 'humanities',
    label: '2年 世界史選択',
    shortLabel: '2年 世界史',
    description: '2年・文系で世界史を選択した生徒に自動表示',
    electiveId: 'world_history',
  },
  {
    id: 'g2_science_common',
    grade: 2,
    group: 'science',
    label: '2年 理系共通',
    shortLabel: '2年 理系共通',
    description: '2年・理系の生徒に自動表示 · 化学・地理など',
  },
  {
    id: 'g2_biology',
    grade: 2,
    group: 'science',
    label: '2年 生物選択',
    shortLabel: '2年 生物',
    description: '2年・理系で生物を選択した生徒に自動表示',
    electiveId: 'biology',
  },
  {
    id: 'g2_physics',
    grade: 2,
    group: 'science',
    label: '2年 物理選択',
    shortLabel: '2年 物理',
    description: '2年・理系で物理を選択した生徒に自動表示',
    electiveId: 'physics',
  },
  {
    id: 'g3_common',
    grade: 3,
    group: 'common',
    label: '3年共通',
    shortLabel: '3年共通',
    description: '3年生全員（文理共通）に自動表示 · 国語・英語・数学など',
  },
  {
    id: 'g3_humanities_common',
    grade: 3,
    group: 'humanities',
    label: '3年 文系共通',
    shortLabel: '3年 文系共通',
    description: '3年・文系の生徒に自動表示 · 化学・政治経済など',
  },
  {
    id: 'g3_japanese_history',
    grade: 3,
    group: 'humanities',
    label: '3年 日本史選択',
    shortLabel: '3年 日本史',
    description: '3年・文系で日本史を選択した生徒に自動表示',
    electiveId: 'japanese_history',
  },
  {
    id: 'g3_world_history',
    grade: 3,
    group: 'humanities',
    label: '3年 世界史選択',
    shortLabel: '3年 世界史',
    description: '3年・文系で世界史を選択した生徒に自動表示',
    electiveId: 'world_history',
  },
  {
    id: 'g3_science_common',
    grade: 3,
    group: 'science',
    label: '3年 理系共通',
    shortLabel: '3年 理系共通',
    description: '3年・理系の生徒に自動表示 · 化学・地理など',
  },
  {
    id: 'g3_biology',
    grade: 3,
    group: 'science',
    label: '3年 生物選択',
    shortLabel: '3年 生物',
    description: '3年・理系で生物を選択した生徒に自動表示',
    electiveId: 'biology',
  },
  {
    id: 'g3_physics',
    grade: 3,
    group: 'science',
    label: '3年 物理選択',
    shortLabel: '3年 物理',
    description: '3年・理系で物理を選択した生徒に自動表示',
    electiveId: 'physics',
  },
];

export interface MaterialPreset {
  id: MaterialPresetId;
  materialIds: string[];
  updatedAt: string;
  updatedBy?: string;
}

export interface UserMaterialVisibility {
  userId: string;
  addedSchoolMaterialIds: string[];
  hiddenSchoolMaterialIds: string[];
  updatedAt: string;
}

export type StudentSchoolMaterialStatus = 'preset' | 'added' | 'hidden_preset' | 'outside';

export interface StudentCoursePattern {
  id: string;
  label: string;
  shortLabel: string;
  grade: 1 | 2 | 3;
  track: StudentTrack;
  electiveSubjects: string[];
  presetIds: readonly MaterialPresetId[];
}

export const STUDENT_COURSE_PATTERNS: readonly StudentCoursePattern[] = [
  {
    id: 'g1',
    label: '1年共通',
    shortLabel: '1年共通',
    grade: 1,
    track: 'undecided',
    electiveSubjects: [],
    presetIds: ['all_common', 'g1_common'],
  },
  {
    id: 'g2_hum_jh',
    label: '2年 · 文系 · 日本史選択',
    shortLabel: '2年 文系·日本史',
    grade: 2,
    track: 'humanities',
    electiveSubjects: ['japanese_history'],
    presetIds: ['all_common', 'g2_common', 'g2_humanities_common', 'g2_japanese_history'],
  },
  {
    id: 'g2_hum_wh',
    label: '2年 · 文系 · 世界史選択',
    shortLabel: '2年 文系·世界史',
    grade: 2,
    track: 'humanities',
    electiveSubjects: ['world_history'],
    presetIds: ['all_common', 'g2_common', 'g2_humanities_common', 'g2_world_history'],
  },
  {
    id: 'g2_sci_bio',
    label: '2年 · 理系 · 生物選択',
    shortLabel: '2年 理系·生物',
    grade: 2,
    track: 'science',
    electiveSubjects: ['biology'],
    presetIds: ['all_common', 'g2_common', 'g2_science_common', 'g2_biology'],
  },
  {
    id: 'g2_sci_phy',
    label: '2年 · 理系 · 物理選択',
    shortLabel: '2年 理系·物理',
    grade: 2,
    track: 'science',
    electiveSubjects: ['physics'],
    presetIds: ['all_common', 'g2_common', 'g2_science_common', 'g2_physics'],
  },
  {
    id: 'g3_hum_jh',
    label: '3年 · 文系 · 日本史選択',
    shortLabel: '3年 文系·日本史',
    grade: 3,
    track: 'humanities',
    electiveSubjects: ['japanese_history'],
    presetIds: ['all_common', 'g3_common', 'g3_humanities_common', 'g3_japanese_history'],
  },
  {
    id: 'g3_hum_wh',
    label: '3年 · 文系 · 世界史選択',
    shortLabel: '3年 文系·世界史',
    grade: 3,
    track: 'humanities',
    electiveSubjects: ['world_history'],
    presetIds: ['all_common', 'g3_common', 'g3_humanities_common', 'g3_world_history'],
  },
  {
    id: 'g3_sci_bio',
    label: '3年 · 理系 · 生物選択',
    shortLabel: '3年 理系·生物',
    grade: 3,
    track: 'science',
    electiveSubjects: ['biology'],
    presetIds: ['all_common', 'g3_common', 'g3_science_common', 'g3_biology'],
  },
  {
    id: 'g3_sci_phy',
    label: '3年 · 理系 · 物理選択',
    shortLabel: '3年 理系·物理',
    grade: 3,
    track: 'science',
    electiveSubjects: ['physics'],
    presetIds: ['all_common', 'g3_common', 'g3_science_common', 'g3_physics'],
  },
];

const MATERIAL_PRESET_ID_SET = new Set<string>(MATERIAL_PRESET_IDS);
export const MAX_PRESET_MATERIAL_IDS = 200;

export function isMaterialPresetId(value: string): value is MaterialPresetId {
  return MATERIAL_PRESET_ID_SET.has(value);
}

export function getMaterialPresetDefinition(id: MaterialPresetId): MaterialPresetDefinition {
  return (
    MATERIAL_PRESET_DEFINITIONS.find((d) => d.id === id) || MATERIAL_PRESET_DEFINITIONS[0]
  );
}

export function getParentPresetIdsForBlock(presetId: MaterialPresetId): MaterialPresetId[] {
  if (presetId === 'all_common') return [];
  if (presetId === 'g1_common' || presetId === 'g2_common' || presetId === 'g3_common') {
    return ['all_common'];
  }
  const def = getMaterialPresetDefinition(presetId);
  if (def.grade !== 2 && def.grade !== 3) return ['all_common'];
  const prefix = `g${def.grade}` as 'g2' | 'g3';
  if (def.electiveId) {
    if (def.group === 'humanities') {
      return ['all_common', `${prefix}_common`, `${prefix}_humanities_common`];
    }
    if (def.group === 'science') {
      return ['all_common', `${prefix}_common`, `${prefix}_science_common`];
    }
  }
  return ['all_common', `${prefix}_common`];
}

export function sanitizeMaterialIdArray(
  ids?: readonly string[] | null,
  maxItems = MAX_PRESET_MATERIAL_IDS
): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 128 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function buildEmptyMaterialPresets(): MaterialPreset[] {
  return MATERIAL_PRESET_IDS.map((id) => ({
    id,
    materialIds: [],
    updatedAt: '',
  }));
}

export function mergeSavedMaterialPresets(saved: readonly MaterialPreset[]): MaterialPreset[] {
  const byId = new Map<MaterialPresetId, MaterialPreset>();
  for (const item of saved) {
    if (item && isMaterialPresetId(item.id)) {
      byId.set(item.id, {
        id: item.id,
        materialIds: sanitizeMaterialIdArray(item.materialIds),
        updatedAt: item.updatedAt || '',
        ...(item.updatedBy ? { updatedBy: item.updatedBy } : {}),
      });
    }
  }
  return MATERIAL_PRESET_IDS.map(
    (id) =>
      byId.get(id) || {
        id,
        materialIds: [],
        updatedAt: '',
      }
  );
}

/**
 * 既存教材の旧属性（targetGrades / targetTracks / targetElectiveSubjects）から
 * 固定16ブロックの初期プリセットを非破壊で算出する。
 * - targetGrades === []（明示的空配列）は未割当として扱う（新UIで登録直後の教材）
 * - 発展選択科目（数学III・C / 地学 / 倫理）のみ指定された教材も未割当として扱う
 */
export function deriveLegacyMaterialPresets(materials: readonly Material[]): MaterialPreset[] {
  const buckets = new Map<MaterialPresetId, string[]>();
  for (const id of MATERIAL_PRESET_IDS) {
    buckets.set(id, []);
  }

  const addTo = (presetId: MaterialPresetId, materialId: string) => {
    const list = buckets.get(presetId);
    if (list && list.length < MAX_PRESET_MATERIAL_IDS && !list.includes(materialId)) {
      list.push(materialId);
    }
  };

  const extraSet = new Set<string>(SCHOOL_CURRICULUM.extraElectiveIds);
  const grade1EligibleElectives = new Set<string>([
    ...SCHOOL_CURRICULUM.grade1.autoElectiveIds,
    'chemistry',
  ]);

  for (const m of materials) {
    if (!m || !m.id || !isTeacherManagedMaterial(m)) continue;

    if (Array.isArray(m.targetGrades) && m.targetGrades.length === 0) {
      continue;
    }

    const grades =
      Array.isArray(m.targetGrades) && m.targetGrades.length > 0
        ? Array.from(new Set(m.targetGrades.filter((g) => g === 1 || g === 2 || g === 3))).sort(
            (a, b) => a - b
          )
        : [1, 2, 3];

    if (grades.length === 0) continue;

    const tracks = Array.isArray(m.targetTracks)
      ? m.targetTracks.filter((t): t is MaterialTargetTrack => t === 'humanities' || t === 'science')
      : [];
    const isHumOnly = tracks.length === 1 && tracks[0] === 'humanities';
    const isSciOnly = tracks.length === 1 && tracks[0] === 'science';
    const isBothTracks = !isHumOnly && !isSciOnly;

    const rawElectives = Array.isArray(m.targetElectiveSubjects)
      ? m.targetElectiveSubjects.filter((e): e is string => typeof e === 'string' && e.length > 0)
      : [];
    const coreElectives = rawElectives.filter((e) => !extraSet.has(e));

    if (rawElectives.length > 0 && coreElectives.length === 0) {
      continue;
    }

    if (grades.length === 3 && isBothTracks && coreElectives.length === 0) {
      addTo('all_common', m.id);
      continue;
    }

    for (const g of grades) {
      if (g === 1) {
        if (
          coreElectives.length === 0 ||
          coreElectives.some((el) => grade1EligibleElectives.has(el))
        ) {
          addTo('g1_common', m.id);
        }
        continue;
      }

      const prefix = `g${g}` as 'g2' | 'g3';
      if (coreElectives.length === 0) {
        if (isHumOnly) {
          addTo(`${prefix}_humanities_common`, m.id);
        } else if (isSciOnly) {
          addTo(`${prefix}_science_common`, m.id);
        } else {
          addTo(`${prefix}_common`, m.id);
        }
        continue;
      }

      for (const el of coreElectives) {
        if (el === 'japanese_history') {
          if (!isSciOnly) addTo(`${prefix}_japanese_history`, m.id);
        } else if (el === 'world_history') {
          if (!isSciOnly) addTo(`${prefix}_world_history`, m.id);
        } else if (el === 'biology') {
          if (!isHumOnly) addTo(`${prefix}_biology`, m.id);
        } else if (el === 'physics') {
          if (!isHumOnly) addTo(`${prefix}_physics`, m.id);
        } else if (el === 'politics_economics') {
          if (!isSciOnly) addTo(`${prefix}_humanities_common`, m.id);
        } else if (el === 'geography') {
          if (!isHumOnly) addTo(`${prefix}_science_common`, m.id);
        } else if (isHumOnly) {
          addTo(`${prefix}_humanities_common`, m.id);
        } else if (isSciOnly) {
          addTo(`${prefix}_science_common`, m.id);
        } else {
          addTo(`${prefix}_common`, m.id);
        }
      }
    }
  }

  return MATERIAL_PRESET_IDS.map((id) => ({
    id,
    materialIds: buckets.get(id) || [],
    updatedAt: '',
  }));
}

export function resolveEffectiveMaterialPresets(
  savedPresets: readonly MaterialPreset[],
  hasSaved: boolean,
  materials: readonly Material[]
): MaterialPreset[] {
  if (hasSaved) {
    return mergeSavedMaterialPresets(savedPresets);
  }
  return deriveLegacyMaterialPresets(materials);
}

export function getMatchingPresetIdsForStudent(
  user?: Pick<User, 'grade' | 'track' | 'electiveSubjects'> | null
): MaterialPresetId[] {
  const result: MaterialPresetId[] = ['all_common'];
  const grade = Number(user?.grade);

  if (grade === 1) {
    result.push('g1_common');
    return result;
  }

  if (grade === 2 || grade === 3) {
    const prefix = `g${grade}` as 'g2' | 'g3';
    result.push(`${prefix}_common`);
    const effectiveElectives = getEffectiveStudentElectives(user);

    if (user?.track === 'humanities') {
      result.push(`${prefix}_humanities_common`);
      if (effectiveElectives.includes('japanese_history')) {
        result.push(`${prefix}_japanese_history`);
      }
      if (effectiveElectives.includes('world_history')) {
        result.push(`${prefix}_world_history`);
      }
    } else if (user?.track === 'science') {
      result.push(`${prefix}_science_common`);
      if (effectiveElectives.includes('biology')) {
        result.push(`${prefix}_biology`);
      }
      if (effectiveElectives.includes('physics')) {
        result.push(`${prefix}_physics`);
      }
    }
  }

  return result;
}

export function getPresetMaterialIdSetForStudent(
  user: Pick<User, 'grade' | 'track' | 'electiveSubjects'> | null | undefined,
  presets: readonly MaterialPreset[]
): Set<string> {
  const matching = new Set<MaterialPresetId>(getMatchingPresetIdsForStudent(user));
  const ids = new Set<string>();
  for (const preset of presets) {
    if (!matching.has(preset.id)) continue;
    for (const mid of preset.materialIds) {
      ids.add(mid);
    }
  }
  return ids;
}

export function getPresetsContainingMaterial(
  materialId: string,
  presets: readonly MaterialPreset[]
): MaterialPresetDefinition[] {
  const byId = new Map(presets.map((p) => [p.id, p]));
  const defs: MaterialPresetDefinition[] = [];
  for (const def of MATERIAL_PRESET_DEFINITIONS) {
    const preset = byId.get(def.id);
    if (preset && preset.materialIds.includes(materialId)) {
      defs.push(def);
    }
  }
  return defs;
}

export function getMaterialPresetGrades(
  materialId: string,
  presets: readonly MaterialPreset[]
): number[] {
  const defs = getPresetsContainingMaterial(materialId, presets);
  const grades = new Set<number>();
  for (const def of defs) {
    if (def.grade === 'all') {
      grades.add(1);
      grades.add(2);
      grades.add(3);
    } else {
      grades.add(def.grade);
    }
  }
  return Array.from(grades).sort((a, b) => a - b);
}

export function formatMaterialPresetsSummary(
  materialId: string,
  presets: readonly MaterialPreset[]
): { text: string; title: string; isUnassigned: boolean; defs: MaterialPresetDefinition[] } {
  const defs = getPresetsContainingMaterial(materialId, presets);
  if (defs.length === 0) {
    return { text: '未割当', title: '未割当（いずれのプリセットにも未所属）', isUnassigned: true, defs };
  }
  const labels = defs.map((d) => d.shortLabel);
  const title = defs.map((d) => d.label).join(' · ');
  const text =
    labels.length <= 2 ? labels.join(' · ') : `${labels.slice(0, 2).join(' · ')} 他+${labels.length - 2}`;
  return { text, title, isUnassigned: false, defs };
}

export function normalizeUserMaterialVisibility(
  userId: string,
  input?: Partial<Pick<UserMaterialVisibility, 'addedSchoolMaterialIds' | 'hiddenSchoolMaterialIds' | 'updatedAt'>> | null
): UserMaterialVisibility {
  const hidden = sanitizeMaterialIdArray(input?.hiddenSchoolMaterialIds);
  const hiddenSet = new Set(hidden);
  const added = sanitizeMaterialIdArray(input?.addedSchoolMaterialIds).filter(
    (id) => !hiddenSet.has(id)
  );
  return {
    userId,
    addedSchoolMaterialIds: added,
    hiddenSchoolMaterialIds: hidden,
    updatedAt: input?.updatedAt || '',
  };
}

export function getStudentSchoolMaterialStatus(
  materialId: string,
  presetIdSet: ReadonlySet<string>,
  visibility?: Pick<UserMaterialVisibility, 'addedSchoolMaterialIds' | 'hiddenSchoolMaterialIds'> | null
): StudentSchoolMaterialStatus {
  const inPreset = presetIdSet.has(materialId);
  const isHidden = Boolean(visibility?.hiddenSchoolMaterialIds?.includes(materialId));
  const isAdded = Boolean(visibility?.addedSchoolMaterialIds?.includes(materialId));

  if (inPreset) {
    return isHidden ? 'hidden_preset' : 'preset';
  }
  return isAdded && !isHidden ? 'added' : 'outside';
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
