import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TimerProvider } from '../state/TimerContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <TimerProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#111111' },
          }}
        >
          <Stack.Screen name="(tabs)" />
        </Stack>
      </TimerProvider>
    </SafeAreaProvider>
  );
}
