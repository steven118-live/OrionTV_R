// components/PlayerClock.tsx
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

function getFormattedTime() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export const PlayerClock = React.memo(() => {
  const [timeStr, setTimeStr] = useState<string>(() => getFormattedTime());
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  useEffect(() => {
    setTimeStr(getFormattedTime());

    let intervalId: ReturnType<typeof setInterval> | null = null;
    const now = new Date();
    const msUntilNextMinute =
      (60 - now.getSeconds()) * 1000 - now.getMilliseconds();

    const timeoutId = setTimeout(() => {
      setTimeStr(getFormattedTime());
      intervalId = setInterval(() => {
        setTimeStr(getFormattedTime());
      }, 60000);
    }, Math.max(0, msUntilNextMinute));

    return () => {
      clearTimeout(timeoutId);
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, []);

  return (
    <View
      style={[
        styles.clockContainer,
        {
          top: isCompact ? 16 : 32,
          right: isCompact ? 20 : 48,
          paddingHorizontal: isCompact ? 10 : 14,
          paddingVertical: isCompact ? 4 : 6,
        },
      ]}
      pointerEvents="none"
    >
      <Text style={[styles.clockText, { fontSize: isCompact ? 16 : 24 }]}>
        {timeStr}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  clockContainer: {
    position: 'absolute',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 8,
    zIndex: 999,
  },
  clockText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});