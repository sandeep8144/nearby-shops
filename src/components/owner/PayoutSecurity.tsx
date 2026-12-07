import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, Btn, TextField } from '@/components/kit';
import { useCancelPayoutChange } from '@/lib/api/hooks';
import type { ShopRow } from '@/lib/api/types';
import { useApp } from '@/lib/store';

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * Asks for the payout PIN before payment details change, or lets the owner create one the
 * first time. `onSubmit` returns an error message to show, or null when it worked.
 */
export function PayoutPinSheet({
  visible,
  creating,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  creating: boolean;
  onClose: () => void;
  onSubmit: (pin: string) => Promise<string | null>;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!visible) return null;

  const close = () => {
    setPin('');
    setAgain('');
    setErr(null);
    onClose();
  };
  const go = async () => {
    setErr(null);
    if (!/^\d{4,6}$/.test(pin)) return setErr(t('pinFormat'));
    if (creating && pin !== again) return setErr(t('pinMismatch'));
    setBusy(true);
    const e = await onSubmit(pin);
    setBusy(false);
    if (e) return setErr(e);
    setPin('');
    setAgain('');
  };
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={StyleSheet.absoluteFill}>
        <Pressable style={s.dim} onPress={close} />
      </Animated.View>
      <Animated.View entering={SlideInDown.duration(260)} style={[s.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={s.lockCircle}>
          <Ionicons name="lock-closed" size={28} color="#fff" />
        </View>
        <Text style={s.title}>{creating ? t('createPayoutPin') : t('enterPayoutPin')}</Text>
        <Text style={s.sub}>{creating ? t('createPayoutPinSub') : t('enterPayoutPinSub')}</Text>
        <TextField placeholder="••••" value={pin} onChangeText={(v) => setPin(digits(v))} keyboardType="number-pad" secure maxLength={6} autoFocus={Platform.OS !== 'web'} />
        {creating && <TextField placeholder={t('pinAgain')} value={again} onChangeText={(v) => setAgain(digits(v))} keyboardType="number-pad" secure maxLength={6} />}
        {err && <Banner tone="error" text={err} />}
        <Btn title={t('confirm')} icon="shield-checkmark" onPress={go} loading={busy} />
        {!creating && <Text style={s.forgot}>{t('forgotPin')}</Text>}
      </Animated.View>
    </Modal>
  );
}

/** A payout change waiting its 24 hours, with a way to cancel it. */
export function PayoutPendingCard({ shop }: { shop: ShopRow }) {
  const { t } = useApp();
  const cancel = useCancelPayoutChange();
  const p = shop.payout_pending;
  if (!p) return null;
  const to = p.payout_method === 'bank' ? `A/c ${p.bank_account_masked ?? ''} · ${p.bank_ifsc ?? ''}` : (p.upi_id ?? '');
  return (
    <Animated.View entering={FadeInDown.duration(300)} style={s.pending}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Text style={{ fontSize: 24 }}>⏳</Text>
        <Text style={s.pendingTitle}>{t('payoutChangeWaiting')}</Text>
      </View>
      <Text style={s.pendingText}>{t('payoutChangeWaitingSub', { to, time: when(p.effective_at) })}</Text>
      <Text style={s.pendingWarn}>{t('payoutNotYou')}</Text>
      <Btn title={t('cancelChange')} icon="close-circle" variant="danger" size="sm" loading={cancel.isPending} onPress={() => cancel.mutate()} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, gap: 12 },
  lockCircle: { alignSelf: 'center', width: 60, height: 60, borderRadius: 30, backgroundColor: '#5B21B6', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '900', color: '#1F1300', textAlign: 'center' },
  sub: { fontSize: 13, fontWeight: '600', color: '#6B7280', textAlign: 'center', lineHeight: 18 },
  forgot: { fontSize: 12, fontWeight: '600', color: '#9CA3AF', textAlign: 'center' },
  pending: { gap: 8, padding: 14, borderRadius: 20, backgroundColor: '#FEF3C7', borderWidth: 2, borderColor: '#F59E0B' },
  pendingTitle: { flex: 1, fontSize: 16, fontWeight: '900', color: '#7C2D12' },
  pendingText: { fontSize: 13, fontWeight: '700', color: '#92400E', lineHeight: 18 },
  pendingWarn: { fontSize: 12.5, fontWeight: '800', color: '#B91C1C', lineHeight: 17 },
});
