import * as Location from 'expo-location';
import { useEffect } from 'react';

import { sendLocation } from './api/customer';
import type { OrderRow } from './api/types';

const ACTIVE = ['pending', 'accepted', 'ready'];

/** Orders this phone should be sharing its live location for right now. */
export function sharingOrders(role: 'customer' | 'owner', orders: OrderRow[] | undefined) {
  return (orders ?? []).filter((o) =>
    role === 'customer'
      ? o.fulfilment !== 'delivery' && o.customer_sharing && ACTIVE.includes(o.status)
      : o.fulfilment === 'delivery' && o.status === 'ready',
  );
}

/**
 * While the app is open, sends this phone's position every few seconds for the given orders:
 * the customer walking to the shop (when they turned sharing on), or the shop out on a delivery.
 * Stops by itself when the order is finished.
 */
export function useLiveShare(role: 'customer' | 'owner', orders: OrderRow[] | undefined) {
  const ids = sharingOrders(role, orders).map((o) => o.id);
  const key = ids.join(',');

  useEffect(() => {
    if (!key) return;
    const targets = key.split(',');
    let stopped = false;
    let sub: Location.LocationSubscription | null = null;
    let last = 0;
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted || stopped) return;
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 8 }, (pos) => {
          const now = Date.now();
          if (now - last < 4000) return;
          last = now;
          const p = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy ?? undefined };
          for (const id of targets) sendLocation(role, id, p).catch(() => {});
        });
        if (stopped) sub.remove();
      } catch {
        // location off — the map just shows the last known spot
      }
    })();
    return () => {
      stopped = true;
      sub?.remove();
    };
  }, [key, role]);

  return ids.length > 0;
}
