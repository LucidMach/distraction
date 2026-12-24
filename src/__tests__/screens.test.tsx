import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import DevModeScreen from '../app/(tabs)/dev';
import InstagramScreen from '../app/(tabs)/index';
import { defaultSwarmConfig } from '../services/swarm';
import { defaultTimerState } from '../services/timer';
import { useTimer, type TimerContextValue } from '../state/TimerContext';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
  },
}));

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

jest.mock('@expo/vector-icons', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name }: { name: string }) => <Text>{name}</Text>,
  };
});

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
  },
}));

jest.mock('react-native-safe-area-context', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: ({ children, ...props }: any) => <View {...props}>{children}</View>,
  };
});

jest.mock('../components/BrandHeader', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    BrandHeader: () => <Text>BrandHeader</Text>,
  };
});

jest.mock('../state/TimerContext', () => ({
  useTimer: jest.fn(),
}));

function makeMockCtx(overrides: Partial<TimerContextValue> = {}): TimerContextValue {
  const timer = defaultTimerState();
  return {
    timer,
    liveSeconds: 0,
    limitSeconds: 900,
    overBySeconds: 0,
    overLimit: false,
    progress: 0,
    notificationsToday: 0,
    history: timer.history,
    notifGranted: false,
    usageGranted: false,
    watcherRunning: false,
    isNative: false,
    devModeUnlocked: true,
    swarmConfig: defaultSwarmConfig(),
    updateSwarmConfig: jest.fn(),
    resetSwarmConfig: jest.fn(),
    unlockDevMode: jest.fn(),
    lockDevMode: jest.fn(),
    updateLimit: jest.fn(),
    requestNotifications: jest.fn(async () => true),
    openUsageAccess: jest.fn(),
    toggleWatcher: jest.fn(),
    openShortcuts: jest.fn(),
    simulateOpenInstagram: jest.fn(async () => undefined),
    simulateCloseInstagram: jest.fn(async () => undefined),
    addMinutes: jest.fn(async () => undefined),
    fireTestAlert: jest.fn(async () => undefined),
    stopSwarm: jest.fn(async () => undefined),
    resetToday: jest.fn(async () => undefined),
    refreshPermissions: jest.fn(async () => undefined),
    ...overrides,
  };
}

describe('Screens — Adversarial Red Team Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('InstagramScreen (index.tsx)', () => {
    it('overLimit state displays "+MM:SS OVER" instead of "LEFT"', async () => {
      (useTimer as jest.Mock).mockReturnValue(
        makeMockCtx({
          timer: { ...defaultTimerState(), limitMinutes: 15 },
          liveSeconds: 975,
          limitSeconds: 900,
          overBySeconds: 75,
          overLimit: true,
          progress: 1,
        })
      );

      const { getByText, queryByText } = await render(<InstagramScreen />);
      expect(getByText('+01:15 OVER 15M')).toBeTruthy();
      expect(queryByText(/LEFT/)).toBeNull();
    });
  });

  describe('DevModeScreen (dev.tsx)', () => {
    it('adds, edits, and deletes messages until 1 message remains (cannot delete last)', async () => {
      const updateSwarmConfig = jest.fn();
      const twoMsgs = [
        { title: 'FIRST', body: 'Body 1' },
        { title: 'SECOND', body: 'Body 2' },
      ];
      (useTimer as jest.Mock).mockReturnValue(
        makeMockCtx({
          swarmConfig: { ...defaultSwarmConfig(), messages: twoMsgs },
          updateSwarmConfig,
        })
      );

      const { getByText, getAllByText, getByDisplayValue, rerender, queryAllByText } = await render(
        <DevModeScreen />
      );

      // Add message -> 3 messages
      await fireEvent.press(getByText('Add'));
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            twoMsgs[0],
            twoMsgs[1],
            expect.objectContaining({ title: 'GET OFF INSTAGRAM' }),
          ]),
        })
      );

      // Edit title & body
      await fireEvent.changeText(getByDisplayValue('FIRST'), 'EDITED TITLE');
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({
          messages: [
            { title: 'EDITED TITLE', body: 'Body 1' },
            { title: 'SECOND', body: 'Body 2' },
          ],
        })
      );

      // Delete one message when 2 exist
      const trashIcons = getAllByText('trash-outline');
      await fireEvent.press(trashIcons[0]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({
          messages: [{ title: 'SECOND', body: 'Body 2' }],
        })
      );

      // When only 1 message remains, trash icon is hidden (cannot delete last message)
      (useTimer as jest.Mock).mockReturnValue(
        makeMockCtx({
          swarmConfig: { ...defaultSwarmConfig(), messages: [{ title: 'ONLY', body: 'One' }] },
          updateSwarmConfig,
        })
      );
      await rerender(<DevModeScreen />);
      expect(queryAllByText('trash-outline')).toHaveLength(0);
    });

    it('Escalation Curve & Cooldown steppers respect min/max clamps and Reset calls resetSwarmConfig', async () => {
      const updateSwarmConfig = jest.fn();
      const resetSwarmConfig = jest.fn();

      // Stepper order in DevModeScreen:
      // 0: Pre-limit [Nudge]
      // 1: Phase 1 [Follow-up]
      // 2: Phase 2 [Steady]
      // 3: Phase 3 [Burst]
      // 4: Phase 3 [Quiet Gap]
      // 5: Phase 4 [Breaker]
      // 6: Break threshold (hysteresisSec)
      // 7: Overage decay
      // 8: Full reset
      // (Note: "add" icon also appears on the Messages "+ Add" button at index 9)
      const baseCfg = {
        ...defaultSwarmConfig(),
        preLimitPercent: 0,
        phase1FollowUpSec: 30,
        hysteresisSec: 30,
      };
      (useTimer as jest.Mock).mockReturnValue(
        makeMockCtx({ swarmConfig: baseCfg, updateSwarmConfig, resetSwarmConfig })
      );

      const { getAllByText, rerender } = await render(<DevModeScreen />);

      // preLimitPercent: Off (0) -> + -> 75%
      await fireEvent.press(getAllByText('add')[0]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ preLimitPercent: 75 })
      );

      // phase1FollowUpSec: at floor 30 -> - stays 30
      await fireEvent.press(getAllByText('remove')[1]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ phase1FollowUpSec: 30 })
      );

      // hysteresisSec: at floor 30 -> - stays 30
      await fireEvent.press(getAllByText('remove')[6]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ hysteresisSec: 30 })
      );

      // Now test upper ceilings & 50% -> Off toggle
      const maxCfg = {
        ...defaultSwarmConfig(),
        preLimitPercent: 95,
        phase1FollowUpSec: 120,
        hysteresisSec: 300,
      };
      (useTimer as jest.Mock).mockReturnValue(
        makeMockCtx({ swarmConfig: maxCfg, updateSwarmConfig, resetSwarmConfig })
      );
      await rerender(<DevModeScreen />);

      // preLimitPercent: at ceiling 95 -> + stays 95
      await fireEvent.press(getAllByText('add')[0]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ preLimitPercent: 95 })
      );

      // phase1FollowUpSec: at ceiling 120 -> + stays 120
      await fireEvent.press(getAllByText('add')[1]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ phase1FollowUpSec: 120 })
      );

      // hysteresisSec: at ceiling 300 -> + stays 300
      await fireEvent.press(getAllByText('add')[6]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ hysteresisSec: 300 })
      );

      // preLimitPercent: at 50 -> - toggles to 0 (Off)
      (useTimer as jest.Mock).mockReturnValue(
        makeMockCtx({
          swarmConfig: { ...defaultSwarmConfig(), preLimitPercent: 50 },
          updateSwarmConfig,
          resetSwarmConfig,
        })
      );
      await rerender(<DevModeScreen />);
      await fireEvent.press(getAllByText('remove')[0]);
      expect(updateSwarmConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ preLimitPercent: 0 })
      );

      // Escalation Curve Reset button (2nd "Reset" on screen; 1st is Simulator TIME Reset)
      const resetButtons = getAllByText('Reset');
      await fireEvent.press(resetButtons[1]);
      expect(resetSwarmConfig).toHaveBeenCalledTimes(1);
    });
  });
});
