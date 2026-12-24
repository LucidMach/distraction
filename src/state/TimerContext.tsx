import * as Notifications from 'expo-notifications';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Linking, Platform } from 'react-native';

import {
  getNativeState,
  isNativeAvailable,
  openShortcutsApp,
  openUsageAccessSettings,
  resetNativeToday,
  setNativeLimitMinutes,
  setNativeSwarmConfig,
  startNativeWatcher,
  stopNativeWatcher,
} from '../../modules/instagram-timer';
import {
  armNotificationSwarm,
  buildPhaseOffsets,
  configureSwarmNotifications,
  defaultSwarmConfig,
  fireSingleSwarmAlert,
  hasNotificationPermission,
  loadSwarmConfig,
  requestNotificationAccess,
  saveSwarmConfig,
  stopNotificationSwarm,
  type SwarmConfig,
} from '../services/swarm';
import {
  defaultTimerState,
  getLiveSeconds,
  loadTimerState,
  saveTimerState,
  syncHistoryForDay,
  todayKey,
  type DailyStat,
  type TimerState,
} from '../services/timer';

export interface TimerContextValue {
  timer: TimerState;
  liveSeconds: number;
  limitSeconds: number;
  overBySeconds: number;
  overLimit: boolean;
  progress: number;
  notificationsToday: number;
  history: Record<string, DailyStat>;
  notifGranted: boolean;
  usageGranted: boolean;
  watcherRunning: boolean;
  isNative: boolean;
  devModeUnlocked: boolean;
  swarmConfig: SwarmConfig;
  updateSwarmConfig: (config: SwarmConfig) => void;
  resetSwarmConfig: () => void;
  unlockDevMode: () => void;
  lockDevMode: () => void;
  updateLimit: (minutes: number) => void;
  requestNotifications: () => Promise<boolean>;
  openUsageAccess: () => void;
  toggleWatcher: () => void;
  openShortcuts: () => void;
  simulateOpenInstagram: () => Promise<void>;
  simulateCloseInstagram: () => Promise<void>;
  addMinutes: (mins: number) => Promise<void>;
  fireTestAlert: () => Promise<void>;
  stopSwarm: () => Promise<void>;
  resetToday: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const [timer, setTimer] = useState<TimerState>(defaultTimerState);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [notifGranted, setNotifGranted] = useState(false);
  const [usageGranted, setUsageGranted] = useState(false);
  const [watcherRunning, setWatcherRunning] = useState(false);
  const [devModeUnlocked, setDevModeUnlocked] = useState(false);
  const [swarmConfig, setSwarmConfig] = useState<SwarmConfig>(defaultSwarmConfig);

  const firedWebSwarmRef = useRef<Set<number>>(new Set());

  const syncFromDevice = useCallback(async () => {
    const granted = await hasNotificationPermission();
    setNotifGranted(granted);

    if (isNativeAvailable) {
      const native = getNativeState();
      if (native) {
        setUsageGranted(native.usageAccessGranted);
        setWatcherRunning(native.watcherRunning);
        if (Platform.OS === 'android' && native.usageAccessGranted && !native.watcherRunning) {
          if (startNativeWatcher()) setWatcherRunning(true);
        }
        setTimer((prev) => {
          const next: TimerState = {
            ...prev,
            date: native.date,
            limitMinutes: native.limitMinutes,
            todaySeconds: native.todaySeconds,
            inInstagram: native.inInstagram,
            sessionStartedAtMs: native.sessionStartedAtMs,
            history: syncHistoryForDay(
              { ...prev, date: native.date },
              native.todaySeconds,
              prev.date === native.date ? prev.notificationsToday : 0,
              native.limitMinutes
            ),
          };
          void saveTimerState(next);
          return next;
        });
        return;
      }
    }

    const persisted = await loadTimerState();
    setTimer(persisted);
  }, []);

  useEffect(() => {
    configureSwarmNotifications();
    let mounted = true;

    async function init() {
      const [granted, loadedSwarm] = await Promise.all([
        requestNotificationAccess(),
        loadSwarmConfig(),
      ]);
      if (!mounted) return;
      setNotifGranted(granted);
      setSwarmConfig(loadedSwarm);
      setNativeSwarmConfig(buildPhaseOffsets(loadedSwarm), JSON.stringify(loadedSwarm.messages));

      if (isNativeAvailable) {
        const native = getNativeState();
        if (native && mounted) {
          setUsageGranted(native.usageAccessGranted);
          setWatcherRunning(native.watcherRunning);
          if (Platform.OS === 'android' && native.usageAccessGranted && !native.watcherRunning) {
            if (startNativeWatcher()) setWatcherRunning(true);
          }
          setTimer((prev) => {
            const next: TimerState = {
              ...prev,
              date: native.date,
              limitMinutes: native.limitMinutes,
              todaySeconds: native.todaySeconds,
              inInstagram: native.inInstagram,
              sessionStartedAtMs: native.sessionStartedAtMs,
              history: syncHistoryForDay(
                { ...prev, date: native.date },
                native.todaySeconds,
                prev.date === native.date ? prev.notificationsToday : 0,
                native.limitMinutes
              ),
            };
            void saveTimerState(next);
            return next;
          });
          return;
        }
      }

      const persisted = await loadTimerState();
      if (mounted) setTimer(persisted);
    }

    void init();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNowMs(Date.now());
        void syncFromDevice();
      }
    });

    const notifSub =
      Platform.OS !== 'web'
        ? Notifications.addNotificationReceivedListener(() => {
            setTimer((prev) => {
              const nextNotifs = prev.notificationsToday + 1;
              const live = getLiveSeconds(prev);
              const next: TimerState = {
                ...prev,
                notificationsToday: nextNotifs,
                history: syncHistoryForDay(prev, live, nextNotifs, prev.limitMinutes),
              };
              void saveTimerState(next);
              return next;
            });
          })
        : null;

    return () => {
      mounted = false;
      sub.remove();
      notifSub?.remove();
    };
  }, [syncFromDevice]);

  useEffect(() => {
    if (!timer.inInstagram) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timer.inInstagram]);

  const liveSeconds = getLiveSeconds(timer, nowMs);
  const limitSeconds = Math.max(60, timer.limitMinutes * 60);
  const overBySeconds = Math.max(0, liveSeconds - limitSeconds);
  const overLimit = overBySeconds > 0;
  const progress = Math.min(1, liveSeconds / limitSeconds);

  useEffect(() => {
    if (!timer.inInstagram || !overLimit) return;
    const offsets = buildPhaseOffsets(swarmConfig);
    for (let i = 0; i < offsets.length; i++) {
      if (overBySeconds >= offsets[i] && !firedWebSwarmRef.current.has(i)) {
        firedWebSwarmRef.current.add(i);
        if (Platform.OS === 'web') {
          void fireSingleSwarmAlert(i, swarmConfig.messages).then(() => {
            setTimer((prev) => {
              const nextNotifs = prev.notificationsToday + 1;
              const next: TimerState = {
                ...prev,
                notificationsToday: nextNotifs,
                history: syncHistoryForDay(prev, getLiveSeconds(prev), nextNotifs, prev.limitMinutes),
              };
              void saveTimerState(next);
              return next;
            });
          });
        }
      }
    }
  }, [timer.inInstagram, overLimit, overBySeconds, swarmConfig]);

  const updateLimit = useCallback((nextMinutes: number) => {
    if (!Number.isFinite(nextMinutes)) return;
    const clamped = Math.max(1, Math.min(240, Math.round(nextMinutes)));
    if (isNativeAvailable) {
      const updated = setNativeLimitMinutes(clamped);
      if (updated) {
        setTimer((prev) => {
          const next: TimerState = {
            ...prev,
            date: updated.date,
            limitMinutes: updated.limitMinutes,
            todaySeconds: updated.todaySeconds,
            inInstagram: updated.inInstagram,
            sessionStartedAtMs: updated.sessionStartedAtMs,
            history: syncHistoryForDay(prev, updated.todaySeconds, prev.notificationsToday, updated.limitMinutes),
          };
          void saveTimerState(next);
          return next;
        });
        return;
      }
    }
    setTimer((prev) => {
      const next: TimerState = {
        ...prev,
        limitMinutes: clamped,
        history: syncHistoryForDay(prev, getLiveSeconds(prev), prev.notificationsToday, clamped),
      };
      void saveTimerState(next);
      if (next.inInstagram) {
        void armNotificationSwarm(getLiveSeconds(next), clamped, swarmConfig);
      }
      return next;
    });
  }, [swarmConfig]);

  const requestNotifications = useCallback(async () => {
    const granted = await requestNotificationAccess();
    setNotifGranted(granted);
    return granted;
  }, []);

  const openUsageAccess = useCallback(() => {
    if (!openUsageAccessSettings()) {
      void Linking.openSettings();
    }
  }, []);

  const toggleWatcher = useCallback(() => {
    if (watcherRunning) {
      stopNativeWatcher();
      setWatcherRunning(false);
    } else {
      const started = startNativeWatcher();
      setWatcherRunning(started);
    }
  }, [watcherRunning]);

  const openShortcuts = useCallback(() => {
    if (!openShortcutsApp()) {
      void Linking.openURL('shortcuts://');
    }
  }, []);

  const simulateOpenInstagram = useCallback(async () => {
    const now = Date.now();
    setNowMs(now);
    firedWebSwarmRef.current = new Set();
    let armedSeconds = 0;
    let armedLimit = 15;
    setTimer((prev) => {
      const next: TimerState = {
        ...prev,
        date: todayKey(),
        inInstagram: true,
        sessionStartedAtMs: now,
      };
      armedSeconds = next.todaySeconds;
      armedLimit = next.limitMinutes;
      void saveTimerState(next);
      return next;
    });
    await armNotificationSwarm(armedSeconds, armedLimit, swarmConfig);
  }, [swarmConfig]);

  const simulateCloseInstagram = useCallback(async () => {
    const now = Date.now();
    setNowMs(now);
    setTimer((prev) => {
      const total = getLiveSeconds(prev, now);
      const next: TimerState = {
        ...prev,
        date: todayKey(),
        todaySeconds: total,
        inInstagram: false,
        sessionStartedAtMs: 0,
        history: syncHistoryForDay(prev, total, prev.notificationsToday, prev.limitMinutes),
      };
      void saveTimerState(next);
      return next;
    });
    await stopNotificationSwarm();
  }, []);

  const addMinutes = useCallback(
    async (mins: number) => {
      if (!Number.isFinite(mins)) return;
      const now = Date.now();
      setNowMs(now);
      let shouldAlert = false;
      let alertIndex = 0;
      setTimer((prev) => {
        const nextToday = Math.max(0, prev.todaySeconds + mins * 60);
        const crossed = nextToday >= prev.limitMinutes * 60;
        const nextNotifs = crossed ? prev.notificationsToday + 1 : prev.notificationsToday;
        const next: TimerState = {
          ...prev,
          date: todayKey(),
          todaySeconds: nextToday,
          notificationsToday: nextNotifs,
          history: syncHistoryForDay(prev, nextToday, nextNotifs, prev.limitMinutes),
        };
        shouldAlert = crossed;
        alertIndex = Math.floor(nextToday / 60);
        void saveTimerState(next);
        return next;
      });
      if (shouldAlert) {
        await fireSingleSwarmAlert(alertIndex, swarmConfig.messages);
      }
    },
    [swarmConfig.messages]
  );

  const fireTestAlert = useCallback(async () => {
    await fireSingleSwarmAlert(Math.floor(Date.now() / 1000), swarmConfig.messages);
    setTimer((prev) => {
      const nextNotifs = prev.notificationsToday + 1;
      const next: TimerState = {
        ...prev,
        notificationsToday: nextNotifs,
        history: syncHistoryForDay(prev, getLiveSeconds(prev), nextNotifs, prev.limitMinutes),
      };
      void saveTimerState(next);
      return next;
    });
  }, [swarmConfig.messages]);

  const stopSwarm = useCallback(async () => {
    await stopNotificationSwarm();
  }, []);

  const resetToday = useCallback(async () => {
    setNowMs(Date.now());
    firedWebSwarmRef.current = new Set();
    if (isNativeAvailable) {
      const updated = resetNativeToday();
      if (updated) {
        setTimer((prev) => {
          const next: TimerState = {
            ...prev,
            date: updated.date,
            limitMinutes: updated.limitMinutes,
            todaySeconds: updated.todaySeconds,
            notificationsToday: 0,
            inInstagram: updated.inInstagram,
            sessionStartedAtMs: updated.sessionStartedAtMs,
            history: syncHistoryForDay(prev, 0, 0, updated.limitMinutes),
          };
          void saveTimerState(next);
          return next;
        });
      }
    } else {
      const fresh: TimerState = {
        ...defaultTimerState(),
        limitMinutes: timer.limitMinutes,
      };
      setTimer(fresh);
      void saveTimerState(fresh);
    }
    await stopNotificationSwarm();
  }, [timer.limitMinutes]);

  const updateSwarmConfig = useCallback((next: SwarmConfig) => {
    setSwarmConfig(next);
    void saveSwarmConfig(next);
    setNativeSwarmConfig(buildPhaseOffsets(next), JSON.stringify(next.messages));
    if (timer.inInstagram) {
      void armNotificationSwarm(getLiveSeconds(timer), timer.limitMinutes, next);
    }
  }, [timer]);

  const resetSwarmConfig = useCallback(() => {
    const fresh = defaultSwarmConfig();
    setSwarmConfig(fresh);
    void saveSwarmConfig(fresh);
    setNativeSwarmConfig(buildPhaseOffsets(fresh), JSON.stringify(fresh.messages));
    if (timer.inInstagram) {
      void armNotificationSwarm(getLiveSeconds(timer), timer.limitMinutes, fresh);
    }
  }, [timer]);

  const unlockDevMode = useCallback(() => {
    setDevModeUnlocked(true);
  }, []);

  const lockDevMode = useCallback(() => {
    setDevModeUnlocked(false);
  }, []);

  const value = useMemo<TimerContextValue>(
    () => ({
      timer,
      liveSeconds,
      limitSeconds,
      overBySeconds,
      overLimit,
      progress,
      notifGranted,
      usageGranted,
      watcherRunning,
      isNative: isNativeAvailable,
      notificationsToday: timer.notificationsToday,
      history: {
        ...timer.history,
        [timer.date]: {
          seconds: liveSeconds,
          notifications: timer.notificationsToday,
          limitMinutes: timer.limitMinutes,
        },
      },
      devModeUnlocked,
      swarmConfig,
      updateSwarmConfig,
      resetSwarmConfig,
      unlockDevMode,
      lockDevMode,
      updateLimit,
      requestNotifications,
      openUsageAccess,
      toggleWatcher,
      openShortcuts,
      simulateOpenInstagram,
      simulateCloseInstagram,
      addMinutes,
      fireTestAlert,
      stopSwarm,
      resetToday,
      refreshPermissions: syncFromDevice,
    }),
    [
      timer,
      liveSeconds,
      limitSeconds,
      overBySeconds,
      overLimit,
      progress,
      notifGranted,
      usageGranted,
      watcherRunning,
      devModeUnlocked,
      swarmConfig,
      updateSwarmConfig,
      resetSwarmConfig,
      unlockDevMode,
      lockDevMode,
      updateLimit,
      requestNotifications,
      openUsageAccess,
      toggleWatcher,
      openShortcuts,
      simulateOpenInstagram,
      simulateCloseInstagram,
      addMinutes,
      fireTestAlert,
      stopSwarm,
      resetToday,
      syncFromDevice,
    ]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimer must be used within TimerProvider');
  return ctx;
}
