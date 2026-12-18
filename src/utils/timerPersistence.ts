/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TimerType = 'countup' | 'countdown';

export const DEFAULT_TIMER_TARGET_MINUTES = 25;
export const MAX_TIMER_TARGET_MINUTES = 24 * 60;
const TIMER_STORAGE_KEY_PREFIX = 'tulips_timer_state_v1_';

export interface PersistedTimerState {
  version: 1;
  timerType: TimerType;
  targetMinutes: number;
  isRunning: boolean;
  /** 現在の再生区間が始まる前までに確定済みの累積経過ミリ秒 */
  accumulatedMs: number;
  /** isRunning === true のときの再生開始時刻 (Date.now() ms)。停止中は null */
  startedAtMs: number | null;
  /** タイマーに紐づく教材ID（未紐付け・リセット後は空文字） */
  materialId: string;
  /** タイマーに紐づく教科ID（未紐付け・リセット後は空文字） */
  subjectId: string;
  updatedAtMs: number;
}

export interface TimerSnapshot {
  timerType: TimerType;
  targetMinutes: number;
  isRunning: boolean;
  timerSeconds: number;
  countdownRemaining: number;
  countdownFinished: boolean;
  elapsedSeconds: number;
  hasActiveTimer: boolean;
  selectedMaterialId: string;
  selectedSubjectId: string;
}

export function getTimerStorageKey(userId: string): string {
  return `${TIMER_STORAGE_KEY_PREFIX}${userId}`;
}

export function clampTargetMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_TIMER_TARGET_MINUTES;
  return Math.min(MAX_TIMER_TARGET_MINUTES, Math.max(1, Math.floor(minutes)));
}

export function createIdleTimerState(
  overrides?: Partial<Pick<PersistedTimerState, 'timerType' | 'targetMinutes'>>,
  nowMs: number = Date.now()
): PersistedTimerState {
  return {
    version: 1,
    timerType: overrides?.timerType === 'countdown' ? 'countdown' : 'countup',
    targetMinutes: clampTargetMinutes(overrides?.targetMinutes ?? DEFAULT_TIMER_TARGET_MINUTES),
    isRunning: false,
    accumulatedMs: 0,
    startedAtMs: null,
    materialId: '',
    subjectId: '',
    updatedAtMs: nowMs,
  };
}

export function computeElapsedMs(state: PersistedTimerState, nowMs: number = Date.now()): number {
  const base = Number.isFinite(state.accumulatedMs) ? Math.max(0, state.accumulatedMs) : 0;
  if (!state.isRunning || state.startedAtMs === null || !Number.isFinite(state.startedAtMs)) {
    return base;
  }
  const delta = Math.max(0, nowMs - state.startedAtMs);
  return base + delta;
}

/**
 * 経過時刻に合わせて永続状態を整合させる（バックグラウンド中にカウントダウンが0に達した場合に完了状態へ確定）。
 */
export function reconcileTimerState(
  state: PersistedTimerState,
  nowMs: number = Date.now()
): { state: PersistedTimerState; changed: boolean } {
  const targetMinutes = clampTargetMinutes(state.targetMinutes);
  const targetMs = targetMinutes * 60 * 1000;

  if (state.isRunning && state.startedAtMs === null) {
    return {
      state: { ...state, targetMinutes, isRunning: false, startedAtMs: null, updatedAtMs: nowMs },
      changed: true,
    };
  }

  if (state.timerType === 'countdown') {
    const elapsedMs = computeElapsedMs(state, nowMs);
    if (elapsedMs >= targetMs) {
      if (state.isRunning || state.startedAtMs !== null || state.accumulatedMs !== targetMs) {
        return {
          state: {
            ...state,
            targetMinutes,
            isRunning: false,
            startedAtMs: null,
            accumulatedMs: targetMs,
            updatedAtMs: nowMs,
          },
          changed: true,
        };
      }
    }
  }

  if (targetMinutes !== state.targetMinutes) {
    return {
      state: { ...state, targetMinutes, updatedAtMs: nowMs },
      changed: true,
    };
  }

  return { state, changed: false };
}

export function deriveTimerSnapshot(
  state: PersistedTimerState,
  nowMs: number = Date.now()
): TimerSnapshot {
  const targetMinutes = clampTargetMinutes(state.targetMinutes);
  const targetSeconds = targetMinutes * 60;
  const targetMs = targetSeconds * 1000;
  const elapsedMs = computeElapsedMs(state, nowMs);

  if (state.timerType === 'countdown') {
    const remainingMs = Math.max(0, targetMs - elapsedMs);
    const countdownRemaining = Math.ceil(remainingMs / 1000);
    const countdownFinished = remainingMs === 0;
    const isRunning = state.isRunning && !countdownFinished;
    const elapsedSeconds = Math.max(0, targetSeconds - countdownRemaining);
    const hasActiveTimer = isRunning || elapsedSeconds > 0 || countdownFinished;

    return {
      timerType: 'countdown',
      targetMinutes,
      isRunning,
      timerSeconds: 0,
      countdownRemaining,
      countdownFinished,
      elapsedSeconds,
      hasActiveTimer,
      selectedMaterialId: state.materialId,
      selectedSubjectId: state.subjectId,
    };
  }

  const timerSeconds = Math.floor(elapsedMs / 1000);
  const isRunning = state.isRunning;
  const hasActiveTimer = isRunning || timerSeconds > 0;

  return {
    timerType: 'countup',
    targetMinutes,
    isRunning,
    timerSeconds,
    countdownRemaining: targetSeconds,
    countdownFinished: false,
    elapsedSeconds: timerSeconds,
    hasActiveTimer,
    selectedMaterialId: state.materialId,
    selectedSubjectId: state.subjectId,
  };
}

export function isSameTimerSnapshot(a: TimerSnapshot, b: TimerSnapshot): boolean {
  return (
    a.timerType === b.timerType &&
    a.targetMinutes === b.targetMinutes &&
    a.isRunning === b.isRunning &&
    a.timerSeconds === b.timerSeconds &&
    a.countdownRemaining === b.countdownRemaining &&
    a.countdownFinished === b.countdownFinished &&
    a.elapsedSeconds === b.elapsedSeconds &&
    a.hasActiveTimer === b.hasActiveTimer &&
    a.selectedMaterialId === b.selectedMaterialId &&
    a.selectedSubjectId === b.selectedSubjectId
  );
}

export function startTimerState(
  state: PersistedTimerState,
  nowMs: number = Date.now(),
  binding?: { materialId?: string; subjectId?: string }
): PersistedTimerState {
  const { state: reconciled } = reconcileTimerState(state, nowMs);
  const nextMaterialId =
    binding?.materialId !== undefined ? binding.materialId : reconciled.materialId;
  const nextSubjectId =
    binding?.subjectId !== undefined ? binding.subjectId : reconciled.subjectId;

  if (reconciled.isRunning) {
    if (nextMaterialId === reconciled.materialId && nextSubjectId === reconciled.subjectId) {
      return reconciled;
    }
    return {
      ...reconciled,
      materialId: nextMaterialId,
      subjectId: nextSubjectId,
      updatedAtMs: nowMs,
    };
  }

  const targetMs = clampTargetMinutes(reconciled.targetMinutes) * 60 * 1000;
  const isCountdownCompleted =
    reconciled.timerType === 'countdown' && reconciled.accumulatedMs >= targetMs;

  return {
    ...reconciled,
    isRunning: true,
    accumulatedMs: isCountdownCompleted ? 0 : Math.max(0, reconciled.accumulatedMs),
    startedAtMs: nowMs,
    materialId: nextMaterialId,
    subjectId: nextSubjectId,
    updatedAtMs: nowMs,
  };
}

export function pauseTimerState(
  state: PersistedTimerState,
  nowMs: number = Date.now()
): PersistedTimerState {
  const { state: reconciled } = reconcileTimerState(state, nowMs);
  if (!reconciled.isRunning) {
    return reconciled;
  }
  const elapsedMs = computeElapsedMs(reconciled, nowMs);
  const targetMs = clampTargetMinutes(reconciled.targetMinutes) * 60 * 1000;
  const clampedElapsedMs =
    reconciled.timerType === 'countdown' ? Math.min(targetMs, elapsedMs) : elapsedMs;

  return {
    ...reconciled,
    isRunning: false,
    accumulatedMs: clampedElapsedMs,
    startedAtMs: null,
    updatedAtMs: nowMs,
  };
}

export function parsePersistedTimerState(raw: string | null): PersistedTimerState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.version !== 1) return null;
    const timerType: TimerType = parsed.timerType === 'countdown' ? 'countdown' : 'countup';
    const targetMinutes = clampTargetMinutes(Number(parsed.targetMinutes));
    const isRunning = parsed.isRunning === true;
    const accumulatedMs =
      typeof parsed.accumulatedMs === 'number' && Number.isFinite(parsed.accumulatedMs)
        ? Math.max(0, parsed.accumulatedMs)
        : 0;
    const startedAtMs =
      typeof parsed.startedAtMs === 'number' && Number.isFinite(parsed.startedAtMs)
        ? parsed.startedAtMs
        : null;
    const materialId = typeof parsed.materialId === 'string' ? parsed.materialId : '';
    const subjectId = typeof parsed.subjectId === 'string' ? parsed.subjectId : '';
    const updatedAtMs =
      typeof parsed.updatedAtMs === 'number' && Number.isFinite(parsed.updatedAtMs)
        ? parsed.updatedAtMs
        : Date.now();

    return {
      version: 1,
      timerType,
      targetMinutes,
      isRunning: isRunning && startedAtMs !== null,
      accumulatedMs,
      startedAtMs: isRunning ? startedAtMs : null,
      materialId,
      subjectId,
      updatedAtMs,
    };
  } catch {
    return null;
  }
}

export function readPersistedTimerState(userId: string): PersistedTimerState {
  if (typeof window === 'undefined' || !userId) {
    return createIdleTimerState();
  }
  try {
    const raw = window.localStorage.getItem(getTimerStorageKey(userId));
    return parsePersistedTimerState(raw) || createIdleTimerState();
  } catch {
    return createIdleTimerState();
  }
}

export function writePersistedTimerState(userId: string, state: PersistedTimerState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const snapshot = deriveTimerSnapshot(state, state.updatedAtMs || Date.now());
    const isDefaultIdle =
      !snapshot.hasActiveTimer &&
      state.timerType === 'countup' &&
      state.targetMinutes === DEFAULT_TIMER_TARGET_MINUTES &&
      !state.materialId;
    if (isDefaultIdle) {
      window.localStorage.removeItem(getTimerStorageKey(userId));
      return;
    }
    window.localStorage.setItem(getTimerStorageKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage quota / private mode errors
  }
}
