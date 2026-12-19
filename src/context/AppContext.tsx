/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ComprehensiveStatistics,
  Material,
  MaterialPreset,
  MaterialPresetId,
  RegularTestTask,
  StudentTask,
  Subject,
  TaskPaceInfo,
  User,
  UserMaterialCategory,
  UserMaterialVisibility,
  UserRole,
  calculateTaskPace,
  canUserDeleteMaterial,
  canUserEditMaterial,
  normalizeUserMaterialVisibility,
  resolveEffectiveMaterialPresets,
  sanitizeMaterialIdArray,
} from '../domain/models/index.ts';
import { services } from '../infrastructure/ServiceContainer.ts';
import { auth } from '../infrastructure/firebase.ts';
import { subscribeToSupabaseRealtime, syncSupabaseConfigFromServer } from '../infrastructure/supabase.ts';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime.ts';
import { getJstTodayIso, getMsUntilNextJstMidnight } from '../utils/jstDate.ts';
import {
  PersistedTimerState,
  TimerSnapshot,
  clampTargetMinutes,
  createIdleTimerState,
  deriveTimerSnapshot,
  getTimerStorageKey,
  isSameTimerSnapshot,
  parsePersistedTimerState,
  pauseTimerState,
  readPersistedTimerState,
  reconcileTimerState,
  startTimerState,
  writePersistedTimerState,
} from '../utils/timerPersistence.ts';

export type NavTab =
  | 'home'
  | 'record'
  | 'stats'
  | 'schedule'
  | 'ranking'
  | 'settings'
  | 'teacher_stats'
  | 'teacher_tasks'
  | 'teacher_materials'
  | 'system_portal'
  | 'system_users'
  | 'system_rank_animations';

export const LIGHT_DEFAULT_ACCENT = '#219134';
export const DARK_DEFAULT_ACCENT = '#e3fff2';

export interface AccentColorOption {
  id: string;
  name: string;
  hex: string;
}

export function getContrastTextColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16) || 0;
  const g = parseInt(hex.substring(2, 4), 16) || 0;
  const b = parseInt(hex.substring(4, 6), 16) || 0;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 160 ? '#09090b' : '#ffffff';
}

export interface TaskEditorIntent {
  mode: 'create_from_regular' | 'create_custom' | 'edit';
  regularTask?: RegularTestTask;
  editingTask?: StudentTask;
  initialMaterialId?: string;
}

export interface PendingRecordContext {
  subjectId: string;
  materialId: string;
  suggestedNote?: string;
  sourceTaskId?: string;
  sourceTaskTitle?: string;
  initialInputMode?: 'manual' | 'timer';
}

export interface MaterialEditorIntent {
  materialId?: string;
  returnToTab?: NavTab;
  initialView?: 'list' | 'presets';
  presetId?: MaterialPresetId;
}

interface AppContextType {
  currentUser: User | null;
  currentJstDate: string;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  accentColor: string;
  accentForeground: string;
  setAccentColor: (color: string) => void;
  stats: ComprehensiveStatistics | null;
  tasks: RegularTestTask[];
  subjects: Subject[];
  materials: Material[];
  studentTasks: StudentTask[];
  allStudentTasks: StudentTask[];
  activeStudentTaskPaces: TaskPaceInfo[];
  isLoading: boolean;
  refreshData: () => Promise<void>;
  switchUserRole: (role: UserRole) => Promise<void>;
  loginWithGoogle: (role?: UserRole) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (updates: Partial<Omit<User, 'id' | 'email'>>) => Promise<void>;
  
  // 生徒学習タスク操作
  addStudentTask: (task: Omit<StudentTask, 'id' | 'createdAt' | 'updatedAt'>) => Promise<StudentTask>;
  updateStudentTask: (id: string, updates: Partial<Omit<StudentTask, 'id' | 'createdAt'>>) => Promise<StudentTask>;
  toggleTaskItemCompletion: (taskId: string, itemId: string, isCompleted: boolean) => Promise<void>;
  deleteStudentTask: (id: string) => Promise<void>;

  // 教材マスタ操作 (教員・生徒)
  addMaterial: (material: Omit<Material, 'id'>) => Promise<Material>;
  updateMaterial: (id: string, updates: Partial<Omit<Material, 'id'>>) => Promise<Material>;
  deleteMaterial: (id: string) => Promise<boolean>;
  deleteMaterials: (ids: string[]) => Promise<number>;

  // 教材プリセット（固定16ブロック）＆ 生徒別表示カスタマイズ差分
  materialPresets: MaterialPreset[];
  hasSavedMaterialPresets: boolean;
  saveMaterialPreset: (presetId: MaterialPresetId, materialIds: string[]) => Promise<void>;
  initializeAllMaterialPresetsFromCurrent: () => Promise<void>;
  userMaterialVisibility: UserMaterialVisibility;
  saveUserMaterialVisibility: (input: {
    addedSchoolMaterialIds: string[];
    hiddenSchoolMaterialIds: string[];
  }) => Promise<void>;

  // アカウント別ユーザー定義カテゴリ操作（複数所属対応）
  userCategories: UserMaterialCategory[];
  createUserCategory: (input: { name: string; color?: string; materialIds?: string[] }) => Promise<UserMaterialCategory>;
  updateUserCategory: (
    categoryId: string,
    updates: Partial<Pick<UserMaterialCategory, 'name' | 'color' | 'sortOrder' | 'materialIds'>>
  ) => Promise<UserMaterialCategory>;
  deleteUserCategory: (categoryId: string) => Promise<boolean>;
  setMaterialCategoriesForMaterial: (materialId: string, targetCategoryIds: string[]) => Promise<void>;
  reorderUserCategory: (categoryId: string, direction: 'up' | 'down') => Promise<void>;

  // テスト課題からタスク作成・既存タスク編集の引き継ぎ状態
  pendingRegularTaskForStudentPlan: RegularTestTask | null;
  setPendingRegularTaskForStudentPlan: (task: RegularTestTask | null) => void;
  taskEditorIntent: TaskEditorIntent | null;
  setTaskEditorIntent: (intent: TaskEditorIntent | null) => void;
  openTaskEditorFromRegularTask: (task: RegularTestTask, initialMaterialId?: string) => void;
  openTaskEditorForExistingTask: (task: StudentTask, regularTask?: RegularTestTask) => void;

  // 課題配信 <-> 教材管理の相互導線コンテキスト
  materialEditorIntent: MaterialEditorIntent | null;
  setMaterialEditorIntent: (intent: MaterialEditorIntent | null) => void;

  // タスク計画 <-> 学習記録画面の相互導線コンテキスト
  pendingRecordContext: PendingRecordContext | null;
  setPendingRecordContext: (ctx: PendingRecordContext | null) => void;
  navigateToRecordFromTask: (task: StudentTask, suggestedNote?: string) => void;

  // 最後に記録した教科（数学固定を防止）
  lastRecordedSubjectId: string;
  setLastRecordedSubjectId: (subjectId: string) => void;

  // 全画面学習記録入力シートの表示状態（背景Sidebar/Header抑止用）
  isRecordSheetOpen: boolean;
  setIsRecordSheetOpen: (open: boolean) => void;

  // タイマー状態（開始時刻ベースの差分計算＋端末保存で画面終了・再起動後も継続）
  globalTimer: {
    timerType: 'countup' | 'countdown';
    setTimerType: (type: 'countup' | 'countdown') => void;
    timerSeconds: number;
    setTimerSeconds: React.Dispatch<React.SetStateAction<number>>;
    isRunning: boolean;
    setIsRunning: (running: boolean, binding?: { materialId?: string; subjectId?: string }) => void;
    targetMinutes: number;
    setTargetMinutes: (min: number) => void;
    countdownRemaining: number;
    setCountdownRemaining: React.Dispatch<React.SetStateAction<number>>;
    countdownFinished: boolean;
    setCountdownFinished: (finished: boolean) => void;
    elapsedSeconds: number;
    hasActiveTimer: boolean;
    toggleTimer: (binding?: { materialId?: string; subjectId?: string }) => void;
    resetTimer: () => void;
    selectedMaterialId: string;
    selectedSubjectId: string;
    setSelectedMaterialId: (id: string) => void;
    bindMaterial: (materialId: string, subjectId: string) => void;
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentJstDate, setCurrentJstDate] = useState<string>(() => getJstTodayIso());
  const currentJstDateRef = React.useRef<string>(currentJstDate);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('tulips_sidebar_collapsed') === 'true';
  });
  
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('tulips_theme') as 'light' | 'dark') || 'light';
  });

  const [accentColor, setAccentColorState] = useState<string>(() => {
    const saved = localStorage.getItem('tulips_accent_color');
    if (!saved || saved === '#65cf77') {
      const initialTheme = (localStorage.getItem('tulips_theme') as 'light' | 'dark') || 'light';
      return initialTheme === 'dark' ? DARK_DEFAULT_ACCENT : LIGHT_DEFAULT_ACCENT;
    }
    return saved;
  });

  const [stats, setStats] = useState<ComprehensiveStatistics | null>(null);
  const [tasks, setTasks] = useState<RegularTestTask[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const materialsRef = React.useRef<Material[]>(materials);
  materialsRef.current = materials;
  const attemptedMissingMaterialIdsRef = React.useRef<Set<string>>(new Set());
  const isRefetchingMaterialsRef = React.useRef<boolean>(false);

  const [firebaseAuthState, setFirebaseAuthState] = useState<{
    ready: boolean;
    uid: string | null;
    emailVerified: boolean;
  }>({
    ready: false,
    uid: auth.currentUser?.uid || null,
    emailVerified: Boolean(auth.currentUser?.emailVerified),
  });
  const [savedMaterialPresets, setSavedMaterialPresets] = useState<MaterialPreset[]>([]);
  const [hasSavedMaterialPresets, setHasSavedMaterialPresets] = useState<boolean>(false);
  const [userMaterialVisibility, setUserMaterialVisibility] = useState<UserMaterialVisibility>(() =>
    normalizeUserMaterialVisibility('')
  );
  const [userCategories, setUserCategories] = useState<UserMaterialCategory[]>([]);
  const [studentTasks, setStudentTasks] = useState<StudentTask[]>([]);
  const [allStudentTasks, setAllStudentTasks] = useState<StudentTask[]>([]);
  const [pendingRegularTaskForStudentPlan, setPendingRegularTaskForStudentPlanState] = useState<RegularTestTask | null>(null);
  const [taskEditorIntent, setTaskEditorIntent] = useState<TaskEditorIntent | null>(null);
  const [materialEditorIntent, setMaterialEditorIntent] = useState<MaterialEditorIntent | null>(null);
  const [pendingRecordContext, setPendingRecordContext] = useState<PendingRecordContext | null>(null);
  const [isRecordSheetOpen, setIsRecordSheetOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    if (activeTab !== 'record') {
      setIsRecordSheetOpen(false);
    }
  }, [activeTab]);

  const setPendingRegularTaskForStudentPlan = React.useCallback((task: RegularTestTask | null) => {
    setPendingRegularTaskForStudentPlanState(task);
    if (task) {
      setTaskEditorIntent({ mode: 'create_from_regular', regularTask: task });
    }
  }, []);

  const openTaskEditorFromRegularTask = React.useCallback(
    (task: RegularTestTask, initialMaterialId?: string) => {
      setTaskEditorIntent({
        mode: 'create_from_regular',
        regularTask: task,
        initialMaterialId,
      });
      setActiveTab('schedule');
    },
    []
  );

  const openTaskEditorForExistingTask = React.useCallback(
    (task: StudentTask, regularTask?: RegularTestTask) => {
      setTaskEditorIntent({
        mode: 'edit',
        editingTask: task,
        regularTask,
      });
      setActiveTab('schedule');
    },
    []
  );



  const navigateToRecordFromTask = React.useCallback(
    (task: StudentTask, suggestedNote?: string) => {
      setPendingRecordContext({
        subjectId: task.subjectId,
        materialId: task.materialId,
        suggestedNote: suggestedNote || `${task.title} の演習`,
        sourceTaskId: task.id,
        sourceTaskTitle: task.title,
      });
      setActiveTab('record');
    },
    []
  );

  // 最後に記録した教科（デフォルトは保存値、なければ 'math'）
  const [lastRecordedSubjectId, setLastRecordedSubjectIdState] = useState<string>(() => {
    return localStorage.getItem('tulips_last_subject_id') || 'math';
  });

  const setLastRecordedSubjectId = React.useCallback((subjectId: string) => {
    setLastRecordedSubjectIdState(subjectId);
    try {
      localStorage.setItem('tulips_last_subject_id', subjectId);
    } catch {}
  }, []);

  // グローバルタイマー管理（開始時刻からの差分計算＋ユーザー別 localStorage 永続化）
  const currentUserIdRef = React.useRef<string>('');
  const timerStateRef = React.useRef<PersistedTimerState>(createIdleTimerState());
  const [timerSnapshot, setTimerSnapshot] = useState<TimerSnapshot>(() =>
    deriveTimerSnapshot(timerStateRef.current)
  );

  const commitTimerState = React.useCallback(
    (nextState: PersistedTimerState, options?: { persist?: boolean; nowMs?: number }) => {
      const nowMs = options?.nowMs ?? Date.now();
      const { state: reconciled } = reconcileTimerState(nextState, nowMs);
      timerStateRef.current = reconciled;
      if (options?.persist !== false && currentUserIdRef.current) {
        writePersistedTimerState(currentUserIdRef.current, reconciled);
      }
      const nextSnapshot = deriveTimerSnapshot(reconciled, nowMs);
      setTimerSnapshot((prev) => (isSameTimerSnapshot(prev, nextSnapshot) ? prev : nextSnapshot));
    },
    []
  );

  const syncTimerNow = React.useCallback(() => {
    const nowMs = Date.now();
    const { state: reconciled, changed } = reconcileTimerState(timerStateRef.current, nowMs);
    if (changed) {
      timerStateRef.current = reconciled;
      if (currentUserIdRef.current) {
        writePersistedTimerState(currentUserIdRef.current, reconciled);
      }
    }
    const nextSnapshot = deriveTimerSnapshot(reconciled, nowMs);
    setTimerSnapshot((prev) => (isSameTimerSnapshot(prev, nextSnapshot) ? prev : nextSnapshot));
  }, []);

  // アカウント切替・初回ログイン時にユーザー別のタイマー状態を復元
  useEffect(() => {
    const nextUserId = currentUser?.id || '';
    currentUserIdRef.current = nextUserId;
    if (!nextUserId) {
      commitTimerState(createIdleTimerState(), { persist: false });
      return;
    }
    const nowMs = Date.now();
    const loaded = readPersistedTimerState(nextUserId);
    const { state: reconciled, changed } = reconcileTimerState(loaded, nowMs);
    timerStateRef.current = reconciled;
    if (changed) {
      writePersistedTimerState(nextUserId, reconciled);
    }
    const nextSnapshot = deriveTimerSnapshot(reconciled, nowMs);
    setTimerSnapshot((prev) => (isSameTimerSnapshot(prev, nextSnapshot) ? prev : nextSnapshot));
  }, [currentUser?.id, commitTimerState]);

  // 稼働中のみ軽量ポーリング（秒や状態が変化した時だけ再描画）
  useEffect(() => {
    if (!timerSnapshot.isRunning) return;
    syncTimerNow();
    const intervalId = window.setInterval(syncTimerNow, 250);
    return () => window.clearInterval(intervalId);
  }, [timerSnapshot.isRunning, syncTimerNow]);

  // 画面復帰・bfcache復元・フォーカス復帰・別タブ変更時に即座に再計算
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncTimerNow();
      }
    };
    const handleWake = () => {
      syncTimerNow();
    };
    const handleStorage = (event: StorageEvent) => {
      const uid = currentUserIdRef.current;
      if (!uid) return;
      if (event.key !== null && event.key !== getTimerStorageKey(uid)) return;
      const nowMs = Date.now();
      const loaded =
        event.key === null
          ? readPersistedTimerState(uid)
          : parsePersistedTimerState(event.newValue) || createIdleTimerState();
      commitTimerState(loaded, { persist: false, nowMs });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handleWake);
    window.addEventListener('focus', handleWake);
    window.addEventListener('storage', handleStorage);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handleWake);
      window.removeEventListener('focus', handleWake);
      window.removeEventListener('storage', handleStorage);
    };
  }, [syncTimerNow, commitTimerState]);

  const setTargetMinutes = React.useCallback(
    (minutes: number) => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      const safeMinutes = clampTargetMinutes(minutes);
      commitTimerState(
        {
          ...prev,
          targetMinutes: safeMinutes,
          isRunning: false,
          accumulatedMs: 0,
          startedAtMs: null,
          updatedAtMs: nowMs,
        },
        { nowMs }
      );
    },
    [commitTimerState]
  );

  const setTimerType = React.useCallback(
    (nextType: 'countup' | 'countdown') => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      commitTimerState(
        {
          ...prev,
          timerType: nextType,
          isRunning: false,
          accumulatedMs: 0,
          startedAtMs: null,
          materialId: '',
          subjectId: '',
          updatedAtMs: nowMs,
        },
        { nowMs }
      );
    },
    [commitTimerState]
  );

  const setIsRunning = React.useCallback(
    (running: boolean, binding?: { materialId?: string; subjectId?: string }) => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      const next = running ? startTimerState(prev, nowMs, binding) : pauseTimerState(prev, nowMs);
      commitTimerState(next, { nowMs });
    },
    [commitTimerState]
  );

  const toggleTimer = React.useCallback(
    (binding?: { materialId?: string; subjectId?: string }) => {
      const nowMs = Date.now();
      const { state: reconciled } = reconcileTimerState(timerStateRef.current, nowMs);
      const next = reconciled.isRunning
        ? pauseTimerState(reconciled, nowMs)
        : startTimerState(reconciled, nowMs, binding);
      commitTimerState(next, { nowMs });
    },
    [commitTimerState]
  );

  const resetTimer = React.useCallback(() => {
    const nowMs = Date.now();
    const prev = timerStateRef.current;
    commitTimerState(
      createIdleTimerState({ timerType: prev.timerType, targetMinutes: prev.targetMinutes }, nowMs),
      { nowMs }
    );
  }, [commitTimerState]);

  const bindMaterial = React.useCallback(
    (materialId: string, subjectId: string) => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      if (prev.materialId === materialId && prev.subjectId === subjectId) return;
      commitTimerState(
        {
          ...prev,
          materialId,
          subjectId,
          updatedAtMs: nowMs,
        },
        { nowMs }
      );
    },
    [commitTimerState]
  );

  const setTimerSelectedMaterialId = React.useCallback(
    (id: string) => {
      const prev = timerStateRef.current;
      if (prev.materialId === id) return;
      const matched = materials.find((m) => m.id === id);
      bindMaterial(id, matched?.subjectId || '');
    },
    [materials, bindMaterial]
  );

  const setTimerSeconds = React.useCallback<React.Dispatch<React.SetStateAction<number>>>(
    (value) => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      const currentSnap = deriveTimerSnapshot(prev, nowMs);
      const nextSec = Math.max(
        0,
        Math.floor(typeof value === 'function' ? value(currentSnap.timerSeconds) : value)
      );
      commitTimerState(
        {
          ...prev,
          timerType: 'countup',
          accumulatedMs: nextSec * 1000,
          startedAtMs: prev.isRunning ? nowMs : null,
          updatedAtMs: nowMs,
        },
        { nowMs }
      );
    },
    [commitTimerState]
  );

  const setCountdownRemaining = React.useCallback<React.Dispatch<React.SetStateAction<number>>>(
    (value) => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      const currentSnap = deriveTimerSnapshot(prev, nowMs);
      const targetSec = clampTargetMinutes(prev.targetMinutes) * 60;
      const nextRem = Math.min(
        targetSec,
        Math.max(
          0,
          Math.floor(typeof value === 'function' ? value(currentSnap.countdownRemaining) : value)
        )
      );
      const nextElapsedMs = (targetSec - nextRem) * 1000;
      commitTimerState(
        {
          ...prev,
          timerType: 'countdown',
          accumulatedMs: nextElapsedMs,
          isRunning: prev.isRunning && nextRem > 0,
          startedAtMs: prev.isRunning && nextRem > 0 ? nowMs : null,
          updatedAtMs: nowMs,
        },
        { nowMs }
      );
    },
    [commitTimerState]
  );

  const setCountdownFinished = React.useCallback(
    (finished: boolean) => {
      const nowMs = Date.now();
      const prev = timerStateRef.current;
      const targetMs = clampTargetMinutes(prev.targetMinutes) * 60 * 1000;
      commitTimerState(
        finished
          ? {
              ...prev,
              timerType: 'countdown',
              isRunning: false,
              accumulatedMs: targetMs,
              startedAtMs: null,
              updatedAtMs: nowMs,
            }
          : {
              ...prev,
              accumulatedMs: prev.accumulatedMs >= targetMs ? 0 : prev.accumulatedMs,
              startedAtMs: prev.isRunning ? nowMs : null,
              updatedAtMs: nowMs,
            },
        { nowMs }
      );
    },
    [commitTimerState]
  );

  const globalTimer = useMemo(
    () => ({
      timerType: timerSnapshot.timerType,
      setTimerType,
      timerSeconds: timerSnapshot.timerSeconds,
      setTimerSeconds,
      isRunning: timerSnapshot.isRunning,
      setIsRunning,
      targetMinutes: timerSnapshot.targetMinutes,
      setTargetMinutes,
      countdownRemaining: timerSnapshot.countdownRemaining,
      setCountdownRemaining,
      countdownFinished: timerSnapshot.countdownFinished,
      setCountdownFinished,
      elapsedSeconds: timerSnapshot.elapsedSeconds,
      hasActiveTimer: timerSnapshot.hasActiveTimer,
      toggleTimer,
      resetTimer,
      selectedMaterialId: timerSnapshot.selectedMaterialId,
      selectedSubjectId: timerSnapshot.selectedSubjectId,
      setSelectedMaterialId: setTimerSelectedMaterialId,
      bindMaterial,
    }),
    [
      timerSnapshot,
      setTimerType,
      setTimerSeconds,
      setIsRunning,
      setTargetMinutes,
      setCountdownRemaining,
      setCountdownFinished,
      toggleTimer,
      resetTimer,
      setTimerSelectedMaterialId,
      bindMaterial,
    ]
  );

  const accentForeground = getContrastTextColor(accentColor);

  // テーマ・アクセントカラーのCSS変数適用
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent-color', accentColor);
    root.style.setProperty('--accent-foreground', accentForeground);
    root.style.setProperty('--accent-glow', `${accentColor}33`);
    
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('tulips_theme', theme);
    localStorage.setItem('tulips_accent_color', accentColor);
  }, [theme, accentColor, accentForeground]);

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('tulips_sidebar_collapsed', String(next));
      return next;
    });
  };

  const setTheme = (newTheme: 'light' | 'dark') => {
    setThemeState(newTheme);
    // デフォルトアクセントカラーを使用している場合は新テーマのデフォルトへ自動追従
    setAccentColorState((current) => {
      if (
        current === LIGHT_DEFAULT_ACCENT ||
        current === DARK_DEFAULT_ACCENT ||
        current === '#65cf77'
      ) {
        return newTheme === 'dark' ? DARK_DEFAULT_ACCENT : LIGHT_DEFAULT_ACCENT;
      }
      return current;
    });
  };

  const setAccentColor = (newColor: string) => {
    setAccentColorState(newColor);
  };

  const refreshSeqRef = React.useRef<number>(0);

  const refreshData = React.useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const user = await services.authRepository.getCurrentUser();
      if (seq !== refreshSeqRef.current) return;
      setCurrentUser(user);

      const todayJst = getJstTodayIso();
      if (todayJst !== currentJstDateRef.current) {
        currentJstDateRef.current = todayJst;
        setCurrentJstDate(todayJst);
      }

      if (user) {
        const studentId = user.role === 'student' ? user.id : 'student-001';
        const isStaff = user.role === 'teacher' || user.role === 'system';
        const [statsData, tasksData, subjectsData, materialsData, studentTasksData, allTasksData, userCategoriesData] = await Promise.all([
          services.studyRecordRepository.calculateStatistics(user.id, todayJst),
          services.taskRepository.getTasks({
            grade: user.role === 'student' ? user.grade : undefined,
            classRoom: user.role === 'student' ? user.classRoom : undefined,
          }),
          services.materialRepository.getSubjects(),
          services.materialRepository.getMaterials(),
          services.studentTaskRepository.getTasksByUser(studentId),
          isStaff ? services.studentTaskRepository.getAllTasks() : Promise.resolve([]),
          services.userMaterialCategoryRepository.getCategories(user.id).catch(() => []),
        ]);
        if (seq !== refreshSeqRef.current) return;

        setStats(statsData);
        setTasks(tasksData);
        setSubjects(subjectsData);
        setMaterials(materialsData);
        setUserCategories(userCategoriesData);
        setStudentTasks(studentTasksData);
        setAllStudentTasks(isStaff ? allTasksData : studentTasksData);
      } else {
        setStats(null);
        setUserCategories([]);
        setStudentTasks([]);
        setAllStudentTasks([]);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // ロール変更・ログイン復帰時に許可されていないタブにいる場合は自動的に正規初期タブへ補正
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'student') {
      const allowed: NavTab[] = ['home', 'record', 'stats', 'schedule', 'ranking', 'settings'];
      if (!allowed.includes(activeTab)) {
        setActiveTab('home');
      }
    } else if (currentUser.role === 'teacher') {
      const allowed: NavTab[] = ['teacher_stats', 'teacher_tasks', 'teacher_materials', 'settings'];
      if (!allowed.includes(activeTab)) {
        setActiveTab('teacher_stats');
      }
    }
  }, [currentUser?.id, currentUser?.role, activeTab]);

  // Supabase Realtime カスタムフックによる自動購読（URL入力不要）
  useSupabaseRealtime('study_records', React.useCallback(() => {
    refreshData();
  }, [refreshData]));

  useSupabaseRealtime('regular_test_tasks', React.useCallback(() => {
    refreshData();
  }, [refreshData]));

  useSupabaseRealtime('student_tasks', React.useCallback(() => {
    refreshData();
  }, [refreshData]));

  useSupabaseRealtime('users', React.useCallback(() => {
    refreshData();
  }, [refreshData]));

  useSupabaseRealtime('materials', React.useCallback(() => {
    refreshData();
  }, [refreshData]));

  useEffect(() => {
    refreshData();

    // サーバーから Supabase 設定を同期取得（別端末でも自動設定）
    syncSupabaseConfigFromServer().then((updated) => {
      if (updated) refreshData();
    });

    // 2. ConoHa サーバー SSE (/api/events) による全端末リアルタイム同期
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource('/api/events');
      eventSource.onmessage = (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload?.event === 'data_changed') {
            refreshData();
          }
        } catch {}
      };
    } catch {}

    // 3. 5秒おきのバックアップ自動ポーリング（通信瞬断時も確実に最新化）
    const interval = setInterval(() => {
      refreshData();
    }, 5000);

    // 4. ウィンドウ・タブ復帰時の即時最新化
    const onFocus = () => {
      refreshData();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      if (eventSource) eventSource.close();
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Firebase Auth 準備ゲート（onSnapshot を認証完了後にのみ開始する）
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseAuthState({
        ready: true,
        uid: fbUser?.uid || null,
        emailVerified: Boolean(fbUser?.emailVerified),
      });
    });
    return unsubscribe;
  }, []);

  const isUserSignedInApp = Boolean(currentUser?.id);
  const currentUserId = currentUser?.id || '';

  // 教材プリセットのリアルタイム購読（Firestore onSnapshot / デモ時はキャッシュ同期）
  useEffect(() => {
    if (!firebaseAuthState.ready || !isUserSignedInApp) {
      setSavedMaterialPresets([]);
      setHasSavedMaterialPresets(false);
      return;
    }

    const unsubscribe = services.materialPresetRepository.subscribePresets(
      (payload) => {
        setHasSavedMaterialPresets(payload.hasSaved);
        setSavedMaterialPresets(payload.presets);

        // プリセット内に未取得の新規教材IDが含まれる場合のみ1回だけ教材マスタを軽量再取得
        if (payload.hasSaved && !isRefetchingMaterialsRef.current) {
          const knownIds = new Set(materialsRef.current.map((m) => m.id));
          let foundMissing = false;
          for (const preset of payload.presets) {
            for (const mid of preset.materialIds) {
              if (!knownIds.has(mid) && !attemptedMissingMaterialIdsRef.current.has(mid)) {
                attemptedMissingMaterialIdsRef.current.add(mid);
                foundMissing = true;
              }
            }
          }
          if (foundMissing) {
            isRefetchingMaterialsRef.current = true;
            services.materialRepository
              .getMaterials()
              .then((fresh) => {
                setMaterials(fresh);
              })
              .catch(() => {})
              .finally(() => {
                isRefetchingMaterialsRef.current = false;
              });
          }
        }
      },
      (err) => {
        console.warn('[AppContext] materialPresets subscription error:', err);
      }
    );

    return unsubscribe;
  }, [firebaseAuthState.ready, firebaseAuthState.uid, firebaseAuthState.emailVerified, isUserSignedInApp]);

  // 生徒別・学校指定教材の表示カスタマイズ差分のリアルタイム購読
  useEffect(() => {
    if (!firebaseAuthState.ready || !currentUserId) {
      setUserMaterialVisibility(normalizeUserMaterialVisibility(''));
      return;
    }

    const unsubscribe = services.userMaterialVisibilityRepository.subscribeVisibility(
      currentUserId,
      (visibility) => {
        setUserMaterialVisibility(visibility);
      },
      (err) => {
        console.warn('[AppContext] userMaterialVisibility subscription error:', err);
      }
    );

    return unsubscribe;
  }, [firebaseAuthState.ready, firebaseAuthState.uid, firebaseAuthState.emailVerified, currentUserId]);

  // 有効な教材プリセット（初回保存前は既存教材の旧属性から非破壊フォールバック算出）
  const materialPresets = useMemo(
    () => resolveEffectiveMaterialPresets(savedMaterialPresets, hasSavedMaterialPresets, materials),
    [savedMaterialPresets, hasSavedMaterialPresets, materials]
  );

  // 日本時間 00:00 の日付切り替わりを自動検知（タブ維持・スリープ復帰対応）
  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;

    const syncJstDate = (shouldRefresh: boolean) => {
      const nextDate = getJstTodayIso();
      if (nextDate !== currentJstDateRef.current) {
        currentJstDateRef.current = nextDate;
        setCurrentJstDate(nextDate);
        if (shouldRefresh) {
          refreshData();
        }
      }
    };

    const scheduleNextMidnight = () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      midnightTimer = setTimeout(() => {
        syncJstDate(true);
        scheduleNextMidnight();
      }, getMsUntilNextJstMidnight());
    };

    syncJstDate(false);
    scheduleNextMidnight();

    const onFocus = () => {
      syncJstDate(false);
      scheduleNextMidnight();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncJstDate(true);
        scheduleNextMidnight();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshData]);

  // 全アクティブタスクの日割りペース情報をリアルタイム算出（日本時間基準）
  const activeStudentTaskPaces = useMemo(() => {
    return studentTasks.map((t) => calculateTaskPace(t, currentJstDate));
  }, [studentTasks, currentJstDate]);

  // 生徒タスクの操作
  const addStudentTask = async (
    taskData: Omit<StudentTask, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<StudentTask> => {
    const created = await services.studentTaskRepository.addTask(taskData);
    setStudentTasks((prev) => [created, ...prev]);
    return created;
  };

  const updateStudentTask = async (
    id: string,
    updates: Partial<Omit<StudentTask, 'id' | 'createdAt'>>
  ): Promise<StudentTask> => {
    const updated = await services.studentTaskRepository.updateTask(id, updates);
    setStudentTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  };

  const toggleTaskItemCompletion = async (
    taskId: string,
    itemId: string,
    isCompleted: boolean
  ): Promise<void> => {
    const updated = await services.studentTaskRepository.toggleItemCompletion(
      taskId,
      itemId,
      isCompleted
    );
    setStudentTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
  };

  const deleteStudentTask = async (id: string): Promise<void> => {
    await services.studentTaskRepository.deleteTask(id);
    setStudentTasks((prev) => prev.filter((t) => t.id !== id));
  };

  // 教材マスタ操作
  const addMaterial = async (
    materialData: Omit<Material, 'id'>
  ): Promise<Material> => {
    const created = await services.materialRepository.addMaterial(materialData);
    refreshSeqRef.current += 1;
    setMaterials((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
    return created;
  };

  const updateMaterial = async (
    id: string,
    updates: Partial<Omit<Material, 'id'>>
  ): Promise<Material> => {
    if (!currentUser) {
      throw new Error('この教材を編集する権限がありません。');
    }
    const target = materialsRef.current.find((m) => m.id === id);
    if (target && !canUserEditMaterial(target, currentUser)) {
      throw new Error('この教材を編集する権限がありません。');
    }
    if (!target && currentUser.role === 'student') {
      throw new Error('編集対象の教材が見つかりません。');
    }
    let sanitizedUpdates: Partial<Omit<Material, 'id'>> = updates;
    if (currentUser.role === 'student') {
      const {
        isDefault: _isDefault,
        createdByRole: _createdByRole,
        createdByUserId: _createdByUserId,
        targetGrades: _targetGrades,
        targetTracks: _targetTracks,
        targetElectiveSubjects: _targetElectiveSubjects,
        ...allowed
      } = updates;
      sanitizedUpdates = {
        ...allowed,
        isDefault: false,
        createdByRole: 'student',
        createdByUserId: target?.createdByUserId || currentUser.id,
      };
    }
    const updated = await services.materialRepository.updateMaterial(id, sanitizedUpdates);
    refreshSeqRef.current += 1;
    setMaterials((prev) => prev.map((m) => (m.id === id ? updated : m)));
    return updated;
  };

  const deleteMaterials = async (ids: string[]): Promise<number> => {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    const allowedIds = uniqueIds.filter((id) => {
      const target = materialsRef.current.find((m) => m.id === id);
      if (!target) {
        return currentUser?.role === 'teacher' || currentUser?.role === 'system';
      }
      return canUserDeleteMaterial(target, currentUser);
    });
    if (allowedIds.length === 0) return 0;

    const deletedIds: string[] = [];
    const chunkSize = 5;
    for (let i = 0; i < allowedIds.length; i += chunkSize) {
      const chunk = allowedIds.slice(i, i + chunkSize);
      const results = await Promise.all(
        chunk.map(async (id) => {
          try {
            const ok = await services.materialRepository.deleteMaterial(id);
            return ok ? id : null;
          } catch {
            return null;
          }
        })
      );
      for (const deletedId of results) {
        if (deletedId) deletedIds.push(deletedId);
      }
    }

    if (deletedIds.length === 0) return 0;

    const deletedSet = new Set(deletedIds);
    refreshSeqRef.current += 1;
    setMaterials((prev) => prev.filter((m) => !deletedSet.has(m.id)));

    if (currentUser?.id) {
      const affectedCategories = userCategories.filter((c) =>
        c.materialIds.some((mid) => deletedSet.has(mid))
      );
      if (affectedCategories.length > 0) {
        setUserCategories((prev) =>
          prev.map((c) =>
            c.materialIds.some((mid) => deletedSet.has(mid))
              ? { ...c, materialIds: c.materialIds.filter((mid) => !deletedSet.has(mid)) }
              : c
          )
        );
        await Promise.all(
          affectedCategories.map((c) =>
            services.userMaterialCategoryRepository
              .updateCategory(currentUser.id, c.id, {
                materialIds: c.materialIds.filter((mid) => !deletedSet.has(mid)),
              })
              .catch(() => {})
          )
        );
      }

      // 教員・管理者が学校教材を削除した際は、参照中の保存済みプリセットからも1回のバッチで除外
      if (
        hasSavedMaterialPresets &&
        (currentUser.role === 'teacher' || currentUser.role === 'system')
      ) {
        const affectedPresets = savedMaterialPresets.filter((p) =>
          p.materialIds.some((mid) => deletedSet.has(mid))
        );
        if (affectedPresets.length > 0) {
          const batchEntries = affectedPresets.map((p) => ({
            id: p.id,
            materialIds: p.materialIds.filter((mid) => !deletedSet.has(mid)),
          }));
          try {
            const merged = await services.materialPresetRepository.savePresetsBatch(batchEntries);
            setHasSavedMaterialPresets(true);
            setSavedMaterialPresets(merged);
          } catch {}
        }
      }
    }

    return deletedIds.length;
  };

  const deleteMaterial = async (id: string): Promise<boolean> => {
    const deletedCount = await deleteMaterials([id]);
    return deletedCount > 0;
  };

  // 教材プリセット操作（教員・管理者）
  const saveMaterialPreset = async (
    presetId: MaterialPresetId,
    materialIds: string[]
  ): Promise<void> => {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'system')) {
      throw new Error('プリセットの編集権限がありません。');
    }
    const cleanIds = sanitizeMaterialIdArray(materialIds);

    if (hasSavedMaterialPresets) {
      const existing = savedMaterialPresets.find((p) => p.id === presetId);
      const prevIds = existing?.materialIds || [];
      if (
        prevIds.length === cleanIds.length &&
        prevIds.every((val, idx) => val === cleanIds[idx])
      ) {
        return;
      }
    }

    const merged = await services.materialPresetRepository.savePreset(
      presetId,
      cleanIds,
      hasSavedMaterialPresets ? undefined : materialPresets
    );
    setHasSavedMaterialPresets(true);
    setSavedMaterialPresets(merged);
  };

  const initializeAllMaterialPresetsFromCurrent = async (): Promise<void> => {
    if (!currentUser || (currentUser.role !== 'teacher' && currentUser.role !== 'system')) {
      throw new Error('プリセットの編集権限がありません。');
    }
    const entries = materialPresets.map((p) => ({
      id: p.id,
      materialIds: sanitizeMaterialIdArray(p.materialIds),
    }));
    const merged = await services.materialPresetRepository.savePresetsBatch(entries);
    setHasSavedMaterialPresets(true);
    setSavedMaterialPresets(merged);
  };

  // 生徒別・学校指定教材の表示カスタマイズ差分保存
  const saveUserMaterialVisibility = async (input: {
    addedSchoolMaterialIds: string[];
    hiddenSchoolMaterialIds: string[];
  }): Promise<void> => {
    if (!currentUser?.id) {
      throw new Error('ログインが必要です。');
    }
    const normalized = normalizeUserMaterialVisibility(currentUser.id, input);
    const sameAdded =
      normalized.addedSchoolMaterialIds.length ===
        userMaterialVisibility.addedSchoolMaterialIds.length &&
      normalized.addedSchoolMaterialIds.every(
        (val, idx) => val === userMaterialVisibility.addedSchoolMaterialIds[idx]
      );
    const sameHidden =
      normalized.hiddenSchoolMaterialIds.length ===
        userMaterialVisibility.hiddenSchoolMaterialIds.length &&
      normalized.hiddenSchoolMaterialIds.every(
        (val, idx) => val === userMaterialVisibility.hiddenSchoolMaterialIds[idx]
      );
    if (sameAdded && sameHidden) return;

    const saved = await services.userMaterialVisibilityRepository.saveVisibility(currentUser.id, {
      addedSchoolMaterialIds: normalized.addedSchoolMaterialIds,
      hiddenSchoolMaterialIds: normalized.hiddenSchoolMaterialIds,
    });
    setUserMaterialVisibility(saved);
  };

  // アカウント別ユーザー定義カテゴリ操作
  const createUserCategory = async (input: {
    name: string;
    color?: string;
    materialIds?: string[];
  }): Promise<UserMaterialCategory> => {
    if (!currentUser?.id) {
      throw new Error('ログインが必要です。');
    }
    const created = await services.userMaterialCategoryRepository.createCategory(currentUser.id, {
      ...input,
      sortOrder: userCategories.length,
    });
    refreshSeqRef.current += 1;
    setUserCategories((prev) =>
      [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder)
    );
    return created;
  };

  const updateUserCategory = async (
    categoryId: string,
    updates: Partial<Pick<UserMaterialCategory, 'name' | 'color' | 'sortOrder' | 'materialIds'>>
  ): Promise<UserMaterialCategory> => {
    if (!currentUser?.id) {
      throw new Error('ログインが必要です。');
    }
    const updated = await services.userMaterialCategoryRepository.updateCategory(
      currentUser.id,
      categoryId,
      updates
    );
    refreshSeqRef.current += 1;
    setUserCategories((prev) =>
      prev
        .map((c) => (c.id === categoryId ? updated : c))
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
    return updated;
  };

  const deleteUserCategory = async (categoryId: string): Promise<boolean> => {
    if (!currentUser?.id) return false;
    const ok = await services.userMaterialCategoryRepository.deleteCategory(
      currentUser.id,
      categoryId
    );
    if (ok) {
      refreshSeqRef.current += 1;
      setUserCategories((prev) => prev.filter((c) => c.id !== categoryId));
    }
    return ok;
  };

  const setMaterialCategoriesForMaterial = async (
    materialId: string,
    targetCategoryIds: string[]
  ): Promise<void> => {
    if (!currentUser?.id) return;
    const targetSet = new Set(targetCategoryIds);
    const changed = userCategories.filter((cat) => {
      const currentlyHas = cat.materialIds.includes(materialId);
      const shouldHave = targetSet.has(cat.id);
      return currentlyHas !== shouldHave;
    });
    if (changed.length === 0) return;

    const updatedList = await Promise.all(
      changed.map((cat) => {
        const nextIds = targetSet.has(cat.id)
          ? [...cat.materialIds, materialId]
          : cat.materialIds.filter((id) => id !== materialId);
        return services.userMaterialCategoryRepository.updateCategory(
          currentUser.id,
          cat.id,
          { materialIds: nextIds }
        );
      })
    );
    refreshSeqRef.current += 1;
    const updatedMap = new Map(updatedList.map((u) => [u.id, u]));
    setUserCategories((prev) =>
      prev.map((c) => updatedMap.get(c.id) || c)
    );
  };

  const reorderUserCategory = async (
    categoryId: string,
    direction: 'up' | 'down'
  ): Promise<void> => {
    if (!currentUser?.id) return;
    const ordered = [...userCategories].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = ordered.findIndex((c) => c.id === categoryId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;

    const currentItem = ordered[idx];
    const swapItem = ordered[targetIdx];
    const nextOrderCurrent = targetIdx;
    const nextOrderSwap = idx;

    const [u1, u2] = await Promise.all([
      services.userMaterialCategoryRepository.updateCategory(currentUser.id, currentItem.id, {
        sortOrder: nextOrderCurrent,
      }),
      services.userMaterialCategoryRepository.updateCategory(currentUser.id, swapItem.id, {
        sortOrder: nextOrderSwap,
      }),
    ]);
    refreshSeqRef.current += 1;
    setUserCategories((prev) =>
      prev
        .map((c) => (c.id === u1.id ? u1 : c.id === u2.id ? u2 : c))
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  };

  const switchUserRole = async (role: UserRole) => {
    setIsLoading(true);
    try {
      const updated = await services.authRepository.switchRole(role);
      setCurrentUser(updated);
      if (updated.role === 'teacher') {
        setActiveTab('teacher_stats');
      } else if (updated.role === 'system') {
        setActiveTab('system_users');
      } else {
        setActiveTab('home');
      }
      await refreshData();
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async (role: UserRole = 'student') => {
    setIsLoading(true);
    try {
      const user = await services.authRepository.loginWithGoogle(role);
      setCurrentUser(user);
      if (user.role === 'system') {
        setActiveTab('system_users');
      } else if (user.role === 'teacher') {
        setActiveTab('teacher_stats');
      } else {
        setActiveTab('home');
      }
      await refreshData();
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    await services.authRepository.logout();
    setIsRecordSheetOpen(false);
    setCurrentUser(null);
    setStats(null);
    setUserCategories([]);
    setSavedMaterialPresets([]);
    setHasSavedMaterialPresets(false);
    setUserMaterialVisibility(normalizeUserMaterialVisibility(''));
    setStudentTasks([]);
    setAllStudentTasks([]);
  };

  const updateUserProfile = async (updates: Partial<Omit<User, 'id' | 'email'>>) => {
    const updated = await services.authRepository.updateProfile(updates);
    setCurrentUser(updated);
    await refreshData();
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        currentJstDate,
        activeTab,
        setActiveTab,
        isSidebarCollapsed,
        toggleSidebar,
        theme,
        setTheme,
        accentColor,
        accentForeground,
        setAccentColor,
        stats,
        tasks,
        subjects,
        materials,
        studentTasks,
        allStudentTasks,
        activeStudentTaskPaces,
        isLoading,
        refreshData,
        switchUserRole,
        loginWithGoogle,
        logout,
        updateUserProfile,
        addStudentTask,
        updateStudentTask,
        toggleTaskItemCompletion,
        deleteStudentTask,
        addMaterial,
        updateMaterial,
        deleteMaterial,
        deleteMaterials,
        materialPresets,
        hasSavedMaterialPresets,
        saveMaterialPreset,
        initializeAllMaterialPresetsFromCurrent,
        userMaterialVisibility,
        saveUserMaterialVisibility,
        userCategories,
        createUserCategory,
        updateUserCategory,
        deleteUserCategory,
        setMaterialCategoriesForMaterial,
        reorderUserCategory,
        pendingRegularTaskForStudentPlan,
        setPendingRegularTaskForStudentPlan,
        taskEditorIntent,
        setTaskEditorIntent,
        openTaskEditorFromRegularTask,
        openTaskEditorForExistingTask,
        materialEditorIntent,
        setMaterialEditorIntent,
        pendingRecordContext,
        setPendingRecordContext,
        navigateToRecordFromTask,
        lastRecordedSubjectId,
        setLastRecordedSubjectId,
        isRecordSheetOpen,
        setIsRecordSheetOpen,
        globalTimer,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
