import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import * as Location from 'expo-location';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { isLangCode, type LangCode } from '@/i18n/languages';
import { FALLBACK, STRINGS, type StringKey } from '@/i18n/strings';
import type { ProductRow } from './api/types';
import { FALLBACK_LOCATION } from './geo';
import { addressFor } from './location';
import type { LatLng } from './types';

/**
 * On-device state only: language, last-used mode, location and the shopping cart.
 * Shops, products, accounts and orders all live on the server.
 */
const STORAGE_KEY = 'nearby-shops/device/v2';

export type Mode = 'owner' | 'customer';
export type CartLine = { product: ProductRow; baseQty: number };
/** shopId → productId → line */
export type Cart = Record<string, Record<string, CartLine>>;

type Persisted = { lang: LangCode | null; lastMode: Mode | null; cart: Cart; lastLocation: LatLng | null };
const EMPTY: Persisted = { lang: null, lastMode: null, cart: {}, lastLocation: null };

export type LocationStatus = 'idle' | 'loading' | 'granted' | 'denied';
type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

type Ctx = {
  ready: boolean;
  lang: LangCode;
  hasChosenLang: boolean;
  t: Translate;
  setLang: (l: LangCode) => void;

  lastMode: Mode | null;
  setLastMode: (m: Mode) => void;

  location: LatLng;
  /** True once we have a real position: a fresh GPS fix or the last one saved on the device. */
  hasLocation: boolean;
  locationStatus: LocationStatus;
  locationLabel: string;
  refreshLocation: () => Promise<LatLng | null>;

  cart: Cart;
  setCartQty: (product: ProductRow, baseQty: number) => void;
  clearCart: (shopId: string) => void;
};

const AppContext = createContext<Ctx | null>(null);

function deviceLang(): LangCode {
  try {
    const code = getLocales()[0]?.languageCode ?? 'en';
    return isLangCode(code) ? code : 'en';
  } catch {
    return 'en';
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Persisted>(EMPTY);
  const [ready, setReady] = useState(false);
  const [location, setLocation] = useState<LatLng>(FALLBACK_LOCATION);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('idle');
  const [locationLabel, setLocationLabel] = useState('');
  const [fallbackLang] = useState(deviceLang);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = { ...EMPTY, ...(JSON.parse(raw) as Partial<Persisted>) };
        setData(saved);
        if (saved.lastLocation) setLocation(saved.lastLocation); // instant results on launch
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {}), 250);
    return () => clearTimeout(id);
  }, [data, ready]);

  const lang: LangCode = data.lang ?? fallbackLang;

  const t = useCallback<Translate>(
    (key, vars) => {
      let s = STRINGS[lang][key] ?? FALLBACK[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );

  const refreshLocation = useCallback(async (): Promise<LatLng | null> => {
    setLocationStatus('loading');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationStatus('denied');
        return null;
      }
      const last = await Location.getLastKnownPositionAsync();
      if (last) {
        setLocation({ latitude: last.coords.latitude, longitude: last.coords.longitude });
        setLocationStatus('granted');
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const here = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setLocation(here);
      setLocationStatus('granted');
      setData((p) => ({ ...p, lastLocation: here }));
      addressFor(here).then((a) => setLocationLabel(a.split(',').slice(0, 2).join(',')));
      return here;
    } catch {
      setLocationStatus('denied');
      return null;
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      lang,
      hasChosenLang: data.lang !== null,
      t,
      setLang: (l) => setData((p) => ({ ...p, lang: l })),
      lastMode: data.lastMode,
      setLastMode: (m) => setData((p) => (p.lastMode === m ? p : { ...p, lastMode: m })),
      location,
      hasLocation: locationStatus === 'granted' || !!data.lastLocation,
      locationStatus,
      locationLabel,
      refreshLocation,
      cart: data.cart,
      setCartQty: (product, baseQty) =>
        setData((p) => {
          const shopCart = { ...(p.cart[product.shop_id] ?? {}) };
          if (baseQty <= 0) delete shopCart[product.id];
          else shopCart[product.id] = { product, baseQty };
          return { ...p, cart: { ...p.cart, [product.shop_id]: shopCart } };
        }),
      clearCart: (shopId) => setData((p) => ({ ...p, cart: { ...p.cart, [shopId]: {} } })),
    }),
    [ready, lang, data, t, location, locationStatus, locationLabel, refreshLocation],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
