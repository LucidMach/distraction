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
import { useTimer } from '../../state/TimerContext';

export default function PermissionsScreen() {
  const {
    notifGranted,
    usageGranted,
    watcherRunning,
    requestNotifications,
    openUsageAccess,
    toggleWatcher,
  } = useTimer();

  const isAndroid = Platform.OS === 'android';
  const isIos = Platform.OS === 'ios';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <BrandHeader />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View>
          <Text style={styles.title}>Permissions</Text>
          <Text style={styles.subtitle}>System access required to track and alert you.</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.copy}>
              <Text style={styles.label}>Notifications</Text>
              <Text style={styles.desc}>
                Required to swarm alerts once you pass your daily Instagram limit.
              </Text>
            </View>
            <Pressable
              onPress={() => void requestNotifications()}
              style={[styles.btn, notifGranted && styles.btnOk]}
            >
              <Text style={[styles.btnText, notifGranted && styles.btnTextOk]}>
                {notifGranted ? 'Allowed' : 'Allow'}
              </Text>
            </Pressable>
          </View>

          {isAndroid && (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <View style={styles.copy}>
                  <Text style={styles.label}>Usage Access</Text>
                  <Text style={styles.desc}>
                    Reads when Instagram opens or closes via Android UsageStatsManager.
                  </Text>
                </View>
                <Pressable
                  onPress={openUsageAccess}
                  style={[styles.btn, usageGranted && styles.btnOk]}
                >
                  <Text style={[styles.btnText, usageGranted && styles.btnTextOk]}>
                    {usageGranted ? 'Allowed' : 'Settings'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.divider} />
              <View style={styles.row}>
                <View style={styles.copy}>
                  <Text style={styles.label}>Background Watcher</Text>
                  <Text style={styles.desc}>
                    Keeps automatic Instagram detection running in the background.
                  </Text>
                </View>
                <Pressable
                  disabled={!usageGranted}
                  onPress={toggleWatcher}
                  style={[
                    styles.btn,
                    watcherRunning && styles.btnOk,
                    !usageGranted && styles.btnDisabled,
                  ]}
                >
                  <Text style={[styles.btnText, watcherRunning && styles.btnTextOk]}>
                    {watcherRunning ? 'Active' : 'Start'}
                  </Text>
                </Pressable>
              </View>
            </>
          )}

          {isIos && (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <View style={styles.copy}>
                  <Text style={styles.label}>Apple Screen Time API</Text>
                  <Text style={styles.desc}>
                    FamilyControls + DeviceActivityMonitor — pending paid Apple Developer entitlement.
                  </Text>
                </View>
                <View style={styles.pendingPill}>
                  <Text style={styles.pendingText}>Soon</Text>
                </View>
              </View>
            </>
          )}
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
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1A1A1C',
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#1A1A1C',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  desc: {
    color: '#A1A1AA',
    fontSize: 12,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: '#27272A',
  },
  btn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  btnOk: {
    backgroundColor: 'rgba(48, 209, 88, 0.16)',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  btnText: {
    color: '#111111',
    fontSize: 12,
    fontWeight: '700',
  },
  btnTextOk: {
    color: '#30D158',
  },
  pendingPill: {
    backgroundColor: 'rgba(255, 159, 10, 0.16)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pendingText: {
    color: '#FF9F0A',
    fontSize: 11,
    fontWeight: '700',
  },
});
