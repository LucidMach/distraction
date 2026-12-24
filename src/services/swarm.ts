import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AndroidImportance,
  IosAuthorizationStatus,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  dismissAllNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'instagram_limit_swarm';
const CONFIG_STORAGE_KEY = '@distraction/swarm_config_v2';

let configured = false;

export interface SwarmMessage {
  title: string;
  body: string;
}

export interface SwarmConfig {
  // 4-Phase Escalation Curve
  preLimitPercent: number; // 0 = off, else 50..95
  phase1FollowUpSec: number; // +0 to +2m: immediate (0s) + follow-up
  phase2IntervalSec: number; // +2m to +6m: steady interval (>=30s)
  phase3BurstGapSec: number; // +6m to +15m: gap between 2-alert burst
  phase3QuietSec: number; // +6m to +15m: silence after each burst
  phase4IntervalSec: number; // >15m circuit breaker interval

  // Hysteresis Cooldown Mechanism
  hysteresisSec: number; // unbroken break before cooldown ticks
  overageDecayRatio: number; // seconds away per 1s overage cleared
  fullResetAwayMin: number; // unbroken minutes away for full reset

  // Rotating anti-habituation copy
  messages: SwarmMessage[];
}

export const DEFAULT_SWARM_MESSAGES: SwarmMessage[] = [
  { title: 'GET OFF INSTAGRAM', body: 'You passed your daily limit. Close the app now.' },
  { title: 'STILL ON INSTAGRAM?', body: 'Time is up. Lock your screen and walk away.' },
  { title: 'CLOSE INSTAGRAM NOW', body: 'You exceeded your limit. Stop scrolling.' },
  { title: 'STOP SCROLLING', body: 'Every extra minute past your limit is stolen focus.' },
  { title: 'LIMIT EXCEEDED', body: 'Get off Instagram to stop these notifications.' },
  { title: 'PUT THE PHONE DOWN', body: 'You set this limit for a reason. Close Instagram.' },
  { title: 'BREAK THE TRANCE', body: 'Step away for 2 minutes to start cooling down.' },
  { title: 'RECLAIM YOUR FOCUS', body: 'Close Instagram — future-you wants this time back.' },
];

export function defaultSwarmConfig(): SwarmConfig {
  return {
    preLimitPercent: 85,
    phase1FollowUpSec: 90,
    phase2IntervalSec: 60,
    phase3BurstGapSec: 40,
    phase3QuietSec: 120,
    phase4IntervalSec: 300,
    hysteresisSec: 120,
    overageDecayRatio: 1.5,
    fullResetAwayMin: 20,
    messages: DEFAULT_SWARM_MESSAGES.map((m) => ({ ...m })),
  };
}

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, safe));
}

/**
 * Compiles the 4-phase escalation parameters into sorted post-limit offsets (seconds).
 */
export function buildPhaseOffsets(config: SwarmConfig): number[] {
  const def = defaultSwarmConfig();
  const offsets: number[] = [];

  // Phase 1 (+0 to +2m): immediate hit + follow-up
  offsets.push(0);
  const p1 = Math.round(clampFinite(config.phase1FollowUpSec, def.phase1FollowUpSec, 30, 120));
  offsets.push(p1);

  // Phase 2 (+2m to +6m = 120s..360s)
  const p2Step = Math.round(clampFinite(config.phase2IntervalSec, def.phase2IntervalSec, 30, 180));
  let t = Math.max(120, p1 + p2Step);
  while (t <= 360) {
    offsets.push(t);
    t += p2Step;
  }

  // Phase 3 (+6m to +15m = 360s..900s): 2-alert burst then quiet gap
  const burstGap = Math.round(
    clampFinite(config.phase3BurstGapSec, def.phase3BurstGapSec, 20, 90)
  );
  const quietGap = Math.round(clampFinite(config.phase3QuietSec, def.phase3QuietSec, 60, 300));
  t = Math.max(360 + Math.round(quietGap / 2), (offsets[offsets.length - 1] ?? 360) + quietGap);
  while (t <= 900) {
    offsets.push(t);
    if (t + burstGap <= 900) {
      offsets.push(t + burstGap);
    }
    t += burstGap + quietGap;
  }

  // Phase 4 (>15m circuit breaker): 3 spaced alerts
  const p4Step = Math.round(
    clampFinite(config.phase4IntervalSec, def.phase4IntervalSec, 180, 900)
  );
  let p4t = Math.max(900 + p4Step, (offsets[offsets.length - 1] ?? 900) + p4Step);
  for (let i = 0; i < 3; i++) {
    offsets.push(p4t);
    p4t += p4Step;
  }

  return offsets;
}

export async function loadSwarmConfig(): Promise<SwarmConfig> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return defaultSwarmConfig();
    const parsed = JSON.parse(raw) as Partial<SwarmConfig>;
    const def = defaultSwarmConfig();
    const messages =
      Array.isArray(parsed.messages) && parsed.messages.length > 0
        ? parsed.messages
            .filter((m) => m && typeof m.title === 'string' && typeof m.body === 'string')
            .map((m) => ({ title: m.title, body: m.body }))
        : def.messages;

    const preLimitPercent =
      typeof parsed.preLimitPercent === 'number' &&
      Number.isFinite(parsed.preLimitPercent) &&
      parsed.preLimitPercent >= 0
        ? Math.min(95, parsed.preLimitPercent)
        : def.preLimitPercent;

    return {
      preLimitPercent,
      phase1FollowUpSec: clampFinite(parsed.phase1FollowUpSec, def.phase1FollowUpSec, 30, 120),
      phase2IntervalSec: clampFinite(parsed.phase2IntervalSec, def.phase2IntervalSec, 30, 180),
      phase3BurstGapSec: clampFinite(parsed.phase3BurstGapSec, def.phase3BurstGapSec, 20, 90),
      phase3QuietSec: clampFinite(parsed.phase3QuietSec, def.phase3QuietSec, 60, 300),
      phase4IntervalSec: clampFinite(parsed.phase4IntervalSec, def.phase4IntervalSec, 180, 900),
      hysteresisSec: clampFinite(parsed.hysteresisSec, def.hysteresisSec, 1, 3600),
      overageDecayRatio: clampFinite(parsed.overageDecayRatio, def.overageDecayRatio, 0.1, 10),
      fullResetAwayMin: clampFinite(parsed.fullResetAwayMin, def.fullResetAwayMin, 1, 1440),
      messages: messages.length > 0 ? messages : def.messages,
    };
  } catch {
    return defaultSwarmConfig();
  }
}

export async function saveSwarmConfig(config: SwarmConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function configureSwarmNotifications(): void {
  if (configured) return;
  configured = true;
  if (Platform.OS === 'web') return;

  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Instagram Limit Swarm',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 200, 100, 250],
    lightColor: '#FF3B30',
    sound: 'default',
  });
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  }
  const settings = await getPermissionsAsync();
  return settings.granted || settings.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

export async function requestNotificationAccess(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    return (await Notification.requestPermission()) === 'granted';
  }
  await ensureAndroidChannel();
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  return (await requestPermissionsAsync()).granted;
}

export async function fireSingleSwarmAlert(
  index = 0,
  messages: SwarmMessage[] = DEFAULT_SWARM_MESSAGES
): Promise<void> {
  const pool = messages.length > 0 ? messages : DEFAULT_SWARM_MESSAGES;
  const msg = pool[Math.abs(index) % pool.length];
  if (Platform.OS === 'web') {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(msg.title, { body: msg.body });
    }
    return;
  }
  try {
    if (!(await hasNotificationPermission())) return;
    await ensureAndroidChannel();
    await scheduleNotificationAsync({
      content: { title: msg.title, body: msg.body, sound: 'default' },
      trigger: null,
    });
  } catch {
    // Ignore in unsupported environments
  }
}

export async function armNotificationSwarm(
  elapsedSeconds: number,
  limitMinutes: number,
  config: SwarmConfig = defaultSwarmConfig()
): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    if (!(await hasNotificationPermission())) return 0;
    await cancelAllScheduledNotificationsAsync();
    await ensureAndroidChannel();

    const safeElapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
    const safeLimitMin = Number.isFinite(limitMinutes) ? Math.max(1, limitMinutes) : 15;
    const limitSec = Math.max(60, safeLimitMin * 60);
    const remainingToLimit = limitSec - safeElapsed;
    const alreadyOver = Math.max(0, safeElapsed - limitSec);
    const offsets = buildPhaseOffsets(config);
    const pool = config.messages.length > 0 ? config.messages : DEFAULT_SWARM_MESSAGES;
    let scheduled = 0;

    // Optional pre-limit soft warning
    const preLimitPercent = Number.isFinite(config.preLimitPercent) ? config.preLimitPercent : 0;
    if (preLimitPercent >= 50 && preLimitPercent <= 95 && remainingToLimit > 30) {
      const warnAt = Math.floor((limitSec * preLimitPercent) / 100) - safeElapsed;
      if (warnAt >= 5) {
        await scheduleNotificationAsync({
          content: {
            title: 'Approaching your limit',
            body: `You hit ${preLimitPercent}% of your ${safeLimitMin}m Instagram limit.`,
            sound: 'default',
          },
          trigger: {
            type: SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: warnAt,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
        scheduled++;
      }
    }

    for (let i = 0; i < offsets.length && scheduled < 48; i++) {
      const offset = offsets[i];
      const fireIn = remainingToLimit > 0 ? remainingToLimit + offset : offset - alreadyOver;
      if (fireIn < 2) continue;

      const msg = pool[i % pool.length];
      await scheduleNotificationAsync({
        content: { title: msg.title, body: msg.body, sound: 'default' },
        trigger: {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: Math.max(2, Math.round(fireIn)),
          channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
        },
      });
      scheduled++;
    }
    return scheduled;
  } catch {
    return 0;
  }
}

export async function stopNotificationSwarm(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await cancelAllScheduledNotificationsAsync();
    await dismissAllNotificationsAsync();
  } catch {
    // Ignore
  }
}
