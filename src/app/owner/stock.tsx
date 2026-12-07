import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Backdrop } from '@/components/Backdrop';
import { Btn, Empty, FilterChip, RefreshButton, Tap, Thumb } from '@/components/kit';
import { OwnerHeader } from '@/components/owner/OwnerHeader';
import { pName } from '@/components/owner/ProductBits';
import { istToday, margin, monthEnd, monthStart, prettyDate, stockLabel, stockTone, stockValue, TONE } from '@/components/owner/StockBits';
import { useMyShop, useReport, useStock } from '@/lib/api/hooks';
import { reportLink } from '@/lib/api/owner';
import type { Report, StockRow } from '@/lib/api/types';
import { money, packLabel } from '@/lib/format';
import { openDownload } from '@/lib/links';
import { normalize } from '@/lib/search';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';
import { useToast } from '@/components/Toast';

type View_ = 'stock' | 'profit';

/**
 * Stock & profit for the shop owner: what is left of each product (from purchases minus sales),
 * what it cost, and the sales / profit for any day — with PDF and Excel downloads.
 */
export default function OwnerStock() {
  const { t } = useApp();
  const [view, setView] = useState<View_>('stock');
  return (
    <View style={{ flex: 1, backgroundColor: '#EEF8EB' }}>
      <Backdrop variant="paper" count={18} glows={false} />
      <StatusBar style="light" />
      <OwnerHeader title={t('stockAndProfit')} subtitle={t('stockAndProfitSub')}>
        <View style={s.seg}>
          {(['stock', 'profit'] as View_[]).map((v) => (
            <Tap key={v} onPress={() => setView(v)} style={[s.segItem, view === v && s.segOn]}>
              <Ionicons name={v === 'stock' ? 'cube' : 'trending-up'} size={17} color={view === v ? '#0B7A3B' : '#fff'} />
              <Text style={[s.segText, view === v && { color: '#0B7A3B' }]}>{v === 'stock' ? t('stockLeft') : t('salesProfit')}</Text>
            </Tap>
          ))}
        </View>
      </OwnerHeader>
      {view === 'stock' ? <StockView /> : <ProfitView />}
    </View>
  );
}

// ------------------------------------------------------------------ stock list

type StockFilter = 'all' | 'low' | 'out' | 'none';

function StockView() {
  const { t, lang } = useApp();
  const router = useRouter();
  const shop = useMyShop().data!;
  const q = useStock();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');
  const all = useMemo(() => q.data ?? [], [q.data]);
  const counts = useMemo(
    () => ({
      all: all.length,
      low: all.filter((p) => stockTone(p) === 'low').length,
      out: all.filter((p) => stockTone(p) === 'out').length,
      none: all.filter((p) => stockTone(p) === 'none').length,
    }),
    [all],
  );
  const list = useMemo(() => {
    const nq = normalize(query);
    return all.filter((p) => {
      if (filter !== 'all' && stockTone(p) !== filter) return false;
      return !nq || normalize(Object.values(p.names).join(' ')).includes(nq);
    });
  }, [all, query, filter]);
  const value = stockValue(all);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brand} />}
    >
      <Animated.View entering={FadeInDown.duration(300)} style={s.tiles}>
        <Tile icon="wallet" label={t('stockValue')} value={money(value)} />
        <Tile icon="alert-circle" label={t('runningLow')} value={String(counts.low + counts.out)} tone={counts.low + counts.out ? '#B45309' : undefined} />
      </Animated.View>

      <Tap onPress={() => router.push('/stock-purchase')} style={s.buyBtn}>
        <View style={s.buyIcon}>
          <Ionicons name="cart" size={22} color="#0B7A3B" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.buyTitle}>{t('addPurchase')}</Text>
          <Text style={s.buySub}>{t('addPurchaseSub')}</Text>
        </View>
        <Ionicons name="add-circle" size={30} color="#0B7A3B" />
      </Tap>

      <View style={s.search}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('searchProducts')} placeholderTextColor={colors.faint} style={s.searchInput} />
        <RefreshButton onPress={() => q.refetch()} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <FilterChip label={t('all')} count={counts.all} active={filter === 'all'} onPress={() => setFilter('all')} />
        <FilterChip label={t('runningLow')} count={counts.low} active={filter === 'low'} onPress={() => setFilter('low')} />
        <FilterChip label={t('outOfStock')} count={counts.out} active={filter === 'out'} onPress={() => setFilter('out')} />
        <FilterChip label={t('notCounted')} count={counts.none} active={filter === 'none'} onPress={() => setFilter('none')} />
      </ScrollView>

      {q.isPending ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: 30 }} />
      ) : all.length === 0 ? (
        <Empty
          icon="cube-outline"
          title={t('noProducts')}
          body={t('noProductsSub')}
          action={<Btn title={t('addProduct')} icon="add" size="md" onPress={() => router.push('/product-form')} style={{ alignSelf: 'stretch', marginTop: 8 }} />}
        />
      ) : (
        <View style={s.listCard}>
          {list.map((p, i) => (
            <StockLine key={p.id} p={p} first={i === 0} category={shop.category} lang={lang} onPress={() => router.push({ pathname: '/stock/[id]', params: { id: p.id } })} />
          ))}
          {list.length === 0 && <Text style={[s.muted, { padding: 16, textAlign: 'center' }]}>{t('nothingHere')}</Text>}
        </View>
      )}
    </ScrollView>
  );
}

function StockLine({ p, first, category, lang, onPress }: { p: StockRow; first: boolean; category: Parameters<typeof Thumb>[0]['category']; lang: ReturnType<typeof useApp>['lang']; onPress: () => void }) {
  const { t } = useApp();
  const tone = stockTone(p);
  const left = stockLabel(p, t);
  const m = margin(p);
  return (
    <Tap onPress={onPress} style={[s.line, !first && s.lineSep]} haptics={false}>
      <Thumb uri={p.image_url} category={category} size={52} radius={12} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.name} numberOfLines={1}>
          {pName(p, lang)}
        </Text>
        <Text style={s.muted} numberOfLines={1}>
          {m
            ? t('costSellLine', { cost: money(m.cost), price: money(p.price), unit: packLabel(p.unit_qty, p.unit, t) })
            : `${money(p.price)} / ${packLabel(p.unit_qty, p.unit, t)} · ${t('noBuyingPrice')}`}
        </Text>
        {m && (
          <Text style={[s.small, { color: m.profit >= 0 ? '#15803D' : '#B91C1C' }]}>
            {m.profit >= 0 ? t('profitEach', { amt: money(m.profit), pct: m.pct }) : t('lossEach', { amt: money(-m.profit) })}
          </Text>
        )}
      </View>
      <View style={[s.leftPill, { backgroundColor: TONE[tone].bg }]}>
        <Text style={[s.leftNum, { color: TONE[tone].fg }]} numberOfLines={1}>
          {left ?? '—'}
        </Text>
        <Text style={[s.leftLabel, { color: TONE[tone].fg }]}>
          {tone === 'none' ? t('notCounted') : tone === 'out' ? t('outOfStock') : tone === 'low' ? t('runningLow') : t('left')}
        </Text>
      </View>
    </Tap>
  );
}

function Tile({ icon, label, value, tone }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string; tone?: string }) {
  return (
    <View style={s.tile}>
      <Ionicons name={icon} size={18} color={tone ?? colors.brand} />
      <Text style={[s.tileValue, tone ? { color: tone } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={s.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

// ------------------------------------------------------------------ sales & profit

type RangeId = 'today' | 'yesterday' | 'week' | 'month' | 'lastMonth';
const RANGES: Record<RangeId, () => [string, string]> = {
  today: () => [istToday(), istToday()],
  yesterday: () => [istToday(-1), istToday(-1)],
  week: () => [istToday(-6), istToday()],
  month: () => [monthStart(), istToday()],
  lastMonth: () => [monthStart(-1), monthEnd(-1)],
};

function ProfitView() {
  const { t } = useApp();
  const toast = useToast();
  const [range, setRange] = useState<RangeId>('today');
  const [from, to] = RANGES[range]();
  const q = useReport(from, to);
  const r = q.data;
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);

  const download = async (format: 'pdf' | 'csv') => {
    setBusy(format);
    const ok = await openDownload(() => reportLink(from, to, format));
    setBusy(null);
    if (!ok) toast.show({ title: t('somethingWrong'), tone: 'warn' });
  };
  const labels: Record<RangeId, string> = {
    today: t('today'),
    yesterday: t('yesterday'),
    week: t('last7Days'),
    month: t('thisMonth'),
    lastMonth: t('lastMonth'),
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.brand} />}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(Object.keys(RANGES) as RangeId[]).map((id) => (
          <FilterChip key={id} label={labels[id]} active={range === id} onPress={() => setRange(id)} />
        ))}
      </ScrollView>
      <Text style={s.rangeText}>{from === to ? prettyDate(from) : `${prettyDate(from)} – ${prettyDate(to)}`}</Text>

      {!r ? (
        <ActivityIndicator color={colors.brand} style={{ marginTop: 30 }} />
      ) : (
        <Animated.View entering={FadeIn.duration(250)} style={{ gap: 14, opacity: q.isPlaceholderData ? 0.5 : 1 }}>
          <ProfitHero r={r} />
          <View style={s.tiles}>
            <Tile icon="receipt" label={t('orders')} value={String(r.orders)} />
            <Tile icon="cash" label={t('cash')} value={money(r.cash)} />
            <Tile icon="phone-portrait" label={t('online')} value={money(r.online)} />
          </View>
          <View style={s.tiles}>
            <Tile icon="storefront" label={t('counterSales')} value={money(r.counter_sales)} />
            <Tile icon="cart" label={t('stockBought')} value={money(r.purchases)} />
            <Tile icon="trash" label={t('wasted')} value={money(r.waste)} tone={r.waste ? '#B45309' : undefined} />
          </View>
          {r.unknown_cost_sales > 0 && (
            <View style={s.note}>
              <Ionicons name="information-circle" size={18} color="#B45309" />
              <Text style={s.noteText}>{t('unknownCostNote', { amt: money(r.unknown_cost_sales) })}</Text>
            </View>
          )}
          {r.days.length > 1 && <DayBars r={r} />}
          <ProductTable r={r} />

          <View style={s.dlCard}>
            <Text style={s.cardTitle}>{t('downloadReport')}</Text>
            <Text style={s.muted}>{t('downloadReportSub')}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Btn title="PDF" icon="document-text" size="md" style={{ flex: 1 }} loading={busy === 'pdf'} onPress={() => download('pdf')} />
              <Btn title={t('excel')} icon="grid" size="md" variant="secondary" style={{ flex: 1 }} loading={busy === 'csv'} onPress={() => download('csv')} />
            </View>
          </View>
        </Animated.View>
      )}
    </ScrollView>
  );
}

function ProfitHero({ r }: { r: Report }) {
  const { t } = useApp();
  const good = r.profit >= 0;
  return (
    <View style={[s.hero, { backgroundColor: good ? '#0B7A3B' : '#B91C1C' }]}>
      <Text style={s.heroLabel}>{good ? t('profit') : t('loss')}</Text>
      <Text style={s.heroValue}>{money(Math.abs(r.profit))}</Text>
      <View style={s.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.heroSmall}>{t('sales')}</Text>
          <Text style={s.heroMid}>{money(r.sales)}</Text>
        </View>
        <Text style={s.heroOp}>−</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.heroSmall}>{t('costOfGoods')}</Text>
          <Text style={s.heroMid}>{money(r.cost + r.waste)}</Text>
        </View>
      </View>
    </View>
  );
}

/** Daily sales, one bar per day. Tap a bar to see that day's numbers. */
function DayBars({ r }: { r: Report }) {
  const { t } = useApp();
  // Every day in the range, including days with no sales.
  const days = useMemo(() => {
    const byDate = new Map(r.days.map((d) => [d.date, d]));
    const out = [];
    for (let d = new Date(`${r.from}T00:00:00Z`); d <= new Date(`${r.to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      out.push(byDate.get(iso) ?? { date: iso, orders: 0, sales: 0, cost: 0, profit: 0, purchases: 0 });
    }
    return out;
  }, [r]);
  const [sel, setSel] = useState(days.length - 1);
  const max = Math.max(1, ...days.map((d) => d.sales));
  const cur = days[Math.min(sel, days.length - 1)];
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t('dailySales')}</Text>
      <Text style={s.muted}>
        {prettyDate(cur.date)} · {t('sales')} {money(cur.sales)} · {t('profit')} {money(cur.profit)}
      </Text>
      <View style={s.bars}>
        {days.map((d, i) => (
          <Tap key={d.date} onPress={() => setSel(i)} haptics={false} style={s.barHit} accessibilityLabel={`${d.date} ${money(d.sales)}`}>
            <View
              style={[
                s.bar,
                { height: Math.max(2, (d.sales / max) * 110), backgroundColor: i === sel ? '#0B7A3B' : '#86C99E' },
              ]}
            />
          </Tap>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={s.axis}>{prettyDate(days[0].date)}</Text>
        <Text style={s.axis}>{prettyDate(days[days.length - 1].date)}</Text>
      </View>
    </View>
  );
}

function ProductTable({ r }: { r: Report }) {
  const { t } = useApp();
  const rows = r.products.filter((p) => p.sales > 0 || p.waste > 0);
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t('byProduct')}</Text>
      {rows.length === 0 ? (
        <Text style={[s.muted, { paddingVertical: 10 }]}>{t('noSalesYet')}</Text>
      ) : (
        <>
          <View style={[s.tr, s.th]}>
            <Text style={[s.td, { flex: 2 }, s.thText]}>{t('item')}</Text>
            <Text style={[s.td, s.num, s.thText]}>{t('sales')}</Text>
            <Text style={[s.td, s.num, s.thText]}>{t('profit')}</Text>
          </View>
          {rows.map((p) => (
            <View key={p.product_id ?? p.name} style={s.tr}>
              <Text style={[s.td, { flex: 2, fontWeight: '700', color: colors.ink }]} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={[s.td, s.num]}>{money(p.sales)}</Text>
              <Text style={[s.td, s.num, { fontWeight: '800', color: !p.known_cost ? colors.muted : p.profit >= 0 ? '#15803D' : '#B91C1C' }]}>
                {p.known_cost ? money(p.profit) : '?'}
              </Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const card = {
  backgroundColor: '#fff',
  borderRadius: 20,
  padding: 14,
  shadowColor: '#0B5D2E',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;

const s = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 16, padding: 4, gap: 4 },
  segItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, borderRadius: 12 },
  segOn: { backgroundColor: '#FFE14D' },
  segText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { ...card, flex: 1, gap: 3, padding: 12 },
  tileValue: { fontSize: 18, fontWeight: '900', color: colors.ink },
  tileLabel: { fontSize: 11.5, fontWeight: '700', color: colors.muted },
  buyBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: '#FFE14D', borderWidth: 2, borderColor: '#F5C400' },
  buyIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  buyTitle: { fontSize: 16, fontWeight: '900', color: '#1F1300' },
  buySub: { fontSize: 12, fontWeight: '600', color: '#5C4A00', lineHeight: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#fff' },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink },
  listCard: { ...card, paddingVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lineSep: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  name: { fontSize: 15.5, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  small: { fontSize: 12, fontWeight: '800' },
  leftPill: { minWidth: 82, alignItems: 'center', paddingVertical: 7, paddingHorizontal: 8, borderRadius: 14 },
  leftNum: { fontSize: 15, fontWeight: '900' },
  leftLabel: { fontSize: 10.5, fontWeight: '800' },
  rangeText: { fontSize: 13, fontWeight: '800', color: colors.inkSoft, marginTop: -4 },
  hero: { borderRadius: 24, padding: 18, gap: 2 },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  heroValue: { color: '#fff', fontSize: 38, fontWeight: '900', letterSpacing: -1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, padding: 10, gap: 8 },
  heroSmall: { color: 'rgba(255,255,255,0.8)', fontSize: 11.5, fontWeight: '700' },
  heroMid: { color: '#fff', fontSize: 17, fontWeight: '900' },
  heroOp: { color: '#fff', fontSize: 22, fontWeight: '900' },
  note: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 14, backgroundColor: '#FEF3C7' },
  noteText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#92400E', lineHeight: 17 },
  card: { ...card, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '900', color: colors.ink },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 2, marginTop: 6 },
  barHit: { flex: 1, height: 120, justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  axis: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  th: { borderTopWidth: 0, paddingVertical: 4 },
  thText: { fontSize: 11.5, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  td: { flex: 1, fontSize: 13.5, color: colors.inkSoft },
  num: { textAlign: 'right' },
  dlCard: { ...card, gap: 4 },
});
