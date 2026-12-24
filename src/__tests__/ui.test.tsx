import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { BrandHeader } from '../components/BrandHeader';
import StatsScreen from '../app/(tabs)/stats';
import { useTimer } from '../state/TimerContext';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
  },
}));

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
  },
}));

jest.mock('expo-haptics', () => ({
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: jest.fn(async () => undefined),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
  };
});

jest.mock('../state/TimerContext', () => ({
  useTimer: jest.fn(),
}));

const mockUseTimer = useTimer as jest.Mock;

describe('UI Adversarial Suite — BrandHeader & StatsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  describe('BrandHeader — 7-tap Dev Mode unlock', () => {
    it('does NOT unlock Dev Mode on 6 taps, and unlocks + navigates to /dev on the 7th tap', async () => {
      const unlockDevMode = jest.fn();
      mockUseTimer.mockReturnValue({
        devModeUnlocked: false,
        unlockDevMode,
      });

      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
      await render(<BrandHeader />);
      const disBtn = screen.getByText('dis');

      for (let i = 0; i < 6; i++) {
        nowSpy.mockReturnValue(1_000_000 + i * 200);
        await fireEvent.press(disBtn);
      }

      expect(unlockDevMode).not.toHaveBeenCalled();
      expect(router.push).not.toHaveBeenCalled();

      // 7th tap within 2s window
      nowSpy.mockReturnValue(1_000_000 + 6 * 200);
      await fireEvent.press(disBtn);

      expect(unlockDevMode).toHaveBeenCalledTimes(1);
      expect(router.push).toHaveBeenCalledWith('/dev');
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Success
      );

      nowSpy.mockRestore();
    });

    it('resets tap counter when gap between taps exceeds 2 seconds (>2000ms)', async () => {
      const unlockDevMode = jest.fn();
      mockUseTimer.mockReturnValue({
        devModeUnlocked: false,
        unlockDevMode,
      });

      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(2_000_000);
      await render(<BrandHeader />);
      const disBtn = screen.getByText('dis');

      // 5 rapid taps
      for (let i = 0; i < 5; i++) {
        nowSpy.mockReturnValue(2_000_000 + i * 100);
        await fireEvent.press(disBtn);
      }

      // Pause > 2000ms -> next tap resets counter to 1
      let t = 2_000_400 + 2001;
      for (let i = 0; i < 6; i++) {
        nowSpy.mockReturnValue(t + i * 100);
        await fireEvent.press(disBtn);
      }

      // Only 6 taps since reset -> must NOT unlock
      expect(unlockDevMode).not.toHaveBeenCalled();
      expect(router.push).not.toHaveBeenCalled();

      // 7th tap since reset -> unlocks
      nowSpy.mockReturnValue(t + 6 * 100);
      await fireEvent.press(disBtn);

      expect(unlockDevMode).toHaveBeenCalledTimes(1);
      expect(router.push).toHaveBeenCalledWith('/dev');

      nowSpy.mockRestore();
    });
  });

  describe('StatsScreen — Calendar 6-row grid (42 cells) & month switching', () => {
    const setupStatsContext = () => {
      mockUseTimer.mockReturnValue({
        devModeUnlocked: false,
        unlockDevMode: jest.fn(),
        history: {},
        timer: {
          date: '2026-02-15',
          limitMinutes: 15,
          todaySeconds: 0,
          notificationsToday: 0,
          inInstagram: false,
          sessionStartedAtMs: 0,
          history: {},
        },
      });
    };

    it.each([
      {
        label: 'Feb 2024 (leap year, includes Feb 29)',
        year: 2024,
        heading: 'February 2024',
        day29Count: 2,
        lastTrailingDay: '9',
        afterLastTrailingDay: '10',
      },
      {
        label: 'Feb 2026 (non-leap year, no Feb 29)',
        year: 2026,
        heading: 'February 2026',
        day29Count: 0,
        lastTrailingDay: '14',
        afterLastTrailingDay: '15',
      },
    ])(
      'renders exact 6 rows (42 day cells) for $label',
      async ({ year, heading, day29Count, lastTrailingDay, afterLastTrailingDay }) => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(year, 1, 15, 12, 0, 0));
        setupStatsContext();

        await render(<StatsScreen />);
        expect(screen.getByText(heading)).toBeTruthy();

        if (day29Count === 0) {
          expect(screen.queryByText('29')).toBeNull();
        } else {
          expect(screen.getAllByText('29').length).toBe(day29Count);
        }
        expect(screen.getAllByText(lastTrailingDay).length).toBe(2);
        expect(screen.getAllByText(afterLastTrailingDay).length).toBe(1);
      }
    );

    it('tapping a neighboring-month preview day switches the displayed month', async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(2026, 1, 15, 12, 0, 0));
      setupStatsContext();

      await render(<StatsScreen />);
      expect(screen.getByText('February 2026')).toBeTruthy();

      // In Feb 2026, the second "1" is March 1 (trailing preview day)
      const ones = screen.getAllByText('1');
      expect(ones.length).toBe(2);
      await fireEvent.press(ones[1]);

      expect(screen.getByText('March 2026')).toBeTruthy();
    });
  });
});
