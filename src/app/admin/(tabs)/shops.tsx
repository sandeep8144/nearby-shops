import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { AdminPage, AdminSearch, ListRow, Loading, Panel, Pill } from '@/components/admin/AdminUI';
import { Thumb, type } from '@/components/kit';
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

export default function AdminShops() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const list = useAdmin(['shops', dq], () => adminApi.shops(dq || undefined));

  return (
    <AdminPage title="Shops" subtitle={list.data ? `${list.data.length} shops` : undefined} refreshing={list.isRefetching} onRefresh={() => list.refetch()}>
      <AdminSearch value={q} onChange={setQ} placeholder="Search by shop, owner email, mobile, address" />
      <Panel>
        {list.isPending ? (
          <Loading />
        ) : (
          (list.data ?? []).map((s, i, arr) => (
            <ListRow key={s.id} last={i === arr.length - 1} onPress={() => router.push({ pathname: '/admin/shop/[id]', params: { id: s.id } })}>
              <Thumb uri={s.photo_url} category={s.category} size={48} radius={12} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={{ fontWeight: '800', color: colors.ink, fontSize: 15 }} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <RatingBadge value={s.rating_avg} count={s.rating_count} />
                  {s.is_blocked ? <Pill text="Blocked" tone="bad" /> : <Pill text={s.is_open ? 'Open' : 'Closed'} tone={s.is_open ? 'good' : 'neutral'} />}
                </View>
                <Text style={type.small} numberOfLines={1}>
                  {s.owner_name} · {s.owner_email} · +91 {s.mobile}
                </Text>
                <Text style={type.small} numberOfLines={1}>
                  {s.product_count} products · {s.order_count} orders · {money(s.revenue)} sales
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </ListRow>
          ))
        )}
        {list.data?.length === 0 && <Text style={type.small}>No shops found</Text>}
      </Panel>
    </AdminPage>
  );
}
