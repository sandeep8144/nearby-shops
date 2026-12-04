import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

const GAP = 48;

/**
 * Single-line text that fits as-is when short, and glides along like a shop's LED ticker
 * when it is too long for the space (instead of being cut off with "…").
 */
export function MarqueeText({
  text,
  style,
  fadeColor,
  speed = 32,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  /** Background colour behind the text, used to soften the edges while scrolling. */
  fadeColor?: string;
  /** Pixels per second. */
  speed?: number;
}) {
  const [box, setBox] = useState(0);
  const [textW, setTextW] = useState(0);
  const x = useSharedValue(0);
  const overflow = box > 0 && textW > box + 1;

  useEffect(() => {
    cancelAnimation(x);
    x.value = 0;
    if (!overflow) return;
    const dist = textW + GAP;
    x.value = withRepeat(
      withSequence(withDelay(1600, withTiming(-dist, { duration: (dist / speed) * 1000, easing: Easing.linear })), withTiming(0, { duration: 0 })),
      -1,
    );
    return () => cancelAnimation(x);
  }, [overflow, textW, speed, x]);

  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={{ overflow: 'hidden', alignSelf: 'stretch' }} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      {/* invisible copy to measure the full width of the text */}
      <View style={s.measure} pointerEvents="none">
        <Text style={style} onLayout={(e) => setTextW(e.nativeEvent.layout.width)}>
          {text}
        </Text>
      </View>
      {overflow ? (
        <Animated.View style={[{ flexDirection: 'row', width: textW * 2 + GAP }, st]}>
          <Text style={[style, { width: textW }]} numberOfLines={1}>
            {text}
          </Text>
          <View style={{ width: GAP }} />
          <Text style={[style, { width: textW }]} numberOfLines={1}>
            {text}
          </Text>
        </Animated.View>
      ) : (
        <Text style={style} numberOfLines={1}>
          {text}
        </Text>
      )}
      {overflow && fadeColor ? (
        <>
          <LinearGradient pointerEvents="none" colors={[fadeColor, `${fadeColor}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.edge, { left: 0 }]} />
          <LinearGradient pointerEvents="none" colors={[`${fadeColor}00`, fadeColor]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.edge, { right: 0 }]} />
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  measure: { position: 'absolute', opacity: 0, flexDirection: 'row', width: 5000, left: 0, top: 0 },
  edge: { position: 'absolute', top: 0, bottom: 0, width: 14 },
});
