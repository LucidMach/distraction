import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandHeader } from '../../components/BrandHeader';
import { formatTime, todayKey } from '../../services/timer';
import { useTimer } from '../../state/TimerContext';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatSelectedDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatMonthTitle(year: number, monthIndex: number): string {
  const date = new Date(year, monthIndex, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function StatsScreen() {
  const { history, timer } = useTimer();
  const today = todayKey();

  const [selectedDate, setSelectedDate] = useState(today);
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());

  const dayStat = history[selectedDate];
  const daySeconds = dayStat?.seconds ?? 0;
  const dayNotifs = dayStat?.notifications ?? 0;
  const dayLimitMin = dayStat?.limitMinutes ?? timer.limitMinutes;
  const dayOverLimit = daySeconds > dayLimitMin * 60;

  const calendarWeeks = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDate = new Date(viewYear, viewMonth - 1, 1);
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
    const nextMonthDate = new Date(viewYear, viewMonth + 1, 1);

    type CalendarCell = {
      day: number;
      year: number;
      month: number;
      key: string;
      inCurrentMonth: boolean;
    };

    const cells: CalendarCell[] = [];

    // Leading preview days from previous month
    for (let i = firstWeekday - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const y = prevMonthDate.getFullYear();
      const m = prevMonthDate.getMonth();
      cells.push({ day, year: y, month: m, key: toDateKey(y, m, day), inCurrentMonth: false });
    }

    // Days in current month
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        day,
        year: viewYear,
        month: viewMonth,
        key: toDateKey(viewYear, viewMonth, day),
        inCurrentMonth: true,
      });
    }

    // Trailing preview days from next month to always fill 6 rows (42 cells)
    let nextDay = 1;
    while (cells.length < 42) {
      const y = nextMonthDate.getFullYear();
      const m = nextMonthDate.getMonth();
      cells.push({ day: nextDay, year: y, month: m, key: toDateKey(y, m, nextDay), inCurrentMonth: false });
      nextDay++;
    }

    const weeks: CalendarCell[][] = [];
    for (let i = 0; i < 42; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <BrandHeader />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Selected Day Stats */}
        <View style={styles.daySection}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Stats</Text>
              <Text style={styles.subtitle}>
                {selectedDate === today
                  ? `Today · ${formatSelectedDate(selectedDate)}`
                  : formatSelectedDate(selectedDate)}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                dayOverLimit ? styles.badgeDanger : styles.badgeOk,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  dayOverLimit ? styles.badgeTextDanger : styles.badgeTextOk,
                ]}
              >
                {dayOverLimit ? 'Over limit' : daySeconds > 0 ? 'On track' : 'No activity'}
              </Text>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={[styles.metricCard, dayOverLimit && styles.metricCardDanger]}>
              <Text style={styles.metricLabel}>TIME ON INSTAGRAM</Text>
              <Text style={[styles.metricValue, dayOverLimit && styles.dangerText]}>
                {formatTime(daySeconds)}
              </Text>
              <Text style={styles.metricSub}>Limit {dayLimitMin}m</Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>ALERTS AFTER LIMIT</Text>
              <Text style={[styles.metricValue, dayNotifs > 0 && styles.dangerText]}>
                {dayNotifs}
              </Text>
              <Text style={styles.metricSub}>
                {dayNotifs === 1 ? 'notification' : 'notifications'}
              </Text>
            </View>
          </View>
        </View>

        {/* Bottom Half: Monthly Calendar View */}
        <View style={styles.calendarCard}>
          <View style={styles.calHeader}>
            <Pressable onPress={() => shiftMonth(-1)} style={styles.monthBtn}>
              <Ionicons name="chevron-back" size={18} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.monthTitle}>{formatMonthTitle(viewYear, viewMonth)}</Text>
            <Pressable onPress={() => shiftMonth(1)} style={styles.monthBtn}>
              <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((day, idx) => (
              <View key={`${day}-${idx}`} style={styles.weekdaySlot}>
                <Text style={styles.weekdayText}>{day}</Text>
              </View>
            ))}
          </View>

          <View style={styles.weeksContainer}>
            {calendarWeeks.map((week, wIdx) => (
              <View key={`week-${wIdx}`} style={styles.weekRow}>
                {week.map((cell) => {
                  const entry = history[cell.key];
                  const isSelected = cell.key === selectedDate;
                  const isToday = cell.key === today;
                  const hasUsage = Boolean(entry && entry.seconds > 0);
                  const exceeded = Boolean(entry && entry.seconds > entry.limitMinutes * 60);

                  return (
                    <View key={cell.key} style={styles.daySlot}>
                      <Pressable
                        onPress={() => {
                          setSelectedDate(cell.key);
                          if (!cell.inCurrentMonth) {
                            setViewYear(cell.year);
                            setViewMonth(cell.month);
                          }
                        }}
                        style={[
                          styles.daySquircle,
                          isToday && styles.daySquircleToday,
                          isSelected && styles.daySquircleSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            !cell.inCurrentMonth && styles.dayTextOutside,
                            isToday && styles.dayTextToday,
                            isSelected && styles.dayTextSelected,
                          ]}
                        >
                          {cell.day}
                        </Text>
                        <View
                          style={[
                            styles.dayDot,
                            !cell.inCurrentMonth && styles.dotOutside,
                            exceeded
                              ? styles.dotDanger
                              : hasUsage
                                ? styles.dotOk
                                : styles.dotHidden,
                          ]}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#111111',
  },
  scroll: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    padding: 18,
    gap: 16,
  },
  daySection: {
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    color: '#A1A1AA',
    fontSize: 13,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeOk: {
    backgroundColor: 'rgba(48, 209, 88, 0.14)',
  },
  badgeDanger: {
    backgroundColor: 'rgba(255, 59, 48, 0.16)',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeTextOk: {
    color: '#30D158',
  },
  badgeTextDanger: {
    color: '#FF3B30',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#1A1A1C',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 6,
  },
  metricCardDanger: {
    backgroundColor: '#221313',
    borderColor: 'rgba(255, 59, 48, 0.5)',
  },
  metricLabel: {
    color: '#71717A',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  metricValue: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  dangerText: {
    color: '#FF3B30',
  },
  metricSub: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  calendarCard: {
    backgroundColor: '#1A1A1C',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 12,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  monthBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingBottom: 2,
  },
  weekdaySlot: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayText: {
    color: '#71717A',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  weeksContainer: {
    gap: 4,
  },
  weekRow: {
    flexDirection: 'row',
    height: 42,
    alignItems: 'center',
  },
  daySlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySquircle: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  daySquircleToday: {
    backgroundColor: '#222226',
  },
  daySquircleSelected: {
    backgroundColor: '#202024',
    borderTopColor: 'rgba(255, 255, 255, 0.15)',
    borderLeftColor: 'rgba(255, 255, 255, 0.10)',
    borderRightColor: 'rgba(0, 0, 0, 0.55)',
    borderBottomColor: 'rgba(0, 0, 0, 0.68)',
    shadowColor: '#000000',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 0.65,
    shadowRadius: 6,
    elevation: 6,
    ...(Platform.OS === 'web'
      ? {
          boxShadow:
            '-2px -2px 5px rgba(255, 255, 255, 0.06), 3px 4px 8px rgba(0, 0, 0, 0.7)',
        }
      : {}),
  },
  dayText: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    lineHeight: 16,
  },
  dayTextOutside: {
    color: '#3F3F46',
  },
  dayTextToday: {
    color: '#FFFFFF',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  dayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  dotOutside: {
    opacity: 0.4,
  },
  dotOk: {
    backgroundColor: '#30D158',
  },
  dotDanger: {
    backgroundColor: '#FF3B30',
  },
  dotHidden: {
    backgroundColor: 'transparent',
  },
});
