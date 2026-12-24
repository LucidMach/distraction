import { NativeModule, requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface NativeInstagramState {
  date: string;
  limitMinutes: number;
  todaySeconds: number;
  inInstagram: boolean;
  sessionStartedAtMs: number;
  usageAccessGranted: boolean;
  watcherRunning: boolean;
}

declare class InstagramTimerNativeModule extends NativeModule {
  getState(): NativeInstagramState;
  setLimitMinutes(minutes: number): NativeInstagramState;
  setSwarmConfig(offsetsSec: number[], messagesJson: string): void;
  resetToday(): NativeInstagramState;
  startWatcher(): boolean;
  stopWatcher(): boolean;
  openUsageAccessSettings(): boolean;
  openShortcutsApp(): boolean;
}

const native =
  Platform.OS === 'ios' || Platform.OS === 'android'
    ? requireOptionalNativeModule<InstagramTimerNativeModule>('InstagramTimer')
    : null;

export const isNativeAvailable = native !== null;

export function getNativeState(): NativeInstagramState | null {
  try {
    return native ? native.getState() : null;
  } catch {
    return null;
  }
}

export function setNativeLimitMinutes(minutes: number): NativeInstagramState | null {
  try {
    return native ? native.setLimitMinutes(minutes) : null;
  } catch {
    return null;
  }
}

export function setNativeSwarmConfig(offsetsSec: number[], messagesJson: string): void {
  try {
    native?.setSwarmConfig(offsetsSec, messagesJson);
  } catch {
    // Ignore if unavailable
  }
}

export function resetNativeToday(): NativeInstagramState | null {
  try {
    return native ? native.resetToday() : null;
  } catch {
    return null;
  }
}

export function startNativeWatcher(): boolean {
  try {
    return native && Platform.OS === 'android' ? native.startWatcher() : false;
  } catch {
    return false;
  }
}

export function stopNativeWatcher(): boolean {
  try {
    return native && Platform.OS === 'android' ? native.stopWatcher() : false;
  } catch {
    return false;
  }
}

export function openUsageAccessSettings(): boolean {
  try {
    return native && Platform.OS === 'android' ? native.openUsageAccessSettings() : false;
  } catch {
    return false;
  }
}

export function openShortcutsApp(): boolean {
  try {
    return native && Platform.OS === 'ios' ? native.openShortcutsApp() : false;
  } catch {
    return false;
  }
}
