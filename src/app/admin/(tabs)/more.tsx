import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { AdminFingerprintCard } from '@/components/admin/AdminFingerprint';
import { SafeBoundary } from '@/components/SafeBoundary';
import { ADMIN, AdminPage, AdminSearch, ListRow, Loading, Panel, Pill } from '@/components/admin/AdminUI';
import { Btn, FilterChip, Tap, Thumb, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { Stars } from '@/components/Rating';
import { adminApi, useAdmin, useAdminAction } from '@/lib/api/hooks';
import { useAuth } from '@/lib/auth';
import { localName, money, packLabel } from '@/lib/format';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

type View_ = 'products' | 'ratings' | 'devices' | 'crashes';

export default function AdminMore() {
  const { admin, adminSignOut } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<View_>('products');
  const canTeam = admin?.role === 'owner' || admin?.role === 'admin';
  const team = useAdmin(['team'], canTeam ? adminApi.team : async () => []);
  const waiting = (team.data ?? []).filter((m) => m.role === 'pending').length;
  const cats = useAdmin(['categories'], adminApi.categories);
  return (
    <AdminPage
      title="More"
      subtitle={admin ? `Signed in as ${admin.email}` : undefined}
      right={
        <Btn
          title="Sign out"
          icon="log-out-outline"
          variant="danger"
          size="sm"
          onPress={async () => {
            await adminSignOut();
            router.replace('/admin');
          }}
        />
      }
    >
      {/* Team management: super admins and admins only (teammates just view) */}
      {canTeam && (
      <Tap onPress={() => router.push('/admin/team')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 14, boxShadow: '0 6px 22px rgba(30,27,75,0.07)' }}>
        <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: ADMIN.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="people" size={20} color={ADMIN.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.ink }}>Team & access</Text>
          <Text style={type.small}>{admin?.role === 'owner' ? 'Access requests, roles, reset codes' : 'See who has access'}</Text>
        </View>
        {waiting > 0 && (
          <View style={{ backgroundColor: '#F59E0B', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 }}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900' }}>{waiting} waiting</Text>
          </View>
        )}
        <Ionicons name="chevron-forward" size={18} color={colors.faint} />
      </Tap>
      )}
      <Tap onPress={() => router.push('/admin/categories')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 14, boxShadow: '0 6px 22px rgba(30,27,75,0.07)' }}>
        <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: ADMIN.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="grid" size={20} color={ADMIN.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.ink }}>Shop categories</Text>
          <Text style={type.small}>Add kinds of shops (e.g. Tailor), shops waiting in “Other”</Text>
        </View>
        {(cats.data?.waiting.length ?? 0) > 0 && (
          <View style={{ backgroundColor: '#F59E0B', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 }}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900' }}>{cats.data!.waiting.length} waiting</Text>
          </View>
        )}
        <Ionicons name="chevron-forward" size={18} color={colors.faint} />
      </Tap>
      <SafeBoundary>
        <AdminFingerprintCard />
      </SafeBoundary>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <FilterChip label="Products" active={view === 'products'} onPress={() => setView('products')} />
        <FilterChip label="Ratings" active={view === 'ratings'} onPress={() => setView('ratings')} />
        <FilterChip label="Devices & IPs" active={view === 'devices'} onPress={() => setView('devices')} />
        <FilterChip label="Crashes" active={view === 'crashes'} onPress={() => setView('crashes')} />
      </View>
      {view === 'products' && <Products />}
      {view === 'ratings' && <Ratings />}
      {view === 'devices' && <Devices />}
      {view === 'crashes' && <Crashes />}
    </AdminPage>
  );
}

function Products() {
  const { t } = useApp();
  const [q, setQ] = useState('');
  const list = useAdmin(['products', q], () => adminApi.products(q || undefined));
  return (
    <>
      <AdminSearch value={q} onChange={setQ} placeholder="Search products in any language, or shop name" />
      <Panel>
        {list.isPending ? (
          <Loading />
        ) : (
          (list.data ?? []).map((p, i, arr) => (
            <ListRow key={p.id} last={i === arr.length - 1}>
              <Thumb uri={p.image_url} size={44} radius={10} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                  {localName(p.names, 'en', p.catalog_key ?? undefined, p.primary_lang)}
                </Text>
                <Text style={type.small} numberOfLines={1}>
                  {p.shop_name} · {p.expiry ? `exp ${p.expiry}` : 'no expiry'}
                </Text>
              </View>
              {!p.in_stock && <Pill text="Out of stock" />}
              <Text style={{ fontWeight: '800', color: colors.ink }}>
                {money(p.price)}/{packLabel(p.unit_qty, p.unit, t)}
              </Text>
            </ListRow>
          ))
        )}
      </Panel>
    </>
  );
}

function Ratings() {
  const list = useAdmin(['ratings'], adminApi.ratings);
  return (
    <Panel>
      {list.isPending ? (
        <Loading />
      ) : (
        (list.data ?? []).map((r, i, arr) => (
          <ListRow key={r.id} last={i === arr.length - 1}>
            <Ionicons name={r.direction === 'customer_to_shop' ? 'storefront-outline' : 'person-outline'} size={20} color={colors.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                {r.direction === 'customer_to_shop' ? `${r.customer_name} → ${r.shop_name}` : `${r.shop_name} → ${r.customer_name}`}
              </Text>
              {r.comment ? <Text style={type.small}>“{r.comment}”</Text> : null}
              <Text style={type.small}>{dateLabel(r.created_at)}</Text>
            </View>
            <Stars value={r.stars} size={13} showValue={false} />
          </ListRow>
        ))
      )}
      {list.data?.length === 0 && <Text style={type.small}>No ratings yet</Text>}
    </Panel>
  );
}

function Devices() {
  const list = useAdmin(['devices'], adminApi.devices);
  const act = useAdminAction();
  const canEdit = useAuth().admin?.role !== 'viewer';
  return (
    <Panel title="Signed-in devices" right={<Text style={type.small}>Recorded at each sign-in; IP updated on use</Text>}>
      {list.isPending ? (
        <Loading />
      ) : (
        (list.data ?? []).map((d, i, arr) => (
          <ListRow key={d.id} last={i === arr.length - 1}>
            <Ionicons name={d.platform === 'web' ? 'desktop-outline' : 'phone-portrait-outline'} size={22} color={colors.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>{d.device_name ?? 'Unknown device'}</Text>
                <Pill text={d.role} tone={d.role === 'owner' ? 'good' : d.role === 'admin' ? 'warn' : 'info'} />
                {d.revoked_at && <Pill text="Signed out" tone="neutral" />}
              </View>
              <Text style={type.small} numberOfLines={1}>
                {d.user_label ?? d.user_id}
              </Text>
              <Text style={type.small} numberOfLines={1}>
                {d.os_version ?? d.platform} · app {d.app_version ?? '?'} · IP {d.ip ?? '?'} · last seen {dateLabel(d.last_seen_at)}
              </Text>
            </View>
            {!d.revoked_at && canEdit && <Btn title="Sign out" variant="outline" size="sm" onPress={() => act.mutate(() => adminApi.revokeDevice(d.id))} />}
          </ListRow>
        ))
      )}
    </Panel>
  );
}

function Crashes() {
  const list = useAdmin(['crashes'], adminApi.crashes);
  return (
    <Panel title="App crashes & errors" right={<Text style={type.small}>Sent automatically by the apps</Text>}>
      {list.isPending ? (
        <Loading />
      ) : (
        (list.data ?? []).map((c, i, arr) => (
          <ListRow key={c.id} last={i === arr.length - 1}>
            <Ionicons name={c.kind === 'native' ? 'hardware-chip-outline' : 'code-slash-outline'} size={20} color={colors.closed} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Pill text={c.kind} tone={c.kind === 'native' ? 'bad' : 'warn'} />
                <Text style={type.small}>
                  {c.device_name ?? c.platform ?? '?'} · {c.os_version ?? ''} · app {c.app_version ?? '?'} · {dateLabel(c.created_at)}
                </Text>
              </View>
              <Text style={{ fontWeight: '700', color: colors.ink }} selectable>
                {c.message}
              </Text>
              {c.stack ? (
                <Text style={[type.small, { fontFamily: 'monospace', fontSize: 11 }]} numberOfLines={14} selectable>
                  {c.stack}
                </Text>
              ) : null}
            </View>
          </ListRow>
        ))
      )}
      {list.data?.length === 0 && <Text style={type.small}>No crashes reported</Text>}
    </Panel>
  );
}
