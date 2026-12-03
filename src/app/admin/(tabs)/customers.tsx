import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { AdminPage, AdminSearch, ListRow, Loading, Panel, Pill } from '@/components/admin/AdminUI';
import { type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { RatingBadge } from '@/components/Rating';
import { adminApi, useAdmin } from '@/lib/api/hooks';
import { money } from '@/lib/format';
import { colors } from '@/lib/theme';

function useDebounced(v: string, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const id = setTimeout(() => setD(v), ms);
    return () => clearTimeout(id);
  }, [v, ms]);
  return d;
}

export default function AdminCustomers() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const list = useAdmin(['customers', dq], () => adminApi.customers(dq || undefined));

  return (
    <AdminPage title="Customers" subtitle={list.data ? `${list.data.length} customers` : undefined} refreshing={list.isRefetching} onRefresh={() => list.refetch()}>
      <AdminSearch value={q} onChange={setQ} placeholder="Search by name, mobile, email" />
      <Panel>
        {list.isPending ? (
          <Loading />
        ) : (
          (list.data ?? []).map((c, i, arr) => (
            <ListRow key={c.id} last={i === arr.length - 1} onPress={() => router.push({ pathname: '/admin/customer/[id]', params: { id: c.id } })}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontWeight: '800', color: '#1D4ED8' }}>{c.name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={{ fontWeight: '800', color: colors.ink, fontSize: 15 }}>{c.name}</Text>
                  <RatingBadge value={c.rating_avg} />
                  {c.is_blocked && <Pill text="Blocked" tone="bad" />}
                  {!c.registered && <Pill text="Guest (old)" />}
                </View>
                <Text style={type.small} numberOfLines={1}>
                  +91 {c.mobile}
                  {c.email ? ` · ${c.email}` : ''}
                </Text>
                <Text style={type.small} numberOfLines={1}>
                  {c.order_count} orders · {money(c.spent)} spent · {c.last_seen_at ? `seen ${dateLabel(c.last_seen_at)}` : 'not seen'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </ListRow>
          ))
        )}
        {list.data?.length === 0 && <Text style={type.small}>No customers found</Text>}
      </Panel>
    </AdminPage>
  );
}
