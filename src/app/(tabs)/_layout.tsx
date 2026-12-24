import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';

import { useTimer } from '../../state/TimerContext';

export default function TabsLayout() {
  const { overLimit, devModeUnlocked } = useTimer();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#111111',
          borderTopColor: '#27272A',
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 84 : 64,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'ios' ? 24 : 10,
        },
        tabBarActiveTintColor: overLimit ? '#FF3B30' : '#FFFFFF',
        tabBarInactiveTintColor: '#71717A',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          letterSpacing: 0.2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Instagram',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="logo-instagram" size={size - 2} color={typeof color === 'string' ? color : '#FFFFFF'} />
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size - 2} color={typeof color === 'string' ? color : '#FFFFFF'} />
          ),
        }}
      />
      <Tabs.Screen
        name="permissions"
        options={{
          title: 'Permissions',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="shield-checkmark-outline" size={size - 2} color={typeof color === 'string' ? color : '#FFFFFF'} />
          ),
        }}
      />
      <Tabs.Screen
        name="dev"
        options={{
          title: 'Dev Mode',
          href: devModeUnlocked ? '/dev' : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="code-slash-outline" size={size - 2} color={typeof color === 'string' ? color : '#FFFFFF'} />
          ),
        }}
      />
    </Tabs>
  );
}
