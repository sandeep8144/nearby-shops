import Ionicons from '@expo/vector-icons/Ionicons';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { LangCode } from '@/i18n/languages';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { useToast } from './Toast';
import { haptic } from './ui';

/** Speech-recognition locale for each app language (Indian English for English). */
const SPEECH_LOCALE: Record<LangCode, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  or: 'or-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  pa: 'pa-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  ar: 'ar-SA',
  zh: 'zh-CN',
};

let activeOwner: symbol | null = null; // only one mic listens at a time

/**
 * Mic button for search boxes. Speaks in the app's current language; the recognised text is
 * passed to `onText` while speaking (live) and once more when finished.
 */
export function VoiceButton({ onText, size = 36, lang: langOverride }: { onText: (text: string) => void; size?: number; /** Listen in this language instead of the app's. */ lang?: LangCode }) {
  const { lang: appLang, t } = useApp();
  const lang = langOverride ?? appLang;
  const toast = useToast();
  const [listening, setListening] = useState(false);
  const me = useRef(Symbol('voice')).current;
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = listening ? withRepeat(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), -1) : withTiming(0);
  }, [listening, pulse]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.8 }] }));

  useSpeechRecognitionEvent('result', (e) => {
    if (activeOwner !== me) return;
    const text = e.results[0]?.transcript?.trim();
    if (text) onText(text);
  });
  useSpeechRecognitionEvent('end', () => {
    if (activeOwner !== me) return;
    activeOwner = null;
    setListening(false);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (activeOwner !== me) return;
    activeOwner = null;
    setListening(false);
    if (e.error !== 'aborted' && e.error !== 'no-speech') toast.show({ title: t('voiceUnavailable'), tone: 'warn', icon: 'mic-off' });
  });

  const toggle = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        toast.show({ title: t('voicePermission'), tone: 'warn', icon: 'mic-off' });
        return;
      }
      if (activeOwner) ExpoSpeechRecognitionModule.abort();
      activeOwner = me;
      haptic('medium');
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: SPEECH_LOCALE[lang] ?? 'en-IN', interimResults: true, continuous: false, maxAlternatives: 1 });
    } catch {
      activeOwner = null;
      setListening(false);
      toast.show({ title: t('voiceUnavailable'), tone: 'warn', icon: 'mic-off' });
    }
  };

  return (
    <Pressable onPress={toggle} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('voiceSearch')}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[s.ring, { width: size, height: size, borderRadius: size / 2 }, ring]} />
        <View style={[s.btn, { width: size, height: size, borderRadius: size / 2 }, listening && s.btnOn]}>
          <Ionicons name={listening ? 'mic' : 'mic-outline'} size={size * 0.52} color={listening ? '#fff' : colors.brand} />
        </View>
      </View>
    </Pressable>
  );
}

const s = themed(() => StyleSheet.create({
  ring: { position: 'absolute', backgroundColor: colors.closed },
  btn: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandSoft },
  btnOn: { backgroundColor: colors.closed },
}));
