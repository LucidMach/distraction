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
  return {
    ...state.history,
    [state.date]: {
      seconds: Math.max(0, Math.floor(seconds)),
      notifications: Math.max(0, Math.floor(notifications)),
      limitMinutes,
    },
  };
}

export function getLiveSeconds(state: TimerState, nowMs = Date.now()): number {
  const base = state.date === todayKey(new Date(nowMs)) ? state.todaySeconds : 0;
  if (!state.inInstagram || state.sessionStartedAtMs <= 0) {
    return base;
  }
  const extra = Math.max(0, Math.floor((nowMs - state.sessionStartedAtMs) / 1000));
  return base + extra;
}

export function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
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
      typeof parsed.limitMinutes === 'number'
        ? Math.max(1, Math.min(240, Math.round(parsed.limitMinutes)))
        : 15;
    const todaySeconds =
      isSameDay && typeof parsed.todaySeconds === 'number' ? Math.max(0, parsed.todaySeconds) : 0;
    const notificationsToday =
      isSameDay && typeof parsed.notificationsToday === 'number'
        ? Math.max(0, parsed.notificationsToday)
        : 0;

    const history: Record<string, DailyStat> =
      parsed.history && typeof parsed.history === 'object' ? { ...parsed.history } : {};

    // Preserve previous day's totals in history on rollover
    if (!isSameDay && parsed.date) {
      history[parsed.date] = {
        seconds: typeof parsed.todaySeconds === 'number' ? Math.max(0, parsed.todaySeconds) : 0,
        notifications:
          typeof parsed.notificationsToday === 'number'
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

    return {
      date: today,
      limitMinutes,
      todaySeconds,
      notificationsToday,
      inInstagram: Boolean(parsed.inInstagram),
      sessionStartedAtMs:
        parsed.inInstagram && typeof parsed.sessionStartedAtMs === 'number'
          ? parsed.sessionStartedAtMs
          : 0,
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
