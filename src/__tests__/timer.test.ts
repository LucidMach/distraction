import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  TimerState,
  defaultTimerState,
  formatTime,
  getLiveSeconds,
  loadTimerState,
  syncHistoryForDay,
  todayKey,
} from '../services/timer';

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => (key in store ? store[key] : null)),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

const STORAGE_KEY = '@distraction/instagram_timer_v1';

describe('timer.ts — Adversarial Red Team Suite', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  describe('1. Midnight rollover mid-session in getLiveSeconds', () => {
    it('counts ONLY seconds since midnight when a session crosses midnight (23:55 -> 00:05)', () => {
      const yesterdayStart = new Date(2026, 2, 14, 23, 55, 0, 0); // 2026-03-14 23:55:00
      const todayCheck = new Date(2026, 2, 15, 0, 5, 0, 0); // 2026-03-15 00:05:00

      const state: TimerState = {
        date: todayKey(yesterdayStart),
        limitMinutes: 15,
        todaySeconds: 400,
        notificationsToday: 1,
        inInstagram: true,
        sessionStartedAtMs: yesterdayStart.getTime(),
        history: {},
      };

      // Today (2026-03-15) has only 5 minutes (300s) elapsed since 00:00:00, NOT 10 minutes (600s)
      expect(getLiveSeconds(state, todayCheck.getTime())).toBe(300);
    });
  });

  describe('2. Stale active session across days in loadTimerState', () => {
    it('does NOT carry yesterday inInstagram=true and sessionStartedAtMs into today', async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayKey = todayKey(yesterday);
      const staleStartMs = yesterday.getTime();

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: yesterdayKey,
          limitMinutes: 20,
          todaySeconds: 600,
          notificationsToday: 2,
          inInstagram: true,
          sessionStartedAtMs: staleStartMs,
          history: {},
        })
      );

      const loaded = await loadTimerState();
      expect(loaded.date).toBe(todayKey());
      expect(loaded.todaySeconds).toBe(0);
      expect(loaded.notificationsToday).toBe(0);
      expect(loaded.inInstagram).toBe(false);
      expect(loaded.sessionStartedAtMs).toBe(0);
    });
  });

  describe('3. NaN / Infinity / negative / 0 / string-corrupted numbers', () => {
    it('formatTime handles NaN, Infinity, -Infinity, negative values, and float hour boundaries safely', () => {
      expect(formatTime(NaN)).toBe('00:00');
      expect(formatTime(Infinity)).toBe('00:00');
      expect(formatTime(-Infinity)).toBe('00:00');
      expect(formatTime(-125)).toBe('00:00');
      expect(formatTime(0)).toBe('00:00');
      expect(formatTime(59.99)).toBe('00:59');
      expect(formatTime(3599.9)).toBe('59:59');
      expect(formatTime(3600)).toBe('1:00:00');
      expect(formatTime(3661)).toBe('1:01:01');
    });

    it('getLiveSeconds handles NaN / negative todaySeconds and NaN sessionStartedAtMs safely', () => {
      const now = Date.now();
      const corruptState: TimerState = {
        date: todayKey(new Date(now)),
        limitMinutes: 15,
        todaySeconds: NaN,
        notificationsToday: 0,
        inInstagram: true,
        sessionStartedAtMs: NaN,
        history: {},
      };
      const result = getLiveSeconds(corruptState, now);
      expect(Number.isFinite(result)).toBe(true);
      expect(result).toBeGreaterThanOrEqual(0);
    });

    it('loadTimerState sanitizes 0, negative, huge, and string-corrupted numbers from AsyncStorage', async () => {
      const today = todayKey();
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: today,
          limitMinutes: 'not-a-number',
          todaySeconds: '999',
          notificationsToday: -5,
          inInstagram: false,
          sessionStartedAtMs: -100,
          history: {},
        })
      );

      const loaded = await loadTimerState();
      expect(loaded.limitMinutes).toBe(15);
      expect(loaded.todaySeconds).toBe(0);
      expect(loaded.notificationsToday).toBe(0);
      expect(loaded.sessionStartedAtMs).toBe(0);
    });

    it('loadTimerState clamps limitMinutes <= 0 and > 240 and preserves exact 1m and 240m boundaries', async () => {
      const today = todayKey();
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: today,
          limitMinutes: 0,
          todaySeconds: -42,
          notificationsToday: 0,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: {},
        })
      );
      const loadedZero = await loadTimerState();
      expect(loadedZero.limitMinutes).toBe(1);
      expect(loadedZero.todaySeconds).toBe(0);

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: today,
          limitMinutes: 99999,
          todaySeconds: 10,
          notificationsToday: 1,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: {},
        })
      );
      const loadedHuge = await loadTimerState();
      expect(loadedHuge.limitMinutes).toBe(240);

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: today,
          limitMinutes: 1,
          todaySeconds: 0,
          notificationsToday: 0,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: {},
        })
      );
      expect((await loadTimerState()).limitMinutes).toBe(1);

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: today,
          limitMinutes: 240,
          todaySeconds: 0,
          notificationsToday: 0,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: {},
        })
      );
      expect((await loadTimerState()).limitMinutes).toBe(240);
    });

    it('syncHistoryForDay does not write NaN into history', () => {
      const state = defaultTimerState();
      const updated = syncHistoryForDay(state, NaN, NaN, 15);
      expect(Number.isFinite(updated[state.date].seconds)).toBe(true);
      expect(Number.isFinite(updated[state.date].notifications)).toBe(true);
    });
  });

  describe('4. Corrupt history shapes and invalid JSON', () => {
    it('handles invalid JSON in AsyncStorage by returning defaultTimerState', async () => {
      await AsyncStorage.setItem(STORAGE_KEY, '{corrupt json!!!');
      const loaded = await loadTimerState();
      expect(loaded.limitMinutes).toBe(15);
      expect(loaded.todaySeconds).toBe(0);
      expect(loaded.inInstagram).toBe(false);
    });

    it('strips null and non-object / array history instead of crashing or spreading array indices', async () => {
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: todayKey(),
          limitMinutes: 15,
          todaySeconds: 30,
          notificationsToday: 0,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: null,
        })
      );
      const loadedNull = await loadTimerState();
      expect(loadedNull.history[todayKey()]).toEqual({
        seconds: 30,
        notifications: 0,
        limitMinutes: 15,
      });

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: todayKey(),
          limitMinutes: 15,
          todaySeconds: 10,
          notificationsToday: 0,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: ['corrupt-entry'],
        })
      );
      const loadedArray = await loadTimerState();
      expect(Object.keys(loadedArray.history)).toEqual([todayKey()]);
    });
  });

  describe('5. Clock skew, floating-point boundaries, and calendar date boundaries', () => {
    it('getLiveSeconds handles clock skew where nowMs < sessionStartedAtMs without going negative or subtracting from todaySeconds', () => {
      const baseMs = new Date(2026, 2, 15, 12, 0, 0, 0).getTime();
      const state: TimerState = {
        date: todayKey(new Date(baseMs)),
        limitMinutes: 15,
        todaySeconds: 120,
        notificationsToday: 0,
        inInstagram: true,
        sessionStartedAtMs: baseMs + 60_000, // 1 minute in the future
        history: {},
      };
      expect(getLiveSeconds(state, baseMs)).toBe(120);
    });

    it('todayKey formats leap year Feb 29 and year-boundary Dec 31 -> Jan 1 accurately', () => {
      expect(todayKey(new Date(2024, 1, 29, 12, 0, 0))).toBe('2024-02-29');
      expect(todayKey(new Date(2025, 11, 31, 23, 59, 59))).toBe('2025-12-31');
      expect(todayKey(new Date(2026, 0, 1, 0, 0, 0))).toBe('2026-01-01');
    });
  });
});
