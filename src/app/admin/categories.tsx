import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { ADMIN, AdminPage, Loading, Panel, Pill } from '@/components/admin/AdminUI';
import { Banner, Btn, Tap, TextField, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import type { WaitingShop } from '@/lib/api/admin';
import { adminApi, useAdmin, useAdminAction } from '@/lib/api/hooks';
import { errorKey, useAuth } from '@/lib/auth';
import { BUILTIN, categoryLabel } from '@/lib/categories';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

type McIcon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Icons the admin can pick for a new category. */
const ICONS: McIcon[] = [
  'storefront-outline',
  'needle',
  'tshirt-crew-outline',
  'shoe-formal',
  'content-cut',
  'hammer-wrench',
  'cellphone',
  'laptop',
  'lightbulb-outline',
  'flower-outline',
  'book-open-variant',
  'pencil-ruler',
  'printer-outline',
  'car-wrench',
  'bicycle',
  'hanger',
  'washing-machine',
  'paw',
  'gift-outline',
  'silverware-fork-knife',
];

/**
 * Shop categories. Built-in ones come with the app. The admin adds new ones (e.g. Tailor):
 * shop owners who picked "Other" and typed their kind of shop wait here, and can be moved into
 * a new or existing category in one tap.
 */
export default function AdminCategories() {
  const { t, lang } = useApp();
  const { admin } = useAuth();
  const canEdit = admin?.role !== 'viewer';
  const q = useAdmin(['categories'], adminApi.categories);
  const act = useAdminAction();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<McIcon>('storefront-outline');
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [moving, setMoving] = useState<WaitingShop | null>(null);

  const data = q.data;
  const all = [...BUILTIN, ...(data?.categories ?? []).filter((c) => c.active).map((c) => c.key)];

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await act.mutateAsync(fn);
      setDone(ok);
      return true;
    } catch (e) {
      setError(t(errorKey(e)));
      return false;
    }
  };

  const add = async () => {
    if (name.trim().length < 2) return setError('Type the category name, e.g. Tailor');
    const ok = await run(() => adminApi.addCategory({ name: name.trim(), icon, shop_ids: picked }), `“${name.trim()}” added${picked.length ? ` and ${picked.length} shop(s) moved into it` : ''}.`);
    if (ok) {
      setName('');
      setPicked([]);
    }
  };

  return (
    <AdminPage title="Shop categories" subtitle="Add new kinds of shops" back refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isLoading && <Loading />}
      {error && <Banner tone="error" text={error} />}
      {done && <Banner tone="success" text={done} icon="checkmark-circle-outline" />}

      {/* Shops waiting in "Other" */}
      <Panel title={`Waiting in “Other” · ${data?.waiting.length ?? 0}`}>
        {data && data.waiting.length === 0 && <Text style={type.small}>No shops waiting. New owners who pick “Other” show up here.</Text>}
        {data?.waiting.map((w) => {
          const on = picked.includes(w.id);
          return (
            <View key={w.id} style={s.waitRow}>
              {canEdit && (
                <Tap onPress={() => setPicked((p) => (on ? p.filter((x) => x !== w.id) : [...p, w.id]))} style={[s.check, on && s.checkOn]} accessibilityLabel={`Select ${w.name}`}>
                  {on && <Ionicons name="checkmark" size={16} color="#fff" />}
                </Tap>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.shopName} numberOfLines={1}>
                  {w.name}
                </Text>
                <Text style={s.request} numberOfLines={1}>
                  “{w.category_request || '—'}”
                </Text>
                <Text style={type.small} numberOfLines={1}>
                  {w.owner_name} · {w.mobile} · {dateLabel(w.created_at)}
                </Text>
              </View>
              {canEdit && <Btn title="Move" size="sm" variant="secondary" onPress={() => setMoving(w)} />}
            </View>
          );
        })}
        {moving && (
          <View style={s.moveBox}>
            <Text style={s.shopName}>Move “{moving.name}” to:</Text>
            <View style={s.chips}>
              {all.map((k) => (
                <Tap
                  key={k}
                  onPress={async () => {
                    const shop = moving;
                    setMoving(null);
                    await run(() => adminApi.moveShop(shop.id, k), `${shop.name} moved to ${categoryLabel(k, t, lang)}.`);
                  }}
                  style={s.chip}
                >
                  <Text style={s.chipText}>{categoryLabel(k, t, lang)}</Text>
                </Tap>
              ))}
            </View>
            <Btn title="Cancel" size="sm" variant="ghost" onPress={() => setMoving(null)} />
          </View>
        )}
      </Panel>

      {/* Add a category */}
      {canEdit && (
        <Panel title="Add a category">
          <TextField accent={ADMIN.accent} label="Name (English)" icon="pricetag-outline" value={name} onChangeText={setName} placeholder="Tailor" autoCapitalize="words" maxLength={40} hint="It is translated into Odia, Hindi and the other languages automatically." />
          <Text style={type.small}>Icon</Text>
          <View style={s.icons}>
            {ICONS.map((i) => (
              <Tap key={i} onPress={() => setIcon(i)} style={[s.iconBtn, icon === i && s.iconOn]} accessibilityLabel={i}>
                <MaterialCommunityIcons name={i} size={24} color={icon === i ? '#fff' : ADMIN.accent} />
              </Tap>
            ))}
          </View>
          {picked.length > 0 && <Text style={s.request}>{picked.length} waiting shop(s) selected above will move into it.</Text>}
          <Btn title="Add category" icon="add-circle-outline" onPress={add} loading={act.isPending} />
        </Panel>
      )}

      {/* Added categories */}
      <Panel title="Added categories">
        {data && data.categories.length === 0 && <Text style={type.small}>None yet. Built-in: {BUILTIN.map((k) => categoryLabel(k, t, lang)).join(', ')}.</Text>}
        {data?.categories.map((c) => (
          <View key={c.key} style={s.catRow}>
            <View style={s.catIcon}>
              <MaterialCommunityIcons name={(c.icon in MaterialCommunityIcons.glyphMap ? c.icon : 'storefront-outline') as McIcon} size={22} color={ADMIN.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.shopName}>{c.names.en ?? c.key}</Text>
              <Text style={type.small} numberOfLines={1}>
                {[c.names.or, c.names.hi].filter(Boolean).join(' · ')} · {c.shop_count} shop(s)
              </Text>
            </View>
            {!c.active && <Pill text="Hidden" tone="warn" />}
            {canEdit && (
              <Switch
                value={c.active}
                onValueChange={(v) => void run(() => adminApi.updateCategory(c.key, { active: v }), v ? `${c.names.en} shown again.` : `${c.names.en} hidden from new shops and customers.`)}
                trackColor={{ true: ADMIN.accent, false: colors.line }}
                thumbColor="#fff"
              />
            )}
          </View>
        ))}
      </Panel>
    </AdminPage>
  );
}

const s = StyleSheet.create({
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  check: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: ADMIN.accent, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: ADMIN.accent },
  shopName: { fontSize: 15, fontWeight: '800', color: colors.ink },
  request: { fontSize: 13, fontWeight: '700', color: ADMIN.accent },
  moveBox: { gap: 10, padding: 12, borderRadius: 14, backgroundColor: ADMIN.accentSoft, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#C7D2FE' },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconBtn: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: ADMIN.accentSoft },
  iconOn: { backgroundColor: ADMIN.accent },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  catIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: ADMIN.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
