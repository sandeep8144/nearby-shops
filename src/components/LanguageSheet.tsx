import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LANGUAGES, langInfo, type LangCode, type LanguageInfo } from '@/i18n/languages';
import { quickRegion } from '@/lib/region';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import { Tap, type } from './kit';

/**
 * Language list. In India: Indian languages (with the state's language first), and
 * international ones behind "More languages". Elsewhere: every language.
 */
export function LanguageGrid({
  value,
  onChange,
  accent = colors.brand,
  inIndia = quickRegion().inIndia,
  suggested,
  place,
}: {
  value: LangCode;
  onChange: (l: LangCode) => void;
  accent?: string;
  inIndia?: boolean;
  suggested?: LangCode;
  place?: string;
}) {
  const { t } = useApp();
  const [showAll, setShowAll] = useState(!inIndia || !langInfo(value).indian);
  const first = suggested ? [langInfo(suggested)] : [];
  const rest = LANGUAGES.filter((l) => l.code !== suggested);
  const primary = inIndia ? rest.filter((l) => l.indian) : rest;
  const more = inIndia ? rest.filter((l) => !l.indian) : [];

  const cell = (l: LanguageInfo, recommended = false) => {
    const active = l.code === value;
    return (
      <View key={l.code} style={recommended ? s.full : s.half}>
        <Tap onPress={() => onChange(l.code)} style={[s.cell, active && { borderColor: accent, backgroundColor: accent + '12' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[s.native, active && { color: accent }]} numberOfLines={1}>
              {l.native}
            </Text>
            <Text style={s.english} numberOfLines={1}>
              {recommended && place ? t('recommendedFor', { place }) : l.english}
            </Text>
          </View>
          {active ? <Ionicons name="checkmark-circle" size={20} color={accent} /> : recommended ? <Ionicons name="location" size={18} color={accent} /> : null}
        </Tap>
      </View>
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {first.length > 0 && <View style={s.grid}>{first.map((l) => cell(l, true))}</View>}
      {inIndia && <Text style={type.overline}>{t('indianLanguages')}</Text>}
      <View style={s.grid}>{primary.map((l) => cell(l))}</View>
      {more.length > 0 &&
        (showAll ? (
          <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
            <Text style={type.overline}>{t('moreLanguages')}</Text>
            <View style={s.grid}>{more.map((l) => cell(l))}</View>
          </Animated.View>
        ) : (
          <Tap onPress={() => setShowAll(true)} style={s.more} haptics={false}>
            <Ionicons name="globe-outline" size={16} color={accent} />
            <Text style={[s.moreText, { color: accent }]}>{t('moreLanguages')}</Text>
            <Ionicons name="chevron-down" size={16} color={accent} />
          </Tap>
        ))}
    </View>
  );
}

export function LanguageSheet({ visible, onClose, accent }: { visible: boolean; onClose: () => void; accent?: string }) {
  const { lang, setLang, t } = useApp();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(180)} style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View entering={SlideInDown.duration(260)} style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={s.handle} />
          <Text style={[type.title, { marginBottom: 14 }]}>{t('chooseLanguage')}</Text>
          <ScrollView contentContainerStyle={{ paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
            <LanguageGrid
              value={lang}
              accent={accent}
              onChange={(l) => {
                setLang(l);
                setTimeout(onClose, 150);
              }}
            />
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const s = themed(() => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  half: { width: '50%', padding: 5 },
  full: { width: '100%', padding: 5 },
  cell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.25,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  native: { fontSize: 17, fontWeight: '700', color: colors.ink },
  english: { fontSize: 12, color: colors.muted, marginTop: 2 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  moreText: { fontSize: 14, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '85%' },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 14 },
}));
