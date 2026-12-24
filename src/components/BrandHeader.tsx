import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTimer } from '../state/TimerContext';

export function BrandHeader() {
  const { devModeUnlocked, unlockDevMode } = useTimer();
  const tapCountRef = useRef(0);
  const lastTapMsRef = useRef(0);

  const handleDisTap = () => {
    if (devModeUnlocked) return;
    const now = Date.now();
    if (now - lastTapMsRef.current > 2000) {
      tapCountRef.current = 1;
    } else {
      tapCountRef.current += 1;
    }
    lastTapMsRef.current = now;

    if (tapCountRef.current >= 7) {
      tapCountRef.current = 0;
      unlockDevMode();
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      router.push('/dev');
    }
  };

  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <Pressable onPress={handleDisTap} hitSlop={8} style={styles.disWrap}>
          <Text style={[styles.brand, styles.brandStrike]}>dis</Text>
          <View style={styles.strikeLine} pointerEvents="none" />
        </Pressable>
        <Text style={styles.brand}>traction</Text>
      </View>
      <Text style={styles.tagline}>track your focus</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  disWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  brandStrike: {
    color: '#71717A',
    fontWeight: '400',
  },
  strikeLine: {
    position: 'absolute',
    left: -1,
    right: -1,
    top: '56%',
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  tagline: {
    marginTop: -4,
    color: '#A1A1AA',
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 2.35,
    fontWeight: '400',
  },
});
