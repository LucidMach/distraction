import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandHeader } from '../../components/BrandHeader';
import { formatTime } from '../../services/timer';
import { useTimer } from '../../state/TimerContext';

const LIMIT_PRESETS = [5, 15, 30, 60];
const OUTER_SIZE = 282;
const RING_SIZE = 256;
const RING_STROKE = 6;

export default function InstagramScreen() {
  const {
    timer,
    liveSeconds,
    limitSeconds,
    overBySeconds,
    overLimit,
    progress,
    updateLimit,
  } = useTimer();

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const ringColor = overLimit ? '#FF3B30' : '#FFFFFF';
  const rightDeg = -135 + Math.min(clampedProgress, 0.5) * 360;
  const leftDeg = -135 + Math.max(0, clampedProgress - 0.5) * 360;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <BrandHeader />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Circular Instagram Timer with Inner Circumference Progress Ring */}
        <View style={styles.circleWrap}>
          <View style={[styles.circleCard, overLimit && styles.circleCardDanger]}>
            {/* Inner Circumference Ring */}
            <View style={styles.ringBox} pointerEvents="none">
              <View style={styles.ringTrack} />

              {/* Right Half Arc (0% -> 50%) */}
              {clampedProgress > 0 && (
                <View style={styles.halfRightClip}>
                  <View
                    style={[
                      styles.arcCircle,
                      styles.arcRightPosition,
                      {
                        borderTopColor: ringColor,
                        borderRightColor: ringColor,
                        transform: [{ rotate: `${rightDeg}deg` }],
                      },
                    ]}
                  />
                </View>
              )}

              {/* Left Half Arc (50% -> 100%) */}
              {clampedProgress > 0.5 && (
                <View style={styles.halfLeftClip}>
                  <View
                    style={[
                      styles.arcCircle,
                      styles.arcLeftPosition,
                      {
                        borderBottomColor: ringColor,
                        borderLeftColor: ringColor,
                        transform: [{ rotate: `${leftDeg}deg` }],
                      },
                    ]}
                  />
                </View>
              )}
            </View>

            {/* Centered Time Readout */}
            <View style={styles.circleCenter}>
              <Text style={styles.eyebrow}>INSTAGRAM TODAY</Text>
              <Text style={[styles.timerText, overLimit && styles.dangerText]}>
                {formatTime(liveSeconds)}
              </Text>
              <Text style={[styles.subCaption, overLimit && styles.dangerText]}>
                {overLimit
                  ? `+${formatTime(overBySeconds)} OVER ${timer.limitMinutes}M`
                  : `${formatTime(Math.max(0, limitSeconds - liveSeconds))} LEFT`}
              </Text>
            </View>
          </View>
        </View>

        {/* Daily Limit Picker */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.limitHeading}>Daily Limit</Text>
            <View style={styles.stepper}>
              <Pressable onPress={() => updateLimit(timer.limitMinutes - 1)} style={styles.stepBtn}>
                <Ionicons name="remove" size={15} color="#D4D4D8" />
              </Pressable>
              <Text style={styles.stepVal}>{timer.limitMinutes}m</Text>
              <Pressable onPress={() => updateLimit(timer.limitMinutes + 1)} style={styles.stepBtn}>
                <Ionicons name="add" size={15} color="#D4D4D8" />
              </Pressable>
            </View>
          </View>

          <View style={styles.presetRow}>
            {LIMIT_PRESETS.map((m) => {
              const active = timer.limitMinutes === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => updateLimit(m)}
                  style={[styles.preset, active && styles.presetActive]}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {m}m
                  </Text>
                </Pressable>
              );
            })}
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
    padding: 18,
    gap: 18,
  },
  circleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  circleCard: {
    width: OUTER_SIZE,
    height: OUTER_SIZE,
    borderRadius: OUTER_SIZE / 2,
    backgroundColor: '#1A1A1C',
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCardDanger: {
    backgroundColor: '#221313',
    borderColor: 'rgba(255, 59, 48, 0.55)',
  },
  ringBox: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
  },
  ringTrack: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: '#27272A',
  },
  halfRightClip: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: 'hidden',
  },
  halfLeftClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: 'hidden',
  },
  arcCircle: {
    position: 'absolute',
    top: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: 'transparent',
  },
  arcRightPosition: {
    left: -RING_SIZE / 2,
  },
  arcLeftPosition: {
    left: 0,
  },
  circleCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 24,
  },
  eyebrow: {
    color: '#71717A',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  timerText: {
    color: '#FFFFFF',
    fontSize: 56,
    fontWeight: '700',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
  },
  dangerText: {
    color: '#FF3B30',
  },
  subCaption: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#1A1A1C',
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  limitHeading: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#141416',
    padding: 4,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderCurve: 'continuous',
    backgroundColor: '#202024',
    borderWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    borderLeftColor: 'rgba(255, 255, 255, 0.08)',
    borderRightColor: 'rgba(0, 0, 0, 0.5)',
    borderBottomColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    minWidth: 36,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  preset: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: '#141416',
    borderWidth: 1,
    borderColor: '#232326',
    alignItems: 'center',
  },
  presetActive: {
    backgroundColor: '#242428',
    borderTopColor: 'rgba(255, 255, 255, 0.45)',
    borderLeftColor: 'rgba(255, 255, 255, 0.30)',
    borderRightColor: 'rgba(0, 0, 0, 0.55)',
    borderBottomColor: 'rgba(0, 0, 0, 0.70)',
    shadowColor: '#000000',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 0.65,
    shadowRadius: 6,
    elevation: 5,
    ...(Platform.OS === 'web'
      ? {
          boxShadow:
            '-2px -2px 5px rgba(255, 255, 255, 0.22), 2px 3px 7px rgba(0, 0, 0, 0.72)',
        }
      : {}),
  },
  presetText: {
    color: '#71717A',
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
