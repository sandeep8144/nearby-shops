import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { StringKey } from '@/i18n/strings';
import { api, ApiError, setUnauthorizedHandler } from './api/client';
import { uploadCustomerPhoto } from './api/owner';
import { tokenStore, type Role } from './api/tokenStore';
import type { NewShopMeta } from './api/types';
import { getDeviceInfo } from './device';

export type Owner = { id: string; email: string; has_pin?: boolean };
export type Customer = { id: string; name: string; mobile: string; email: string | null; photo_url?: string | null; has_pin?: boolean };
export type Admin = { id: string; email: string; name: string; role?: 'owner' | 'admin' | 'viewer' | 'pending' };
type SignUpResult = { error?: StringKey; needsConfirmation?: boolean };
export type CustomerRegistration = { name: string; mobile: string; email?: string; password?: string; pin?: string };
/** Sign-in with the mobile number OR the email (no password); older accounts may add their password. */
export type LoginProof = { mobile?: string; email?: string; password?: string; pin?: string };
/** A failed sign-in: the message to show, the server's code and any details (tries_left, minutes). */
export type AuthError = { key: StringKey; code: string; data: Record<string, unknown> };
export type PinRole = 'owner' | 'customer';

type AuthCtx = {
  /** True until saved logins have been read from the device. */
  initializing: boolean;

  // Shop owner
  session: { owner: Owner } | null;
  user: Owner | null;
  signIn: (login: LoginProof) => Promise<AuthError | null>;
  signUp: (email: string, password: string | undefined, shop: NewShopMeta, pin?: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;

  // Customer
  customer: Customer | null;
  customerSignIn: (login: LoginProof) => Promise<AuthError | null>;

  /** Makes (first time) or changes the 4-digit login PIN. */
  setPin: (role: PinRole, pin: string, currentPin?: string) => Promise<AuthError | null>;
  /** Checks the PIN without signing in again (wrong tries still count). */
  checkPin: (role: PinRole, pin: string) => Promise<AuthError | null>;
  /** Turns the login PIN off (it is optional). Needs the current PIN. */
  removePin: (role: PinRole, currentPin: string) => Promise<AuthError | null>;
  customerRegister: (r: CustomerRegistration) => Promise<StringKey | null>;
  updateCustomer: (name: string, email: string) => Promise<StringKey | null>;
  /** Uploads a new profile photo (local file) and makes it the customer's photo. */
  setCustomerPhoto: (localUri: string) => Promise<StringKey | null>;
  customerSignOut: () => Promise<void>;

  // Platform admin (never linked from the app; reached at /admin)
  admin: Admin | null;
  adminSignIn: (email: string, password: string) => Promise<StringKey | null>;
  /** Sets a new password with a one-time invite / reset code, then signs in. */
  adminSetPassword: (email: string, code: string, password: string) => Promise<StringKey | null>;
  adminSignOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

/** Sends only the parts that were filled in. */
const cleanLogin = ({ mobile, email, password, pin }: LoginProof) => ({
  ...(mobile ? { mobile } : {}),
  ...(email?.trim() ? { email: email.trim() } : {}),
  ...(password ? { password } : {}),
  ...(pin ? { pin } : {}),
});

const authError = (e: unknown): AuthError =>
  e instanceof ApiError ? { key: errorKey(e), code: e.code, data: e.data } : { key: 'somethingWrong', code: 'unknown', data: {} };

export function errorKey(e: unknown): StringKey {
  if (!(e instanceof ApiError)) return 'somethingWrong';
  switch (e.code) {
    case 'invalid_credentials':
      return 'loginFailedEmail';
    case 'email_taken':
      return 'emailTaken';
    case 'mobile_taken':
      return 'mobileTaken';
    case 'account_blocked':
      return 'accountBlocked';
    case 'ambiguous_login':
      return 'ambiguousLogin';
    case 'too_many_attempts':
      return 'tooManyAttempts';
    case 'invalid_code':
      return 'invalidCode';
    case 'read_only':
      return 'readOnlyAdmin';
    case 'not_allowed':
      return 'notAllowedAdmin';
    case 'wrong_pin':
      return 'wrongPin';
    case 'pin_required':
      return 'enterPin';
    case 'pin_locked':
      return 'pinLocked';
    case 'out_of_stock':
      return 'outOfStockNow';
    case 'not_enough_stock':
      return 'notEnoughStock';
    case 'too_far_for_delivery':
      return 'tooFarForDelivery';
    case 'no_delivery':
      return 'noDelivery';
    case 'not_paid':
      return 'notPaidYet';
    case 'address_required':
      return 'addressRequired';
    case 'pending_approval':
      return 'pendingApproval';
    case 'network':
      return 'networkError';
    case 'validation':
      return 'required';
    case 'shop_closed':
      return 'shopClosedNow';
    case 'item_unavailable':
      return 'itemUnavailable';
    default:
      return 'somethingWrong';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [owner, setOwner] = useState<Owner | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [adminUser, setAdmin] = useState<Admin | null>(null);
  const [initializing, setInitializing] = useState(true);

  /** Forget a role on this device. `remote` also revokes the device session on the server. */
  const forget = useCallback(
    async (role: Role, remote: boolean) => {
      if (remote) await api('/auth/logout', { method: 'POST', auth: role }).catch(() => {});
      await tokenStore.clear(role);
      if (role === 'owner') setOwner(null);
      if (role === 'customer') setCustomer(null);
      if (role === 'admin') setAdmin(null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === role });
    },
    [qc],
  );

  useEffect(() => {
    (['owner', 'customer', 'admin'] as Role[]).forEach((r) => setUnauthorizedHandler(r, () => void forget(r, false)));
    return () => (['owner', 'customer', 'admin'] as Role[]).forEach((r) => setUnauthorizedHandler(r, undefined));
  }, [forget]);

  // Restore saved logins so the app opens straight into the right portal (even offline).
  // Tokens are re-checked in the background; a revoked/blocked one signs that role out.
  useEffect(() => {
    (async () => {
      const [ot, ct, at] = await Promise.all([tokenStore.getToken('owner'), tokenStore.getToken('customer'), tokenStore.getToken('admin')]);
      const [op, cp, ap] = await Promise.all([
        ot ? tokenStore.getProfile<Owner>('owner') : null,
        ct ? tokenStore.getProfile<Customer>('customer') : null,
        at ? tokenStore.getProfile<Admin>('admin') : null,
      ]);
      setOwner(op);
      setCustomer(cp);
      setAdmin(ap);
      setInitializing(false);
      if (ot)
        api<{ owner: Owner }>('/auth/me')
          .then(({ owner: o }) => (setOwner(o), tokenStore.saveProfile('owner', o)))
          .catch(() => {});
      if (ct)
        api<{ customer: Customer }>('/customer/me', { auth: 'customer' })
          .then(({ customer: c }) => (setCustomer(c), tokenStore.saveProfile('customer', c)))
          .catch(() => {});
      if (at)
        api<{ admin: Admin }>('/admin/me', { auth: 'admin' })
          .then(({ admin: a }) => (setAdmin(a), tokenStore.saveProfile('admin', a)))
          .catch(() => {});
    })();
  }, []);

  const value = useMemo<AuthCtx>(() => {
    const save = async (role: Role, token: string, profile: Owner | Customer | Admin) => {
      await tokenStore.save(role, token, profile);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === role });
    };
    const attempt = async (fn: () => Promise<void>): Promise<StringKey | null> => {
      try {
        await fn();
        return null;
      } catch (e) {
        return errorKey(e);
      }
    };
    const attemptFull = async (fn: () => Promise<void>): Promise<AuthError | null> => {
      try {
        await fn();
        return null;
      } catch (e) {
        return authError(e);
      }
    };
    return {
      initializing,
      session: owner ? { owner } : null,
      user: owner,
      signIn: (login) =>
        attemptFull(async () => {
          const device = await getDeviceInfo();
          const body = { ...cleanLogin(login), device };
          const r = await api<{ token: string; owner: Owner }>('/auth/login', { method: 'POST', body, auth: false });
          await save('owner', r.token, r.owner);
          setOwner(r.owner);
        }),
      signUp: async (email, password, shop, pin) => {
        const error = await attempt(async () => {
          const device = await getDeviceInfo();
          const r = await api<{ token: string; owner: Owner }>('/auth/register', {
            method: 'POST',
            body: { email: email.trim(), ...(password ? { password } : {}), ...(pin ? { pin } : {}), shop, device },
            auth: false,
          });
          await save('owner', r.token, r.owner);
          setOwner(r.owner);
        });
        return error ? { error } : {};
      },
      signOut: () => forget('owner', true),

      customer,
      customerSignIn: (login) =>
        attemptFull(async () => {
          const device = await getDeviceInfo();
          const body = { ...cleanLogin(login), device };
          const r = await api<{ token: string; customer: Customer }>('/customer/login', { method: 'POST', body, auth: false });
          await save('customer', r.token, r.customer);
          setCustomer(r.customer);
        }),
      customerRegister: ({ name, mobile, email, password, pin }) =>
        attempt(async () => {
          const device = await getDeviceInfo();
          const r = await api<{ token: string; customer: Customer }>('/customer/register', {
            method: 'POST',
            body: { name: name.trim(), mobile, email: email?.trim() || null, ...(password ? { password } : {}), ...(pin ? { pin } : {}), device },
            auth: false,
          });
          await save('customer', r.token, r.customer);
          setCustomer(r.customer);
        }),
      updateCustomer: (name, email) =>
        attempt(async () => {
          const r = await api<{ customer: Customer }>('/customer/me', { method: 'PATCH', body: { name: name.trim(), email: email.trim() || null }, auth: 'customer' });
          await tokenStore.saveProfile('customer', r.customer);
          setCustomer(r.customer);
        }),
      setCustomerPhoto: (localUri) =>
        attempt(async () => {
          const up = await uploadCustomerPhoto(localUri);
          const r = await api<{ customer: Customer }>('/customer/me/photo', { method: 'PATCH', body: { photo_path: up.path }, auth: 'customer' });
          await tokenStore.saveProfile('customer', r.customer);
          setCustomer(r.customer);
        }),
      customerSignOut: () => forget('customer', true),

      setPin: (role, pin, currentPin) =>
        attemptFull(async () => {
          await api(role === 'owner' ? '/auth/pin' : '/customer/pin', {
            method: 'POST',
            body: { pin, ...(currentPin ? { current_pin: currentPin } : {}) },
            auth: role,
          });
          if (role === 'owner' && owner) {
            const o = { ...owner, has_pin: true };
            await tokenStore.saveProfile('owner', o);
            setOwner(o);
          }
          if (role === 'customer' && customer) {
            const c = { ...customer, has_pin: true };
            await tokenStore.saveProfile('customer', c);
            setCustomer(c);
          }
        }),
      removePin: (role, currentPin) =>
        attemptFull(async () => {
          await api(role === 'owner' ? '/auth/pin/remove' : '/customer/pin/remove', { method: 'POST', body: { current_pin: currentPin }, auth: role });
          if (role === 'owner' && owner) {
            const o = { ...owner, has_pin: false };
            await tokenStore.saveProfile('owner', o);
            setOwner(o);
          }
          if (role === 'customer' && customer) {
            const c = { ...customer, has_pin: false };
            await tokenStore.saveProfile('customer', c);
            setCustomer(c);
          }
        }),
      checkPin: (role, pin) =>
        attemptFull(async () => {
          await api(role === 'owner' ? '/auth/pin/check' : '/customer/pin/check', { method: 'POST', body: { pin }, auth: role });
        }),

      admin: adminUser,
      adminSignIn: (email, password) =>
        attempt(async () => {
          const device = await getDeviceInfo();
          const r = await api<{ token: string; admin: Admin }>('/admin/login', { method: 'POST', body: { email: email.trim(), password, device }, auth: false });
          await save('admin', r.token, r.admin);
          setAdmin(r.admin);
        }),
      adminSetPassword: (email, code, password) =>
        attempt(async () => {
          const device = await getDeviceInfo();
          const r = await api<{ token: string; admin: Admin }>('/admin/reset', { method: 'POST', body: { email: email.trim(), code: code.trim(), password, device }, auth: false });
          await save('admin', r.token, r.admin);
          setAdmin(r.admin);
        }),
      adminSignOut: () => forget('admin', true),
    };
  }, [initializing, owner, customer, adminUser, qc, forget]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside <AuthProvider>');
  return c;
}
