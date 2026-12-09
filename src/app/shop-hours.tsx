import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, IconBtn, Tap, TextField, Toggle } from '@/components/kit';
import { OwnerHeader, OwnerPage } from '@/components/owner/OwnerHeader';
import { useMyShop, useUpdateShop } from '@/lib/api/hooks';
import type { ExpressOption, OpeningRange, ShopRow } from '@/lib/api/types';
import { errorKey } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { DURATIONS, durationText, fmtTime, inHours } from '@/lib/timing';

/** Shop owner: opening times (opens and closes by itself) and urgent service charges. */
export default function ShopHours() {
  const shop = useMyShop().data;
  if (!shop) return <OwnerPage>{null}</OwnerPage>;
  return <HoursForm key={shop.id} shop={shop} />;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINS = [0, 15, 30, 45];
const pad = (n: number) => String(n).padStart(2, '0');

function HoursForm({ shop }: { shop: ShopRow }) {
  const { t } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const update = useUpdateShop();
  const [auto, setAuto] = useState(!!shop.hours_auto);
  const [ranges, setRanges] = useState<OpeningRange[]>(shop.hours?.length ? shop.hours : [{ from: '09:00', to: '21:00' }]);
  const [express, setExpress] = useState<ExpressOption[]>(shop.express ?? []);
  const [editing, setEditing] = useState<{ i: number; end: 'from' | 'to' } | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const setRange = (i: number, patch: Partial<OpeningRange>) => setRanges((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setOpt = (i: number, patch: Partial<ExpressOption>) => setExpress((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    setMsg(null);
    if (ranges.some((r) => r.from === r.to)) return setMsg({ tone: 'error', text: t('hoursSameTime') });
    if (express.some((o) => !(o.fee >= 0) || (o.fee_type === 'percent' && o.fee > 200))) return setMsg({ tone: 'error', text: t('required') });
    try {
      await update.mutateAsync({ id: shop.id, patch: { hours: ranges, hours_auto: auto, express: express.length ? express : null } });
      setMsg({ tone: 'success', text: auto ? (inHours(ranges) ? t('hoursSavedOpen') : t('hoursSavedClosed')) : t('settingsSaved') });
    } catch (e) {
      setMsg({ tone: 'error', text: t(errorKey(e)) });
    }
  };

  const cur = editing ? ranges[editing.i]?.[editing.end] : null;

  return (
    <OwnerPage>
      <OwnerHeader title={t('timingsTitle')} subtitle={t('timingsSub')} right={<IconBtn icon="close" onPress={() => router.back()} bordered={false} />} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        {/* Opening times */}
        <Animated.View entering={FadeInDown.duration(300)} style={s.card}>
          <View style={s.head}>
            <View style={[s.icon, { backgroundColor: '#0E7C66' }]}>
              <Ionicons name="time" size={24} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{t('openingTimes')}</Text>
              <Text style={s.sub}>{t('openingTimesSub')}</Text>
            </View>
          </View>
          {ranges.map((r, i) => (
            <View key={i} style={s.rangeRow}>
              <Tap onPress={() => setEditing({ i, end: 'from' })} style={s.timeBtn} accessibilityLabel={`${t('fromTime')} ${i + 1}`}>
                <Text style={s.timeLabel}>{t('fromTime')}</Text>
                <Text style={s.timeText}>{fmtTime(r.from)}</Text>
              </Tap>
              <Ionicons name="arrow-forward" size={18} color={colors.faint} />
              <Tap onPress={() => setEditing({ i, end: 'to' })} style={s.timeBtn} accessibilityLabel={`${t('toTime')} ${i + 1}`}>
                <Text style={s.timeLabel}>{t('toTime')}</Text>
                <Text style={s.timeText}>{fmtTime(r.to)}</Text>
              </Tap>
              {ranges.length > 1 && (
                <Tap onPress={() => setRanges((x) => x.filter((_, j) => j !== i))} style={s.remove} accessibilityLabel={t('remove')}>
                  <Ionicons name="trash-outline" size={18} color="#DC2626" />
                </Tap>
              )}
            </View>
          ))}
          {ranges.length < 6 && (
            <Btn title={t('addAnotherTime')} icon="add" variant="secondary" size="sm" onPress={() => setRanges((r) => [...r, { from: r[r.length - 1]?.to ?? '15:00', to: '21:00' }])} />
          )}
          <View style={s.autoRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.autoTitle}>{t('autoOpenClose')}</Text>
              <Text style={s.sub}>{t('autoOpenCloseSub')}</Text>
            </View>
            <Toggle value={auto} onChange={setAuto} />
          </View>
        </Animated.View>

        {/* Urgent service */}
        <Animated.View entering={FadeInDown.delay(80).duration(300)} style={s.card}>
          <View style={s.head}>
            <View style={[s.icon, { backgroundColor: '#DC2626' }]}>
              <Ionicons name="flash" size={24} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{t('urgentService')}</Text>
              <Text style={s.sub}>{t('urgentServiceSub')}</Text>
            </View>
          </View>
          {express.map((o, i) => (
            <View key={i} style={s.optCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={s.autoTitle}>{t('readyWithin')}</Text>
                <Tap onPress={() => setExpress((x) => x.filter((_, j) => j !== i))} accessibilityLabel={t('remove')}>
                  <Ionicons name="trash-outline" size={18} color="#DC2626" />
                </Tap>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {DURATIONS.map((m) => (
                  <Tap key={m} onPress={() => setOpt(i, { minutes: m })} style={[s.chip, o.minutes === m && s.chipOn]}>
                    <Text style={[s.chipText, o.minutes === m && { color: '#fff' }]}>{durationText(m, t)}</Text>
                  </Tap>
                ))}
              </ScrollView>
              <Text style={s.autoTitle}>{t('extraCharge')}</Text>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                {(['amount', 'percent'] as const).map((k) => (
                  <Tap key={k} onPress={() => setOpt(i, { fee_type: k })} style={[s.chip, s.feeChip, o.fee_type === k && s.chipOn]}>
                    <Text style={[s.chipText, o.fee_type === k && { color: '#fff' }]}>{k === 'amount' ? '₹' : '%'}</Text>
                  </Tap>
                ))}
                <TextField
                  containerStyle={{ flex: 1 }}
                  keyboardType="decimal-pad"
                  prefix={o.fee_type === 'amount' ? '₹' : undefined}
                  value={o.fee ? String(o.fee) : ''}
                  onChangeText={(v) => setOpt(i, { fee: Number(v.replace(',', '.')) || 0 })}
                  accessibilityLabel={t('extraCharge')}
                />
              </View>
              <Text style={s.preview}>
                {t('urgentPreview', { time: durationText(o.minutes, t), fee: o.fee_type === 'amount' ? `₹${o.fee}` : `${o.fee}%` })}
              </Text>
            </View>
          ))}
          {express.length < 5 && (
            <Btn
              title={t('addUrgentOption')}
              icon="add"
              variant="secondary"
              size="sm"
              onPress={() => setExpress((x) => [...x, { minutes: x.length ? 1440 : 30, fee_type: 'amount', fee: x.length ? 50 : 20 }])}
            />
          )}
        </Animated.View>

        {msg && <Banner tone={msg.tone} text={msg.text} />}
        <Btn title={t('save')} icon="checkmark" onPress={save} loading={update.isPending} />
      </ScrollView>

      {/* Time picker */}
      <Modal transparent visible={!!editing} animationType="fade" onRequestClose={() => setEditing(null)}>
        <Tap haptics={false} onPress={() => setEditing(null)} style={s.backdrop}>
          <View style={s.picker} onStartShouldSetResponder={() => true}>
            <Text style={s.title}>{editing?.end === 'from' ? t('fromTime') : t('toTime')}: {cur ? fmtTime(cur) : ''}</Text>
            <View style={s.hourGrid}>
              {HOURS.map((h) => {
                const on = cur?.slice(0, 2) === pad(h);
                return (
                  <Tap key={h} onPress={() => editing && setRange(editing.i, { [editing.end]: `${pad(h)}:${cur?.slice(3, 5) ?? '00'}` })} style={[s.hour, on && s.chipOn]}>
                    <Text style={[s.chipText, on && { color: '#fff' }]}>{fmtTime(`${pad(h)}:00`).replace(':00', '')}</Text>
                  </Tap>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {MINS.map((m) => {
                const on = cur?.slice(3, 5) === pad(m);
                return (
                  <Tap key={m} onPress={() => editing && setRange(editing.i, { [editing.end]: `${cur?.slice(0, 2) ?? '09'}:${pad(m)}` })} style={[s.chip, { flex: 1 }, on && s.chipOn]}>
                    <Text style={[s.chipText, on && { color: '#fff' }]}>:{pad(m)}</Text>
                  </Tap>
                );
              })}
            </View>
            <Btn title={t('done')} icon="checkmark" onPress={() => setEditing(null)} />
          </View>
        </Tap>
      </Modal>
    </OwnerPage>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  sub: { fontSize: 12.5, fontWeight: '600', color: '#64748B', lineHeight: 17 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeBtn: { flex: 1, borderWidth: 1.5, borderColor: '#D1D5DB', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 },
  timeLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  timeText: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  remove: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#FEF2F2', alignItems: 'center', justifyContent: 'center' },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  autoTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  optCard: { gap: 8, padding: 12, borderRadius: 16, backgroundColor: '#FFF7F7', borderWidth: 1, borderColor: '#FECACA' },
  chip: { paddingHorizontal: 12, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  feeChip: { width: 48, height: 48, borderRadius: 14, marginTop: 4 },
  chipOn: { backgroundColor: '#0E7C66', borderColor: '#0E7C66' },
  chipText: { fontSize: 13, fontWeight: '800', color: '#334155' },
  preview: { fontSize: 13, fontWeight: '700', color: '#B91C1C' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 18 },
  picker: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 12 },
  hourGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  hour: { width: '23%', flexGrow: 1, height: 38, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' },
});
