import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Btn, Tap } from '@/components/kit';
import type { OpeningRange } from '@/lib/api/types';
import { useApp } from '@/lib/store';
import { fmtTime, inHours, istDay, istInstant, nowMs } from '@/lib/timing';

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
/** Every half hour; inside the shop's opening times when it has them, else 7 AM – 10 PM. */
const STEPS = Array.from({ length: 48 }, (_, i) => i * 30);

type Props = {
  visible: boolean;
  /** Nothing before this can be picked (e.g. when the order can be ready at the earliest). */
  earliest: Date;
  hours?: OpeningRange[] | null;
  value: string | null;
  accent?: string;
  title: string;
  /** Shown under the calendar for the picked time, e.g. the price it leads to. */
  footer?: (iso: string) => React.ReactNode;
  onPick: (iso: string) => void;
  onClose: () => void;
  maxDays?: number;
};

/** Calendar + time grid (India time). Pure JS, so it ships with app updates. */
export function DateTimeSheet(p: Props) {
  if (!p.visible) return null;
  return <Sheet {...p} />;
}

function Sheet({ earliest, hours, value, accent = '#0E7C66', title, footer, onPick, onClose, maxDays = 60 }: Props) {
  const { t } = useApp();
  const first = istDay(earliest);
  const last = istDay(nowMs() + maxDays * 86_400_000);
  const [day, setDay] = useState(value ? istDay(new Date(value)) : first);
  const [month, setMonth] = useState(day.slice(0, 7));
  const [pick, setPick] = useState<string | null>(value);

  const [y, m] = month.split('-').map(Number);
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${month}-${pad(i + 1)}`)];
  const monthName = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shift = (d: number) => {
    const n = new Date(Date.UTC(y, m - 1 + d, 1));
    setMonth(`${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}`);
  };
  const canPrev = month > first.slice(0, 7);
  const canNext = month < last.slice(0, 7);

  const times = STEPS.filter((min) => (hours?.length ? inHours(hours, min) : min >= 7 * 60 && min <= 22 * 60)).filter(
    (min) => istInstant(day, min).getTime() >= earliest.getTime(),
  );

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <View style={s.headRow}>
            <Text style={s.title}>{title}</Text>
            <Tap onPress={onClose} style={s.close} accessibilityLabel={t('close')}>
              <Ionicons name="close" size={20} color="#334155" />
            </Tap>
          </View>
          <ScrollView contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
            {/* Month */}
            <View style={s.monthRow}>
              <Tap onPress={() => canPrev && shift(-1)} style={[s.arrow, !canPrev && { opacity: 0.3 }]} accessibilityLabel="Previous month">
                <Ionicons name="chevron-back" size={18} color="#0F172A" />
              </Tap>
              <Text style={s.month}>{monthName}</Text>
              <Tap onPress={() => canNext && shift(1)} style={[s.arrow, !canNext && { opacity: 0.3 }]} accessibilityLabel="Next month">
                <Ionicons name="chevron-forward" size={18} color="#0F172A" />
              </Tap>
            </View>
            <View style={s.grid}>
              {WEEK.map((w) => (
                <Text key={w} style={s.week}>
                  {w}
                </Text>
              ))}
              {cells.map((c, i) => {
                if (!c) return <View key={`b${i}`} style={s.cell} />;
                const off = c < first || c > last;
                const on = c === day;
                return (
                  <Tap
                    key={c}
                    haptics={false}
                    onPress={() => !off && (setDay(c), setPick(null))}
                    style={[s.cell, s.dayCell, on && { backgroundColor: accent }, c === istDay() && !on && s.today]}
                    accessibilityLabel={c}
                  >
                    <Text style={[s.dayText, off && { color: '#CBD5E1' }, on && { color: '#fff' }]}>{Number(c.slice(8))}</Text>
                  </Tap>
                );
              })}
            </View>

            {/* Time */}
            <Text style={s.label}>{t('pickTime')}</Text>
            {times.length ? (
              <View style={s.times}>
                {times.map((min) => {
                  const iso = istInstant(day, min).toISOString();
                  const on = pick === iso;
                  return (
                    <Tap key={min} haptics={false} onPress={() => setPick(iso)} style={[s.time, on && { backgroundColor: accent, borderColor: accent }]}>
                      <Text style={[s.timeText, on && { color: '#fff' }]}>{fmtTime(hhmm(min))}</Text>
                    </Tap>
                  );
                })}
              </View>
            ) : (
              <Text style={s.none}>{t('noTimesThisDay')}</Text>
            )}
            {pick && footer?.(pick)}
          </ScrollView>
          <Btn title={t('done')} icon="checkmark" disabled={!pick} onPress={() => pick && onPick(pick)} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 16, paddingBottom: 24, gap: 12, maxHeight: '92%' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '900', color: '#0F172A', flex: 1 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  month: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 11, fontWeight: '800', color: '#94A3B8', paddingBottom: 4 },
  cell: { width: `${100 / 7}%`, height: 40 },
  dayCell: { alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  today: { borderWidth: 1.5, borderColor: '#CBD5E1' },
  dayText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  label: { fontSize: 13, fontWeight: '900', color: '#0F172A' },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  time: { width: '23%', flexGrow: 1, height: 38, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' },
  timeText: { fontSize: 12.5, fontWeight: '800', color: '#334155' },
  none: { fontSize: 13, fontWeight: '600', color: '#64748B' },
});
