import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

let ready: Promise<boolean> | null = null;

/** Sets up local notifications once (Android channel + permission). Not available on web. */
export function setupNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(false);
  if (ready) return ready;
  ready = (async () => {
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      if (Platform.OS === 'android') {
        // Android 13+ only shows the permission prompt once a channel exists.
        await Notifications.setNotificationChannelAsync('orders', {
          name: 'Orders',
          // eslint-disable-next-line import/namespace -- re-exported via `export *`, which the lint rule can't follow
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 200, 250],
          lightColor: '#0B7A5E',
        });
      }
      const current = await Notifications.getPermissionsAsync();
      if (current.granted) return true;
      const asked = await Notifications.requestPermissionsAsync();
      return asked.granted;
    } catch {
      return false;
    }
  })();
  return ready;
}

/** Shows a notification right away (also when the app is in the background). */
export async function notify(title: string, body: string) {
  if (!(await setupNotifications())) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true, ...(Platform.OS === 'android' ? { channelId: 'orders' } : {}) },
      trigger: null,
    });
  } catch {
    // ignore — the in-app banner still shows
  }
}
