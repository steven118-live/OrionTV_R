// components/PlayerClock.tsx
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export const PlayerClock = () => {
  const [timeStr, setTimeStr] = useState('');
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setTimeStr(`${hours}:${minutes}`);
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!timeStr) return null;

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
};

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
