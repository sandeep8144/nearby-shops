import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, Empty, IconBtn, Tap, type } from '@/components/kit';
import { VoiceButton } from '@/components/VoiceButton';
import { saveWebPhoto, searchWebPhotos, type WebPhoto } from '@/lib/api/owner';
import { useApp } from '@/lib/store';
import { colors, themed } from '@/lib/theme';

/**
 * Search free-to-use photos on the web by product name, tap one, and it is saved to this
 * shop's photos in the database. (Openverse: Creative Commons / public-domain photos.)
 */
type Props = {
  visible: boolean;
  initialQuery: string;
  onClose: () => void;
  onPicked: (photo: { path: string; url: string; credit: string }) => void;
};

export function WebPhotoSheet(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={props.onClose}>
      {/* Mounted only while open, so each opening starts a fresh search for the current name. */}
      {props.visible ? <SheetBody {...props} /> : null}
    </Modal>
  );
}

function SheetBody({ initialQuery, onClose, onPicked }: Props) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<WebPhoto[] | null>(null);
  const [loading, setLoading] = useState(initialQuery.trim().length >= 2);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (q: string) => {
    if (q.trim().length < 2) return;
    setLoading(true);
    setError(null);
    try {
      setResults(await searchWebPhotos(q.trim()));
    } catch {
      setError(t('somethingWrong'));
    } finally {
      setLoading(false);
    }
  };

  // Search straight away for the product's name.
  useEffect(() => {
    if (initialQuery.trim().length < 2) return;
    searchWebPhotos(initialQuery.trim())
      .then(setResults)
      .catch(() => setError(t('somethingWrong')))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async (p: WebPhoto) => {
    setSaving(p.id);
    setError(null);
    try {
      onPicked(await saveWebPhoto(p.id));
    } catch {
      setError(t('somethingWrong'));
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <View style={[s.root, { paddingTop: Platform.OS === 'android' ? insets.top + 8 : 16 }]}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={type.title}>{t('webPhotosTitle')}</Text>
            <Text style={type.small}>{t('webPhotosHint')}</Text>
          </View>
          <IconBtn icon="close" onPress={onClose} />
        </View>
        <View style={s.search}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => run(query)} returnKeyType="search" style={s.input} autoCorrect={false} autoFocus={!initialQuery} />
          <VoiceButton
            size={32}
            onText={(text) => {
              setQuery(text);
              run(text);
            }}
          />
          <Btn title={t('explore')} size="sm" onPress={() => run(query)} />
        </View>
        {error && (
          <View style={{ paddingHorizontal: 16 }}>
            <Banner tone="error" text={error} />
          </View>
        )}
        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />
        ) : (
          <FlatList
            data={results ?? []}
            keyExtractor={(p) => p.id}
            numColumns={3}
            columnWrapperStyle={{ gap: 8 }}
            contentContainerStyle={{ gap: 8, padding: 16, paddingBottom: insets.bottom + 24 }}
            ListEmptyComponent={results ? <Empty icon="images-outline" title={t('webPhotosEmpty')} /> : undefined}
            renderItem={({ item: p }) => (
              <Animated.View entering={FadeIn.duration(200)} style={{ flex: 1 / 3 }}>
                <Tap onPress={() => pick(p)} disabled={!!saving} style={s.cell}>
                  <Image source={{ uri: p.thumb_url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                  {saving === p.id && (
                    <View style={s.saving}>
                      <ActivityIndicator color="#fff" />
                      <Text style={s.savingText}>{t('photoSaving')}</Text>
                    </View>
                  )}
                </Tap>
              </Animated.View>
            )}
          />
        )}
      </View>
    </>
  );
}

const s = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 16, marginBottom: 8, height: 52, paddingLeft: 14, paddingRight: 6, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  input: { flex: 1, fontSize: 16, color: colors.ink },
  cell: { aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.chip },
  saving: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,23,42,0.55)', alignItems: 'center', justifyContent: 'center', gap: 6 },
  savingText: { color: '#fff', fontSize: 11, fontWeight: '700' },
}));
