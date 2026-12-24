import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  DEFAULT_SWARM_MESSAGES,
  SwarmConfig,
  armNotificationSwarm,
  buildPhaseOffsets,
  defaultSwarmConfig,
  fireSingleSwarmAlert,
  loadSwarmConfig,
  stopNotificationSwarm,
} from '../services/swarm';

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
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  setNotificationHandler: jest.fn(),
}));

describe('swarm.ts — Adversarial Red Team Suite', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  });

  describe('5. buildPhaseOffsets with extreme / NaN / negative / 0 parameters', () => {
    it('produces strictly increasing, unique, finite offsets capped at <= 48 across default and boundary configs', () => {
      const configs: SwarmConfig[] = [
        defaultSwarmConfig(),
        { ...defaultSwarmConfig(), phase1FollowUpSec: 120, phase2IntervalSec: 30 },
        {
          ...defaultSwarmConfig(),
          phase1FollowUpSec: 30,
          phase2IntervalSec: 180,
          phase3BurstGapSec: 20,
          phase3QuietSec: 60,
        },
      ];
      for (const cfg of configs) {
        const offsets = buildPhaseOffsets(cfg);
        expect(offsets.length).toBeGreaterThan(0);
        expect(offsets.length).toBeLessThanOrEqual(48);
        expect(new Set(offsets).size).toBe(offsets.length);
        for (let i = 0; i < offsets.length; i++) {
          expect(Number.isFinite(offsets[i])).toBe(true);
          if (i > 0) {
            expect(offsets[i]).toBeGreaterThan(offsets[i - 1]);
          }
        }
      }
    });

    it('handles NaN phase parameters without emitting NaN offsets', () => {
      const nanConfig: SwarmConfig = {
        ...defaultSwarmConfig(),
        phase1FollowUpSec: NaN,
        phase2IntervalSec: NaN,
        phase3BurstGapSec: NaN,
        phase3QuietSec: NaN,
        phase4IntervalSec: NaN,
      };
      const offsets = buildPhaseOffsets(nanConfig);
      expect(offsets.length).toBeGreaterThan(2);
      expect(offsets.length).toBeLessThanOrEqual(48);
      for (const offset of offsets) {
        expect(Number.isFinite(offset)).toBe(true);
      }
      for (let i = 1; i < offsets.length; i++) {
        expect(offsets[i]).toBeGreaterThan(offsets[i - 1]);
      }
    });

    it('handles negative and 0 phase parameters while keeping strictly sorted unique offsets <= 48', () => {
      const extremeConfig: SwarmConfig = {
        ...defaultSwarmConfig(),
        phase1FollowUpSec: -50,
        phase2IntervalSec: 0,
        phase3BurstGapSec: -10,
        phase3QuietSec: 0,
        phase4IntervalSec: -999,
      };
      const offsets = buildPhaseOffsets(extremeConfig);
      expect(offsets.length).toBeLessThanOrEqual(48);
      for (let i = 0; i < offsets.length; i++) {
        expect(Number.isFinite(offsets[i])).toBe(true);
        if (i > 0) {
          expect(offsets[i]).toBeGreaterThan(offsets[i - 1]);
        }
      }
    });
  });

  describe('6. armNotificationSwarm edge cases', () => {
    it('preLimitPercent=0 disables pre-limit warning, while 85 schedules it', async () => {
      const configOff: SwarmConfig = { ...defaultSwarmConfig(), preLimitPercent: 0 };
      const countOff = await armNotificationSwarm(0, 15, configOff);
      const callsOff = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls;
      expect(callsOff.some((c) => c[0].content.title === 'Approaching your limit')).toBe(false);

      jest.clearAllMocks();
      const configOn: SwarmConfig = { ...defaultSwarmConfig(), preLimitPercent: 85 };
      const countOn = await armNotificationSwarm(0, 15, configOn);
      const callsOn = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls;
      expect(callsOn.some((c) => c[0].content.title === 'Approaching your limit')).toBe(true);
      expect(countOn).toBe(countOff + 1);
      expect(countOn).toBeLessThanOrEqual(48);
    });

    it('already over limit mid-session only schedules future offsets (>= 2s) and skips pre-limit', async () => {
      // 15m limit = 900s; elapsed = 1000s (100s over limit)
      const scheduled = await armNotificationSwarm(1000, 15, defaultSwarmConfig());
      const calls = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls;
      expect(scheduled).toBe(calls.length);
      expect(scheduled).toBeGreaterThan(0);
      expect(scheduled).toBeLessThanOrEqual(48);
      for (const [arg] of calls) {
        expect(arg.content.title).not.toBe('Approaching your limit');
        expect(arg.trigger.seconds).toBeGreaterThanOrEqual(2);
      }
    });

    it('returns 0 and schedules nothing when notification permission is denied', async () => {
      (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
      const count = await armNotificationSwarm(0, 15, defaultSwarmConfig());
      expect(count).toBe(0);
      expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    });

    it('falls back to DEFAULT_SWARM_MESSAGES when config.messages is empty', async () => {
      const emptyMsgConfig: SwarmConfig = { ...defaultSwarmConfig(), messages: [] };
      const count = await armNotificationSwarm(0, 15, emptyMsgConfig);
      expect(count).toBeGreaterThan(0);
      const calls = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls;
      const defaultTitles = new Set(DEFAULT_SWARM_MESSAGES.map((m) => m.title));
      const postLimitCalls = calls.filter((c) => c[0].content.title !== 'Approaching your limit');
      expect(postLimitCalls.length).toBeGreaterThan(0);
      for (const [arg] of postLimitCalls) {
        expect(defaultTitles.has(arg.content.title)).toBe(true);
      }
    });

    it('does NOT schedule notifications with NaN trigger seconds when elapsedSeconds is NaN', async () => {
      const count = await armNotificationSwarm(NaN, 15, defaultSwarmConfig());
      const calls = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls;
      for (const [arg] of calls) {
        expect(Number.isFinite(arg.trigger.seconds)).toBe(true);
        expect(arg.trigger.seconds).toBeGreaterThanOrEqual(2);
      }
      expect(count).toBe(calls.length);
    });

    it('loadSwarmConfig handles corrupt JSON and stopNotificationSwarm cancels & dismisses', async () => {
      await AsyncStorage.setItem('@distraction/swarm_config_v2', 'not-valid-json');
      const cfg = await loadSwarmConfig();
      expect(cfg.preLimitPercent).toBe(85);

      await stopNotificationSwarm();
      expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
      expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
    });
  });

  describe('7. Additional audit edge cases (web platform, negative fields, fireSingleSwarmAlert)', () => {
    it('loadSwarmConfig sanitizes null (from NaN/Infinity JSON) and negative numeric fields', async () => {
      await AsyncStorage.setItem(
        '@distraction/swarm_config_v2',
        JSON.stringify({
          preLimitPercent: -25,
          phase1FollowUpSec: null, // JSON.stringify(NaN)
          phase2IntervalSec: -60,
          phase3BurstGapSec: null, // JSON.stringify(Infinity)
          phase3QuietSec: -10,
          phase4IntervalSec: -300,
          hysteresisSec: -120,
          overageDecayRatio: -1.5,
          fullResetAwayMin: -20,
          messages: [],
        })
      );

      const cfg = await loadSwarmConfig();
      expect(cfg.preLimitPercent).toBeGreaterThanOrEqual(0);
      expect(cfg.phase1FollowUpSec).toBeGreaterThan(0);
      expect(cfg.phase2IntervalSec).toBeGreaterThan(0);
      expect(cfg.phase3BurstGapSec).toBeGreaterThan(0);
      expect(cfg.phase3QuietSec).toBeGreaterThan(0);
      expect(cfg.phase4IntervalSec).toBeGreaterThan(0);
      expect(cfg.hysteresisSec).toBeGreaterThanOrEqual(0);
      expect(cfg.overageDecayRatio).toBeGreaterThan(0);
      expect(cfg.fullResetAwayMin).toBeGreaterThan(0);
      expect(cfg.messages.length).toBeGreaterThan(0);
    });

    it('armNotificationSwarm returns 0 and does not schedule on Platform.OS === "web"', async () => {
      const originalOS = Platform.OS;
      Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
      try {
        const count = await armNotificationSwarm(0, 15, defaultSwarmConfig());
        expect(count).toBe(0);
        expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      }
    });

    it('fireSingleSwarmAlert handles negative index and empty messages array safely', async () => {
      await fireSingleSwarmAlert(-3, []);
      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
      const callArg = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls[0][0];
      const expectedMsg = DEFAULT_SWARM_MESSAGES[3 % DEFAULT_SWARM_MESSAGES.length];
      expect(callArg.content.title).toBe(expectedMsg.title);
      expect(callArg.content.body).toBe(expectedMsg.body);
    });
  });
});
