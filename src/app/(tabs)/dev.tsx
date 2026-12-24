import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandHeader } from '../../components/BrandHeader';
import { buildPhaseOffsets } from '../../services/swarm';
import { formatTime } from '../../services/timer';
import { useTimer } from '../../state/TimerContext';

function StepperRow({
  label,
  sub,
  valueLabel,
  variant = 'dark',
  isFirst = false,
  onDec,
  onInc,
}: {
  label: string;
  sub?: string;
  valueLabel: string;
  variant?: 'dark' | 'light';
  isFirst?: boolean;
  onDec: () => void;
  onInc: () => void;
}) {
  const isLight = variant === 'light';
  const iconColor = isLight ? '#111111' : '#FFFFFF';

  return (
    <View style={[styles.stepperRow, !isFirst && styles.stepperRowBorder]}>
      <View style={styles.stepperCopy}>
        <Text style={styles.stepperLabel} numberOfLines={1}>{label}</Text>
        {sub ? <Text style={styles.stepperSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <View style={[styles.stepper, isLight && styles.stepperLight]}>
        <Pressable onPress={onDec} style={[styles.stepBtn, isLight && styles.stepBtnLight]}>
          <Ionicons name="remove" size={15} color={iconColor} />
        </Pressable>
        <Text style={[styles.stepVal, isLight && styles.stepValLight]}>{valueLabel}</Text>
        <Pressable onPress={onInc} style={[styles.stepBtn, isLight && styles.stepBtnLight]}>
          <Ionicons name="add" size={15} color={iconColor} />
        </Pressable>
      </View>
    </View>
  );
}

export default function DevModeScreen() {
  const {
    timer,
    liveSeconds,
    overBySeconds,
    overLimit,
    swarmConfig,
    updateSwarmConfig,
    resetSwarmConfig,
    simulateOpenInstagram,
    simulateCloseInstagram,
    addMinutes,
    fireTestAlert,
    stopSwarm,
    resetToday,
    lockDevMode,
  } = useTimer();

  const phaseOffsets = buildPhaseOffsets(swarmConfig);
  const maxOffset = Math.max(960, phaseOffsets[phaseOffsets.length - 1] ?? 960);

  const patch = (partial: Partial<typeof swarmConfig>) => {
    updateSwarmConfig({ ...swarmConfig, ...partial });
  };

  const updateMessage = (index: number, field: 'title' | 'body', value: string) => {
    const nextMessages = swarmConfig.messages.map((m, i) =>
      i === index ? { ...m, [field]: value } : m
    );
    patch({ messages: nextMessages });
  };

  const addMessage = () => {
    patch({
      messages: [
        ...swarmConfig.messages,
        { title: 'GET OFF INSTAGRAM', body: 'Close Instagram and reclaim your focus.' },
      ],
    });
  };

  const removeMessage = (index: number) => {
    if (swarmConfig.messages.length <= 1) return;
    patch({ messages: swarmConfig.messages.filter((_, i) => i !== index) });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <BrandHeader />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Dev Mode</Text>
            <Text style={styles.subtitle}>Simulator &amp; alert tuning</Text>
          </View>
          <Pressable
            onPress={() => {
              lockDevMode();
              router.replace('/');
            }}
            style={styles.hideBtn}
          >
            <Text style={styles.hideBtnText}>Hide</Text>
          </Pressable>
        </View>

        {/* Live Simulator Card */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.liveRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: overLimit
                      ? '#FF3B30'
                      : timer.inInstagram
                        ? '#30D158'
                        : '#52525B',
                  },
                ]}
              />
              <Text style={styles.sectionTitle}>
                {timer.inInstagram ? 'Instagram Active' : 'Simulator'}
              </Text>
            </View>
            <Text style={[styles.liveTimer, overLimit && styles.dangerText]}>
              {formatTime(liveSeconds)} / {timer.limitMinutes}m
              {overLimit ? ` (+${formatTime(overBySeconds)})` : ''}
            </Text>
          </View>

          <Pressable
            onPress={() =>
              void (timer.inInstagram ? simulateCloseInstagram() : simulateOpenInstagram())
            }
            style={[styles.primaryAction, timer.inInstagram && styles.primaryActionStop]}
          >
            <Ionicons
              name={timer.inInstagram ? 'stop-circle-outline' : 'play-circle-outline'}
              size={18}
              color={timer.inInstagram ? '#FFFFFF' : '#111111'}
            />
            <Text
              style={[
                styles.primaryActionText,
                timer.inInstagram && styles.primaryActionTextStop,
              ]}
            >
              {timer.inInstagram ? 'Stop IG Session' : 'Start IG Session'}
            </Text>
          </Pressable>

          <View style={styles.subGroup}>
            <Text style={styles.groupLabel}>TIME</Text>
            <View style={styles.btnRow}>
              <Pressable onPress={() => void addMinutes(1)} style={styles.chipBtn}>
                <Text style={styles.chipText}>+1m</Text>
              </Pressable>
              <Pressable onPress={() => void addMinutes(5)} style={styles.chipBtn}>
                <Text style={styles.chipText}>+5m</Text>
              </Pressable>
              <Pressable onPress={() => void addMinutes(15)} style={styles.chipBtn}>
                <Text style={styles.chipText}>+15m</Text>
              </Pressable>
              <Pressable onPress={() => void resetToday()} style={[styles.chipBtn, styles.chipDanger]}>
                <Text style={[styles.chipText, styles.dangerText]}>Reset</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.subGroup}>
            <Text style={styles.groupLabel}>ALERTS</Text>
            <View style={styles.btnRow}>
              <Pressable onPress={() => void fireTestAlert()} style={styles.chipBtn}>
                <Text style={styles.chipText}>Test Alert</Text>
              </Pressable>
              <Pressable onPress={() => void stopSwarm()} style={styles.chipBtn}>
                <Text style={styles.chipText}>Clear</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Escalation Curve */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Escalation Curve</Text>
            <Pressable onPress={resetSwarmConfig} style={styles.resetBtn}>
              <Text style={styles.resetLink}>Reset</Text>
            </Pressable>
          </View>

          {/* Stepped Phase Timeline + Notification Lines */}
          <View style={styles.vizBox}>
            <View style={styles.vizHeaderRow}>
              <Text style={styles.vizEyebrow}>SCHEDULE</Text>
              <View style={styles.vizLegend}>
                <View style={styles.legendTick} />
                <Text style={styles.vizLegendText}>Notification</Text>
              </View>
            </View>

            <View style={styles.curveCanvas}>
              {/* Phase 1 Plateau (0 -> 2m) */}
              <View
                style={[
                  styles.plateauArea,
                  {
                    left: '0%',
                    width: `${(120 / maxOffset) * 100}%`,
                    height: 36,
                    backgroundColor: 'rgba(255, 159, 10, 0.10)',
                    borderTopColor: 'rgba(255, 159, 10, 0.55)',
                  },
                ]}
              />
              {/* Phase 2 Plateau (2m -> 6m) */}
              <View
                style={[
                  styles.plateauArea,
                  {
                    left: `${(120 / maxOffset) * 100}%`,
                    width: `${(240 / maxOffset) * 100}%`,
                    height: 60,
                    backgroundColor: 'rgba(255, 255, 255, 0.07)',
                    borderTopColor: 'rgba(255, 255, 255, 0.45)',
                    borderLeftWidth: 1,
                    borderLeftColor: 'rgba(255, 255, 255, 0.25)',
                  },
                ]}
              />
              {/* Phase 3 Plateau (6m -> 15m) */}
              <View
                style={[
                  styles.plateauArea,
                  {
                    left: `${(360 / maxOffset) * 100}%`,
                    width: `${(540 / maxOffset) * 100}%`,
                    height: 92,
                    backgroundColor: 'rgba(255, 59, 48, 0.16)',
                    borderTopColor: 'rgba(255, 59, 48, 0.75)',
                    borderLeftWidth: 1,
                    borderLeftColor: 'rgba(255, 59, 48, 0.45)',
                    borderRightWidth: 1,
                    borderRightColor: 'rgba(255, 59, 48, 0.35)',
                  },
                ]}
              />
              {/* Phase 4 Plateau (15m+) */}
              <View
                style={[
                  styles.plateauArea,
                  {
                    left: `${(900 / maxOffset) * 100}%`,
                    width: `${(Math.max(60, maxOffset - 900) / maxOffset) * 100}%`,
                    height: 28,
                    backgroundColor: 'rgba(113, 113, 122, 0.10)',
                    borderTopColor: 'rgba(113, 113, 122, 0.50)',
                  },
                ]}
              />

              {/* Notification Tick Lines */}
              {phaseOffsets.map((sec, idx) => {
                const leftPct = Math.min(99, Math.max(1, (sec / maxOffset) * 100));
                const isP1 = sec <= 120;
                const isP2 = sec > 120 && sec <= 360;
                const isP3 = sec > 360 && sec <= 900;
                const tickHeight = isP3 ? 92 : isP2 ? 60 : isP1 ? 36 : 28;
                const color = isP3
                  ? '#FF3B30'
                  : isP1
                    ? '#FF9F0A'
                    : isP2
                      ? '#FFFFFF'
                      : '#71717A';

                return (
                  <View
                    key={`notif-${idx}-${sec}`}
                    style={[
                      styles.notifLine,
                      {
                        left: `${leftPct}%`,
                        height: tickHeight,
                        backgroundColor: color,
                      },
                    ]}
                  />
                );
              })}

              <View style={styles.pulseBaseline} />
            </View>

            {/* Time Axis */}
            <View style={styles.axisRow}>
              <Text style={styles.axisLabel}>0m</Text>
              <Text style={styles.axisLabel}>2m</Text>
              <Text style={styles.axisLabel}>6m</Text>
              <Text style={styles.axisLabel}>15m</Text>
              <Text style={styles.axisLabel}>{Math.round(maxOffset / 60)}m</Text>
            </View>

            {/* Dedicated Phase Label Row */}
            <View style={styles.phaseRow}>
              <Text style={[styles.phaseTag, { color: '#FF9F0A' }]}>P1 Follow-up</Text>
              <Text style={[styles.phaseTag, { color: '#D4D4D8' }]}>P2 Steady</Text>
              <Text style={[styles.phaseTag, { color: '#FF3B30' }]}>P3 Bursts</Text>
              <Text style={[styles.phaseTag, { color: '#71717A' }]}>P4 Breaker</Text>
            </View>
          </View>

          <View style={styles.listGroup}>
            <StepperRow
              isFirst
              label="Pre-limit [Nudge]"
              sub="Warning before limit"
              valueLabel={swarmConfig.preLimitPercent === 0 ? 'Off' : `${swarmConfig.preLimitPercent}%`}
              onDec={() =>
                patch({
                  preLimitPercent:
                    swarmConfig.preLimitPercent <= 50 ? 0 : swarmConfig.preLimitPercent - 5,
                })
              }
              onInc={() =>
                patch({
                  preLimitPercent:
                    swarmConfig.preLimitPercent === 0
                      ? 75
                      : Math.min(95, swarmConfig.preLimitPercent + 5),
                })
              }
            />

            <StepperRow
              label="Phase 1 [Follow-up]"
              sub="First 2m over limit"
              valueLabel={`${swarmConfig.phase1FollowUpSec}s`}
              onDec={() =>
                patch({ phase1FollowUpSec: Math.max(30, swarmConfig.phase1FollowUpSec - 15) })
              }
              onInc={() =>
                patch({ phase1FollowUpSec: Math.min(120, swarmConfig.phase1FollowUpSec + 15) })
              }
            />

            <StepperRow
              label="Phase 2 [Steady]"
              sub="2–6m over limit"
              valueLabel={`${swarmConfig.phase2IntervalSec}s`}
              onDec={() =>
                patch({ phase2IntervalSec: Math.max(30, swarmConfig.phase2IntervalSec - 15) })
              }
              onInc={() =>
                patch({ phase2IntervalSec: Math.min(180, swarmConfig.phase2IntervalSec + 15) })
              }
            />

            <StepperRow
              label="Phase 3 [Burst]"
              sub="Between paired alerts"
              valueLabel={`${swarmConfig.phase3BurstGapSec}s`}
              variant="dark"
              onDec={() =>
                patch({ phase3BurstGapSec: Math.max(20, swarmConfig.phase3BurstGapSec - 10) })
              }
              onInc={() =>
                patch({ phase3BurstGapSec: Math.min(90, swarmConfig.phase3BurstGapSec + 10) })
              }
            />

            <StepperRow
              label="Phase 3 [Quiet Gap]"
              sub="Pause before next pair"
              valueLabel={`${swarmConfig.phase3QuietSec}s`}
              variant="light"
              onDec={() =>
                patch({ phase3QuietSec: Math.max(60, swarmConfig.phase3QuietSec - 30) })
              }
              onInc={() =>
                patch({ phase3QuietSec: Math.min(300, swarmConfig.phase3QuietSec + 30) })
              }
            />

            <StepperRow
              label="Phase 4 [Breaker]"
              sub="After 15m over limit"
              valueLabel={`${Math.round(swarmConfig.phase4IntervalSec / 60)}m`}
              onDec={() =>
                patch({ phase4IntervalSec: Math.max(180, swarmConfig.phase4IntervalSec - 60) })
              }
              onInc={() =>
                patch({ phase4IntervalSec: Math.min(900, swarmConfig.phase4IntervalSec + 60) })
              }
            />
          </View>
        </View>

        {/* Cooldown */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Cooldown</Text>

          <View style={styles.listGroup}>
            <StepperRow
              isFirst
              label="Break threshold"
              sub="Time away before cooling"
              valueLabel={`${swarmConfig.hysteresisSec}s`}
              onDec={() => patch({ hysteresisSec: Math.max(30, swarmConfig.hysteresisSec - 30) })}
              onInc={() => patch({ hysteresisSec: Math.min(300, swarmConfig.hysteresisSec + 30) })}
            />

            <StepperRow
              label="Overage decay"
              sub="Seconds away per 1s over"
              valueLabel={`${swarmConfig.overageDecayRatio.toFixed(1)}x`}
              onDec={() =>
                patch({
                  overageDecayRatio: Math.max(
                    0.5,
                    Math.round((swarmConfig.overageDecayRatio - 0.5) * 10) / 10
                  ),
                })
              }
              onInc={() =>
                patch({
                  overageDecayRatio: Math.min(
                    4.0,
                    Math.round((swarmConfig.overageDecayRatio + 0.5) * 10) / 10
                  ),
                })
              }
            />

            <StepperRow
              label="Full reset"
              sub="Unbroken break to clear"
              valueLabel={`${swarmConfig.fullResetAwayMin}m`}
              onDec={() =>
                patch({ fullResetAwayMin: Math.max(5, swarmConfig.fullResetAwayMin - 5) })
              }
              onInc={() =>
                patch({ fullResetAwayMin: Math.min(60, swarmConfig.fullResetAwayMin + 5) })
              }
            />
          </View>
        </View>

        {/* Messages */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>
              Messages ({swarmConfig.messages.length})
            </Text>
            <Pressable onPress={addMessage} style={styles.addBtn}>
              <Ionicons name="add" size={14} color="#111111" />
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          </View>

          {swarmConfig.messages.map((msg, idx) => (
            <View key={`msg-${idx}`} style={styles.msgCard}>
              <View style={styles.msgHeader}>
                <Text style={styles.msgIndex}>#{idx + 1}</Text>
                {swarmConfig.messages.length > 1 && (
                  <Pressable onPress={() => removeMessage(idx)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={15} color="#71717A" />
                  </Pressable>
                )}
              </View>
              <TextInput
                value={msg.title}
                onChangeText={(v) => updateMessage(idx, 'title', v)}
                placeholder="Notification title"
                placeholderTextColor="#52525B"
                style={styles.inputTitle}
              />
              <TextInput
                value={msg.body}
                onChangeText={(v) => updateMessage(idx, 'body', v)}
                placeholder="Notification body"
                placeholderTextColor="#52525B"
                style={styles.inputBody}
                multiline
              />
            </View>
          ))}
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
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  liveTimer: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hideBtn: {
    backgroundColor: '#1A1A1C',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  hideBtnText: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#71717A',
    fontSize: 12,
    marginTop: 2,
  },
  card: {
    backgroundColor: '#1A1A1C',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 14,
  },
  listGroup: {
    marginTop: -4,
    marginBottom: -4,
  },
  vizBox: {
    backgroundColor: '#111111',
    borderRadius: 14,
    marginHorizontal: -6,
    paddingHorizontal: 10,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 10,
  },
  vizHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vizEyebrow: {
    color: '#71717A',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  vizLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendTick: {
    width: 2.5,
    height: 10,
    borderRadius: 1.5,
    backgroundColor: '#FF3B30',
  },
  vizLegendText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '600',
  },
  curveCanvas: {
    height: 108,
    position: 'relative',
  },
  plateauArea: {
    position: 'absolute',
    bottom: 0,
    borderTopWidth: 1.5,
  },
  notifLine: {
    position: 'absolute',
    bottom: 0,
    width: 2.5,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    marginLeft: -1.25,
  },
  pulseBaseline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: '#27272A',
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  axisLabel: {
    color: '#71717A',
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  phaseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#1E1E22',
  },
  phaseTag: {
    fontSize: 10,
    fontWeight: '700',
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryActionStop: {
    backgroundColor: '#FF3B30',
  },
  primaryActionText: {
    color: '#111111',
    fontSize: 14,
    fontWeight: '700',
  },
  primaryActionTextStop: {
    color: '#FFFFFF',
  },
  subGroup: {
    gap: 6,
  },
  groupLabel: {
    color: '#71717A',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipBtn: {
    flex: 1,
    backgroundColor: '#111111',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
  },
  chipDanger: {
    borderColor: 'rgba(255, 59, 48, 0.45)',
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
  },
  chipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  dangerText: {
    color: '#FF3B30',
  },
  resetBtn: {
    backgroundColor: '#111111',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  resetLink: {
    color: '#A1A1AA',
    fontSize: 12,
    fontWeight: '600',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    height: 58,
  },
  stepperRowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#232326',
  },
  stepperCopy: {
    flex: 1,
    gap: 2,
  },
  stepperLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  stepperSub: {
    color: '#71717A',
    fontSize: 11,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#111111',
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  stepperLight: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnLight: {
    backgroundColor: '#E4E4E7',
  },
  stepVal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    minWidth: 42,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  stepValLight: {
    color: '#111111',
  },
  divider: {
    height: 1,
    backgroundColor: '#27272A',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  addBtnText: {
    color: '#111111',
    fontSize: 12,
    fontWeight: '700',
  },
  msgCard: {
    backgroundColor: '#111111',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 8,
  },
  msgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  msgIndex: {
    color: '#71717A',
    fontSize: 11,
    fontWeight: '700',
  },
  inputTitle: {
    backgroundColor: '#1A1A1C',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  inputBody: {
    backgroundColor: '#1A1A1C',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: '#D4D4D8',
    fontSize: 12,
    minHeight: 40,
  },
});
