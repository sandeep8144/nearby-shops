import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Which phone app this is: the separate "Nearby Shops Admin" app (built with APP_VARIANT=admin)
 * or the normal shop owner / customer app. The website contains both.
 */
export const IS_ADMIN_APP = Constants.expoConfig?.extra?.appVariant === 'admin';

/** Admin screens are available on the website and in the admin app — not in the public phone app. */
export const ADMIN_ALLOWED = Platform.OS === 'web' || IS_ADMIN_APP;
