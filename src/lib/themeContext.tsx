import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { currentTheme, paletteFor, saveTheme, type ThemeChoice } from './theme';

type Ctx = {
  theme: ThemeChoice;
  /** Applies a theme with a paint-splash spreading from `from` (screen point). */
  setTheme: (choice: ThemeChoice, from?: { x: number; y: number }) => void;
};

const ThemeCtx = createContext<Ctx>({ theme: currentTheme(), setTheme: () => {} });

/**
 * Owns the app theme. Applying a theme washes the screen in the new colour, rebuilds every
 * screen with the new palette underneath, then lifts the wash away.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const [theme, setThemeState] = useState<ThemeChoice>(currentTheme());
  const [epoch, setEpoch] = useState(0);
  const [splash, setSplash] = useState<{ color: string; x: number; y: number } | null>(null);
  const grow = useSharedValue(0);
  const fade = useSharedValue(1);

  const commit = useCallback((choice: ThemeChoice) => {
    saveTheme(choice);
    setThemeState(choice);
    setEpoch((e) => e + 1); // remount screens so module styles pick up the new palette
  }, []);

  const finish = useCallback(() => setSplash(null), []);

  const setTheme = useCallback(
    (choice: ThemeChoice, from?: { x: number; y: number }) => {
      const p = paletteFor(choice);
      setSplash({ color: p.brand, x: from?.x ?? width / 2, y: from?.y ?? height / 2 });
      grow.set(0);
      fade.set(1);
      grow.set(withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
      setTimeout(() => {
        commit(choice);
        fade.set(withDelay(160, withTiming(0, { duration: 420 })));
        setTimeout(finish, 650);
      }, 560);
    },
    [width, height, grow, fade, commit, finish],
  );

  const radius = Math.hypot(width, height);
  const circle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ scale: 0.02 + grow.value * 0.98 }],
  }));

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return (
    <ThemeCtx.Provider value={value}>
      <React.Fragment key={epoch}>{children}</React.Fragment>
      {splash && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: splash.x - radius,
                top: splash.y - radius,
                width: radius * 2,
                height: radius * 2,
                borderRadius: radius,
                backgroundColor: splash.color,
              },
              circle,
            ]}
          />
        </View>
      )}
    </ThemeCtx.Provider>
  );
}

export const useTheme = () => useContext(ThemeCtx);
