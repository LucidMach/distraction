import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@distraction/instagram_timer_v1';

export interface DailyStat {
  seconds: number;
  notifications: number;
  limitMinutes: number;
}

export interface TimerState {
  date: string;
  limitMinutes: number;
  todaySeconds: number;
  notificationsToday: number;
  inInstagram: boolean;
  sessionStartedAtMs: number;
  history: Record<string, DailyStat>;
}

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultTimerState(): TimerState {
  const today = todayKey();
  return {
    date: today,
    limitMinutes: 15,
    todaySeconds: 0,
    notificationsToday: 0,
    inInstagram: false,
    sessionStartedAtMs: 0,
    history: {
      [today]: { seconds: 0, notifications: 0, limitMinutes: 15 },
    },
  };
}

export function syncHistoryForDay(
  state: TimerState,
  seconds: number,
  notifications: number,
  limitMinutes: number
): Record<string, DailyStat> {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const safeNotifications = Number.isFinite(notifications)
    ? Math.max(0, Math.floor(notifications))
    : 0;
  const safeLimitMinutes = Number.isFinite(limitMinutes)
    ? Math.max(1, Math.min(240, Math.round(limitMinutes)))
    : 15;
  return {
    ...state.history,
    [state.date]: {
      seconds: safeSeconds,
      notifications: safeNotifications,
      limitMinutes: safeLimitMinutes,
    },
  };
}

export function getLiveSeconds(state: TimerState, nowMs = Date.now()): number {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const nowDate = new Date(safeNowMs);
  const safeTodaySeconds = Number.isFinite(state.todaySeconds)
    ? Math.max(0, state.todaySeconds)
    : 0;
  const base = state.date === todayKey(nowDate) ? safeTodaySeconds : 0;
  if (
    !state.inInstagram ||
    !Number.isFinite(state.sessionStartedAtMs) ||
    state.sessionStartedAtMs <= 0
  ) {
    return base;
  }
  const startOfDayMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const effectiveStartMs = Math.max(state.sessionStartedAtMs, startOfDayMs);
  const extra = Math.max(0, Math.floor((safeNowMs - effectiveStartMs) / 1000));
  return base + extra;
}

export function formatTime(totalSeconds: number): string {
  const clamped = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export async function loadTimerState(): Promise<TimerState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultTimerState();
    const parsed = JSON.parse(raw) as Partial<TimerState>;
    const today = todayKey();
    const isSameDay = parsed.date === today;
    const limitMinutes =
      typeof parsed.limitMinutes === 'number' && Number.isFinite(parsed.limitMinutes)
        ? Math.max(1, Math.min(240, Math.round(parsed.limitMinutes)))
        : 15;
    const todaySeconds =
      isSameDay && typeof parsed.todaySeconds === 'number' && Number.isFinite(parsed.todaySeconds)
        ? Math.max(0, parsed.todaySeconds)
        : 0;
    const notificationsToday =
      isSameDay &&
      typeof parsed.notificationsToday === 'number' &&
      Number.isFinite(parsed.notificationsToday)
        ? Math.max(0, parsed.notificationsToday)
        : 0;

    const history: Record<string, DailyStat> =
      parsed.history && typeof parsed.history === 'object' && !Array.isArray(parsed.history)
        ? { ...parsed.history }
        : {};

    // Preserve previous day's totals in history on rollover
    if (!isSameDay && parsed.date) {
      history[parsed.date] = {
        seconds:
          typeof parsed.todaySeconds === 'number' && Number.isFinite(parsed.todaySeconds)
            ? Math.max(0, parsed.todaySeconds)
            : 0,
        notifications:
          typeof parsed.notificationsToday === 'number' &&
          Number.isFinite(parsed.notificationsToday)
            ? Math.max(0, parsed.notificationsToday)
            : 0,
        limitMinutes,
      };
    }

    history[today] = {
      seconds: todaySeconds,
      notifications: notificationsToday,
      limitMinutes,
    };

    const inInstagram = isSameDay ? Boolean(parsed.inInstagram) : false;
    const sessionStartedAtMs =
      inInstagram &&
      typeof parsed.sessionStartedAtMs === 'number' &&
      Number.isFinite(parsed.sessionStartedAtMs) &&
      parsed.sessionStartedAtMs > 0
        ? parsed.sessionStartedAtMs
        : 0;

    return {
      date: today,
      limitMinutes,
      todaySeconds,
      notificationsToday,
      inInstagram,
      sessionStartedAtMs,
      history,
    };
  } catch {
    return defaultTimerState();
  }
}

export async function saveTimerState(state: TimerState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}
