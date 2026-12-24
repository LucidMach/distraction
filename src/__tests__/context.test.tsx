import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { act, render } from '@testing-library/react-native';

import {
  setNativeSwarmConfig,
} from '../../modules/instagram-timer';
import {
  defaultSwarmConfig,
  stopNotificationSwarm,
} from '../services/swarm';
import { todayKey } from '../services/timer';
import { TimerProvider, useTimer, type TimerContextValue } from '../state/TimerContext';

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

jest.mock('expo-notifications', () => ({
  AndroidImportance: { MAX: 5 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  setNotificationHandler: jest.fn(),
}));

jest.mock('../../modules/instagram-timer', () => ({
  isNativeAvailable: false,
  getNativeState: jest.fn(() => null),
  setNativeLimitMinutes: jest.fn(() => null),
  resetNativeToday: jest.fn(() => null),
  setNativeSwarmConfig: jest.fn(),
  startNativeWatcher: jest.fn(() => false),
  stopNativeWatcher: jest.fn(),
  openUsageAccessSettings: jest.fn(() => false),
  openShortcutsApp: jest.fn(() => false),
}));

jest.mock('../services/swarm', () => {
  const actual = jest.requireActual('../services/swarm');
  return {
    ...actual,
    armNotificationSwarm: jest.fn(async () => 5),
    fireSingleSwarmAlert: jest.fn(async () => undefined),
    stopNotificationSwarm: jest.fn(async () => undefined),
    hasNotificationPermission: jest.fn(async () => true),
    requestNotificationAccess: jest.fn(async () => true),
    configureSwarmNotifications: jest.fn(),
  };
});

async function renderTimerContext() {
  const latest: { current: TimerContextValue | null } = { current: null };
  function Consumer() {
    latest.current = useTimer();
    return null;
  }
  const utils = await render(
    <TimerProvider>
      <Consumer />
    </TimerProvider>
  );
  return {
    get ctx(): TimerContextValue {
      if (!latest.current) throw new Error('Context not mounted');
      return latest.current;
    },
    ...utils,
  };
}

describe('TimerContext.tsx — Adversarial Red Team Suite', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it('back-to-back addMinutes calls accumulate instead of losing updates to stale closures', async () => {
    const h = await renderTimerContext();
    await act(async () => {
      await Promise.all([h.ctx.addMinutes(5), h.ctx.addMinutes(5)]);
    });
    // Expected: 5m + 5m = 10m (600s). Stale closure bug will overwrite with 300s!
    expect(h.ctx.timer.todaySeconds).toBe(600);
  });

  it('back-to-back simulateOpenInstagram + addMinutes preserves inInstagram=true', async () => {
    const h = await renderTimerContext();
    await act(async () => {
      await Promise.all([h.ctx.simulateOpenInstagram(), h.ctx.addMinutes(2)]);
    });
    // Stale closure in addMinutes will overwrite inInstagram back to false!
    expect(h.ctx.timer.inInstagram).toBe(true);
    expect(h.ctx.timer.todaySeconds).toBe(120);
  });

  it('updateLimit clamps at 1m floor, 240m ceiling, and rejects NaN / 0 / -5', async () => {
    const h = await renderTimerContext();

    await act(async () => h.ctx.updateLimit(0));
    expect(h.ctx.timer.limitMinutes).toBe(1);

    await act(async () => h.ctx.updateLimit(-5));
    expect(h.ctx.timer.limitMinutes).toBe(1);

    await act(async () => h.ctx.updateLimit(999));
    expect(h.ctx.timer.limitMinutes).toBe(240);

    // NaN attack!
    await act(async () => h.ctx.updateLimit(NaN));
    expect(Number.isFinite(h.ctx.timer.limitMinutes)).toBe(true);
    expect(h.ctx.timer.limitMinutes).toBeGreaterThanOrEqual(1);
    expect(h.ctx.timer.limitMinutes).toBeLessThanOrEqual(240);
  });

  it('resetToday clears active session, notificationsToday, history[today], and stops swarm', async () => {
    const h = await renderTimerContext();
    await act(async () => {
      await h.ctx.simulateOpenInstagram();
      await h.ctx.addMinutes(20); // exceeds 15m default -> increments notificationsToday
    });
    expect(h.ctx.timer.inInstagram).toBe(true);
    expect(h.ctx.timer.sessionStartedAtMs).toBeGreaterThan(0);
    expect(h.ctx.timer.todaySeconds).toBe(1200);
    expect(h.ctx.timer.notificationsToday).toBeGreaterThan(0);

    await act(async () => {
      await h.ctx.resetToday();
    });

    const today = todayKey();
    expect(h.ctx.timer.inInstagram).toBe(false);
    expect(h.ctx.timer.sessionStartedAtMs).toBe(0);
    expect(h.ctx.timer.todaySeconds).toBe(0);
    expect(h.ctx.timer.notificationsToday).toBe(0);
    expect(h.ctx.history[today].seconds).toBe(0);
    expect(h.ctx.history[today].notifications).toBe(0);
    expect(stopNotificationSwarm).toHaveBeenCalled();
  });

  it('updateSwarmConfig & resetSwarmConfig sync offsets and messages to native bridge', async () => {
    const h = await renderTimerContext();
    const custom = {
      ...defaultSwarmConfig(),
      phase1FollowUpSec: 45,
      messages: [{ title: 'CUSTOM', body: 'Stop now' }],
    };

    await act(async () => h.ctx.updateSwarmConfig(custom));
    expect(setNativeSwarmConfig).toHaveBeenCalledWith(
      expect.any(Array),
      JSON.stringify(custom.messages)
    );

    (setNativeSwarmConfig as jest.Mock).mockClear();
    await act(async () => h.ctx.resetSwarmConfig());
    expect(setNativeSwarmConfig).toHaveBeenCalledWith(
      expect.any(Array),
      JSON.stringify(defaultSwarmConfig().messages)
    );
  });

  it('addMinutes(NaN) and addMinutes(Infinity) do not corrupt todaySeconds to NaN or Infinity', async () => {
    const h = await renderTimerContext();
    await act(async () => h.ctx.addMinutes(2));
    expect(h.ctx.timer.todaySeconds).toBe(120);

    await act(async () => h.ctx.addMinutes(NaN));
    expect(Number.isFinite(h.ctx.timer.todaySeconds)).toBe(true);
    expect(h.ctx.timer.todaySeconds).toBe(120);

    await act(async () => h.ctx.addMinutes(Infinity));
    expect(Number.isFinite(h.ctx.timer.todaySeconds)).toBe(true);
    expect(h.ctx.timer.todaySeconds).toBe(120);
  });

  it('simulateCloseInstagram() when already closed does not double-count or corrupt todaySeconds', async () => {
    const h = await renderTimerContext();
    await act(async () => h.ctx.addMinutes(3));
    expect(h.ctx.timer.inInstagram).toBe(false);
    expect(h.ctx.timer.todaySeconds).toBe(180);

    await act(async () => h.ctx.simulateCloseInstagram());
    expect(h.ctx.timer.inInstagram).toBe(false);
    expect(h.ctx.timer.sessionStartedAtMs).toBe(0);
    expect(h.ctx.timer.todaySeconds).toBe(180);
  });
});
