import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Btn, Empty, IconBtn, Tap, Thumb, type } from '@/components/kit';
import { useCatalog } from '@/lib/api/hooks';
import type { CatalogRow } from '@/lib/api/types';
import { localName, money, packLabel } from '@/lib/format';
import { normalize } from '@/lib/search';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';
import type { CategoryId } from '@/lib/types';
import { VoiceButton } from '@/components/VoiceButton';
import { hintList } from '@/lib/hints';

function haystack(c: CatalogRow) {
  return normalize([...Object.values(c.names), ...c.aliases, c.key].join(' '));
}

export function CatalogSheet({
  visible,
  onClose,
  onPick,
  initialQuery = '',
  shopCategory,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (c: CatalogRow) => void;
  initialQuery?: string;
  shopCategory: CategoryId;
}) {
  const { t, lang } = useApp();
  const insets = useSafeAreaInsets();
  const q = useCatalog();
  const [query, setQuery] = useState(initialQuery);

  const items = useMemo(() => {
    const nq = normalize(query);
    const list = (q.data ?? []).filter((c) => !nq || haystack(c).includes(nq));
    // The shop's own category first, then items that have a photo.
    return list.sort(
      (a, b) =>
        Number(b.category === shopCategory) - Number(a.category === shopCategory) ||
        Number(!!b.image_url) - Number(!!a.image_url),
    );
  }, [q.data, query, shopCategory]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} onShow={() => setQuery(initialQuery)}>
      <View style={[s.root, { paddingTop: Platform.OS === 'android' ? insets.top + 8 : 16 }]}>
        <View style={s.head}>
          <Text style={type.title}>{t('catalogueTitle')}</Text>
          <IconBtn icon="close" onPress={onClose} />
        </View>
        <View style={s.search}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`${t('searchProducts')} — ${hintList(lang)}`}
            placeholderTextColor={colors.faint}
            style={s.input}
            autoFocus
            autoCorrect={false}
          />
          {query ? (
            <Tap onPress={() => setQuery('')} haptics={false}>
              <Ionicons name="close-circle" size={18} color={colors.faint} />
            </Tap>
          ) : null}
          <VoiceButton onText={setQuery} size={32} />
        </View>

        {q.isPending ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />
        ) : q.isError ? (
          <Empty icon="cloud-offline-outline" title={t('somethingWrong')} action={<Btn title={t('retry')} size="md" onPress={() => q.refetch()} />} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(c) => c.key}
            numColumns={2}
            columnWrapperStyle={{ gap: 12 }}
            contentContainerStyle={{ gap: 12, padding: 16, paddingBottom: insets.bottom + 24 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Empty icon="images-outline" title={(q.data ?? []).length === 0 ? t('catalogueEmpty') : t('noShopsSub')} />}
            renderItem={({ item: c }) => {
              const main = localName(c.names, lang);
              const sub = c.names.en && c.names.en !== main ? c.names.en : undefined;
              return (
                <Animated.View entering={FadeIn.duration(180)} style={{ flex: 1 }}>
                  <Tap onPress={() => onPick(c)} style={s.card}>
                    <Thumb uri={c.image_url} category={c.category} size="100%" radius={0} />
                    <View style={s.cardBody}>
                      <Text style={s.cardName} numberOfLines={1}>
                        {main}
                      </Text>
                      {sub ? (
                        <Text style={type.small} numberOfLines={1}>
                          {sub}
                        </Text>
                      ) : null}
                      <Text style={s.cardPrice}>
                        ~{money(c.default_price)} / {packLabel(c.unit_qty, c.unit, t)}
                      </Text>
                    </View>
                  </Tap>
                </Animated.View>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const s = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    marginBottom: 4,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  cardBody: { padding: 10, gap: 2 },
  cardName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  cardPrice: { fontSize: 12, fontWeight: '600', color: colors.brandDark, marginTop: 2 },
}));
