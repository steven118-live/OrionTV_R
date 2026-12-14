// components/PlayerClock.tsx
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export const PlayerClock = () => {
  const [timeStr, setTimeStr] = useState('');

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
    <View style={styles.clockContainer} pointerEvents="none">
      <Text style={styles.clockText}>{timeStr}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  clockContainer: {
    position: 'absolute',
    top: 32,
    right: 48,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    zIndex: 999,
  },
  clockText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});