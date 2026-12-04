import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn } from 'react-native-reanimated';

import { ADMIN, AdminPage, Loading, Panel, Pill } from '@/components/admin/AdminUI';
import { Banner, Btn, Tap, type } from '@/components/kit';
import { dateLabel } from '@/components/OrderTimeline';
import { haptic } from '@/components/ui';
import { adminApi, useAdmin, useAdminAction } from '@/lib/api/hooks';
import { ROLE_LABEL, type AdminRole, type TeamMember } from '@/lib/api/admin';
import { errorKey, useAuth } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { colors } from '@/lib/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const GRADS: readonly (readonly [string, string])[] = [
  ['#818CF8', '#4F46E5'],
  ['#F472B6', '#DB2777'],
  ['#34D399', '#059669'],
  ['#FBBF24', '#D97706'],
  ['#60A5FA', '#2563EB'],
  ['#A78BFA', '#7C3AED'],
];
const gradFor = (id: string) => GRADS[id.split('').reduce((n, c) => n + c.charCodeAt(0), 0) % GRADS.length];
const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
const until = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Role look: colour + icon + what the role can do. */
export const ROLE_INFO: Record<AdminRole, { icon: IconName; color: string; text: string }> = {
  owner: { icon: 'star', color: '#D97706', text: 'Everything, and the only one who gives access.' },
  admin: { icon: 'shield-checkmark', color: ADMIN.accent, text: 'Uses the whole console: can block accounts and sign out devices.' },
  viewer: { icon: 'eye', color: '#0EA5E9', text: 'Checks every page and report. Cannot change anything.' },
};

/**
 * Admin team. New people register themselves on the admin sign-in; the super admin gives
 * each one access as Admin or Teammate (or rejects the request).
 */
export default function Team() {
  const { admin } = useAuth();
  const myRole = admin?.role ?? 'owner';
  const isSuper = myRole === 'owner';
  const allowed = myRole === 'owner' || myRole === 'admin';
  const q = useAdmin(['team'], allowed ? adminApi.team : async () => [] as TeamMember[]);
  const act = useAdminAction();
  const [error, setError] = useState<string | null>(null);
  const { t } = useApp();
  const all = q.data ?? [];
  const requests = all.filter((m) => m.role === 'pending');
  const members = all.filter((m) => m.role !== 'pending');

  const run = (fn: () => Promise<unknown>, success = true) => {
    setError(null);
    act.mutate(fn, {
      onSuccess: () => success && haptic('success'),
      onError: (e) => setError(t(errorKey(e))),
    });
  };

  return (
    <AdminPage
      back
      title="Team"
      subtitle={members.length ? `${members.length} ${members.length === 1 ? 'person has' : 'people have'} access` : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    >
      {!allowed && <Banner tone="info" icon="eye-outline" text="You are a teammate: you can check every page, but only the super admin manages the team." />}
      {myRole === 'admin' && <Banner tone="info" icon="information-circle-outline" text="Only the super admin can give access, change roles or remove people." />}
      {error && <Banner tone="error" text={error} />}

      {/* How people join */}
      <Panel title="How someone joins">
        <View style={s.steps}>
          <Step n={1} icon="person-add-outline" text="They open the admin page and tap “Register” once." />
          <Step n={2} icon="hourglass-outline" text="Their request appears below for the super admin." />
          <Step n={3} icon="key-outline" text="Super admin gives access as Admin or Teammate. Then they sign in." />
        </View>
      </Panel>

      {/* Access requests */}
      {allowed && (
        <Panel title={`Access requests${requests.length ? ` · ${requests.length}` : ''}`}>
          {q.isPending ? (
            <Loading />
          ) : requests.length === 0 ? (
            <View style={s.empty}>
              <Ionicons name="checkmark-done-circle-outline" size={26} color={colors.faint} />
              <Text style={type.small}>No one is waiting right now.</Text>
            </View>
          ) : (
            requests.map((m, i) => <Request key={m.id} m={m} index={i} last={i === requests.length - 1} canApprove={isSuper} run={run} busy={act.isPending} />)
          )}
        </Panel>
      )}

      {/* Roles */}
      <View style={s.legend}>
        {(['owner', 'admin', 'viewer'] as AdminRole[]).map((r) => (
          <View key={r} style={s.legendCard}>
            <View style={[s.legendIcon, { backgroundColor: ROLE_INFO[r].color + '1A' }]}>
              <Ionicons name={ROLE_INFO[r].icon} size={18} color={ROLE_INFO[r].color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.legendTitle}>{ROLE_LABEL[r]}</Text>
              <Text style={type.small}>{ROLE_INFO[r].text}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Members */}
      {allowed && (
        <Panel title="Members">
          {q.isPending ? (
            <Loading />
          ) : (
            members.map((m, i) => (
              <Member key={m.id} m={m} index={i} last={i === members.length - 1} isSuper={isSuper} busy={act.isPending} run={run} now={q.dataUpdatedAt} />
            ))
          )}
        </Panel>
      )}

      <Panel title="Forgot password?">
        <Text style={type.small}>
          Anyone can tap “Forgot password” on the sign-in screen to get a 6-digit reset code (valid 30 minutes). It shows here for the super admin and in the server log — pass it on, and
          they set a new password themselves.
        </Text>
      </Panel>
    </AdminPage>
  );
}

function Step({ n, icon, text }: { n: number; icon: IconName; text: string }) {
  return (
    <View style={s.step}>
      <View style={s.stepNum}>
        <Text style={s.stepNumText}>{n}</Text>
      </View>
      <Ionicons name={icon} size={18} color={ADMIN.accent} />
      <Text style={[type.small, { flex: 1, color: colors.inkSoft }]}>{text}</Text>
    </View>
  );
}

function Avatar({ m }: { m: TeamMember }) {
  return (
    <LinearGradient colors={gradFor(m.id)} style={s.avatar}>
      <Text style={s.avatarText}>{initials(m.name)}</Text>
    </LinearGradient>
  );
}

/** A waiting registration: the super admin picks Teammate or Admin, or rejects it. */
function Request({
  m,
  index,
  last,
  canApprove,
  run,
  busy,
}: {
  m: TeamMember;
  index: number;
  last: boolean;
  canApprove: boolean;
  run: (fn: () => Promise<unknown>, success?: boolean) => void;
  busy: boolean;
}) {
  const [reject, setReject] = useState(false);
  return (
    <Animated.View entering={FadeInDown.delay(index * 60).duration(350)} layout={LinearTransition} style={[s.member, !last && s.memberLine]}>
      <View style={s.memberTop}>
        <Avatar m={m} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.name} numberOfLines={1}>
            {m.name}
          </Text>
          <Text style={type.small} numberOfLines={1}>
            {m.email}
          </Text>
          <Text style={s.meta}>Registered {dateLabel(m.created_at)}</Text>
        </View>
        <View style={[s.roleBadge, { backgroundColor: '#FEF3C7' }]}>
          <Ionicons name="hourglass-outline" size={12} color="#B45309" />
          <Text style={[s.roleBadgeText, { color: '#B45309' }]}>Waiting</Text>
        </View>
      </View>
      {canApprove ? (
        <View style={s.approve}>
          <Text style={s.approveLabel}>Give access as</Text>
          <View style={s.approveRow}>
            <ApproveBtn role="viewer" onPress={() => run(() => adminApi.setRole(m.id, 'viewer'))} disabled={busy} />
            <ApproveBtn role="admin" onPress={() => run(() => adminApi.setRole(m.id, 'admin'))} disabled={busy} />
          </View>
          {reject ? (
            <Btn title="Yes, reject request" icon="close-circle" variant="danger" size="sm" onPress={() => run(() => adminApi.removeMember(m.id), false)} />
          ) : (
            <Tap onPress={() => setReject(true)} haptics={false} style={{ alignSelf: 'center', paddingVertical: 4 }}>
              <Text style={s.rejectText}>Reject</Text>
            </Tap>
          )}
        </View>
      ) : (
        <Text style={s.meta}>Waiting for the super admin.</Text>
      )}
    </Animated.View>
  );
}

function ApproveBtn({ role, onPress, disabled }: { role: AdminRole; onPress: () => void; disabled: boolean }) {
  const info = ROLE_INFO[role];
  return (
    <Tap onPress={disabled ? undefined : onPress} style={[s.approveBtn, { borderColor: info.color }]}>
      <View style={[s.approveIcon, { backgroundColor: info.color }]}>
        <Ionicons name={info.icon} size={16} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.approveTitle, { color: info.color }]}>{ROLE_LABEL[role]}</Text>
        <Text style={s.approveText} numberOfLines={2}>
          {role === 'viewer' ? 'Can only check' : 'Can make changes'}
        </Text>
      </View>
    </Tap>
  );
}

function Member({
  m,
  index,
  last,
  isSuper,
  busy,
  run,
  now,
}: {
  m: TeamMember;
  index: number;
  last: boolean;
  isSuper: boolean;
  busy: boolean;
  run: (fn: () => Promise<unknown>, success?: boolean) => void;
  now: number;
}) {
  const [confirm, setConfirm] = useState(false);
  const role = m.role as AdminRole;
  const info = ROLE_INFO[role];
  const canManage = isSuper && !m.is_me;
  const online = m.last_seen_at && now - new Date(m.last_seen_at).getTime() < 10 * 60_000;
  return (
    <Animated.View entering={FadeInDown.delay(index * 60).duration(350)} layout={LinearTransition} style={[s.member, !last && s.memberLine]}>
      <View style={s.memberTop}>
        <View>
          <Avatar m={m} />
          {online && <View style={s.online} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={s.name} numberOfLines={1}>
              {m.name}
            </Text>
            {m.is_me && <Pill text="You" tone="info" />}
          </View>
          <Text style={type.small} numberOfLines={1}>
            {m.email}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {m.last_login_at ? `Last sign-in ${dateLabel(m.last_login_at)}` : 'Not signed in yet'}
          </Text>
        </View>
        <View style={[s.roleBadge, { backgroundColor: info.color + '1A' }]}>
          <Ionicons name={info.icon} size={12} color={info.color} />
          <Text style={[s.roleBadgeText, { color: info.color }]}>{ROLE_LABEL[role]}</Text>
        </View>
      </View>

      {m.pending && (
        <Animated.View entering={FadeIn} style={s.code}>
          <Ionicons name="key-outline" size={18} color={ADMIN.accentDark} />
          <View style={{ flex: 1 }}>
            <Text style={s.codeTitle}>Password reset requested</Text>
            <Text style={s.codeHint}>Valid until {until(m.pending.expires_at)}</Text>
          </View>
          {m.pending.code ? <CodeDigits code={m.pending.code} /> : <Text style={s.codeHint}>Only the super admin sees this code</Text>}
        </Animated.View>
      )}

      {canManage && (
        <View style={{ gap: 8 }}>
          <View style={s.rolePicker}>
            {(['owner', 'admin', 'viewer'] as AdminRole[]).map((r) => {
              const on = role === r;
              return (
                <Tap key={r} onPress={() => !on && run(() => adminApi.setRole(m.id, r))} style={[s.roleChip, on && { backgroundColor: ROLE_INFO[r].color, borderColor: ROLE_INFO[r].color }]}>
                  <Ionicons name={ROLE_INFO[r].icon} size={13} color={on ? '#fff' : ROLE_INFO[r].color} />
                  <Text style={[s.roleChipText, on && { color: '#fff' }]}>{ROLE_LABEL[r]}</Text>
                </Tap>
              );
            })}
          </View>
          <View style={s.actions}>
            <Btn title="Reset code" icon="key-outline" variant="outline" size="sm" onPress={() => run(() => adminApi.newCode(m.id))} />
            {confirm ? (
              <Btn title="Confirm remove" icon="trash" variant="danger" size="sm" loading={busy} onPress={() => run(() => adminApi.removeMember(m.id), false)} />
            ) : (
              <Btn title="Remove" icon="trash-outline" variant="danger" size="sm" onPress={() => setConfirm(true)} />
            )}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

/** Six digit tiles that pop in one after another. */
function CodeDigits({ code }: { code: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {code.split('').map((d, i) => (
        <Animated.View key={`${code}-${i}`} entering={ZoomIn.delay(i * 60).springify()} style={s.digit}>
          <Text selectable style={s.digitText}>
            {d}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

const card = { boxShadow: '0 6px 22px rgba(30,27,75,0.07)' } as const;

const s = StyleSheet.create({
  steps: { gap: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNum: { width: 22, height: 22, borderRadius: 11, backgroundColor: ADMIN.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 11, fontWeight: '900', color: ADMIN.accentDark },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendCard: { flexGrow: 1, flexBasis: 240, flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, padding: 14, ...card },
  legendIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  legendTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  member: { paddingVertical: 14, gap: 12 },
  memberLine: { borderBottomWidth: 1, borderBottomColor: '#EEF0F5' },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  online: { position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: '#22C55E', borderWidth: 2, borderColor: '#fff' },
  name: { fontSize: 15, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  meta: { fontSize: 11.5, color: colors.faint, fontWeight: '600' },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
  roleBadgeText: { fontSize: 11, fontWeight: '800' },
  approve: { gap: 8, backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12 },
  approveLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  approveRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  approveBtn: { flexGrow: 1, flexBasis: 130, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1.5, backgroundColor: '#fff' },
  approveIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  approveTitle: { fontSize: 14, fontWeight: '900' },
  approveText: { fontSize: 11.5, color: colors.muted, fontWeight: '600' },
  rejectText: { fontSize: 13, fontWeight: '700', color: colors.closed },
  code: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', backgroundColor: ADMIN.accentSoft, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#C7D2FE', borderStyle: 'dashed' },
  codeTitle: { fontSize: 13, fontWeight: '800', color: ADMIN.accentDark },
  codeHint: { fontSize: 11.5, color: '#6366F1', fontWeight: '600' },
  digit: { width: 26, height: 34, borderRadius: 8, backgroundColor: ADMIN.accentDark, alignItems: 'center', justifyContent: 'center' },
  digitText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  rolePicker: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  roleChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#fff' },
  roleChipText: { fontSize: 12, fontWeight: '800', color: colors.inkSoft },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
