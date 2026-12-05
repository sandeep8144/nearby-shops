// Adds build-time settings on top of app.json.
//
// APP_VARIANT=admin builds the separate "Nearby Shops Admin" app (own package, indigo icon, opens
// straight into the admin console). Without it you get the normal shop owner / customer app.
//
// Maps use free OpenStreetMap tiles (src/components/map) — no Google Maps key or billing needed.
const IS_ADMIN = process.env.APP_VARIANT === 'admin';
const ADMIN_BG = '#1E1B4B';

function adminPlugins(plugins) {
  return plugins.map((p) => {
    const [name, opts] = Array.isArray(p) ? p : [p];
    if (name === 'expo-splash-screen') return [name, { ...opts, image: './assets/admin/splash-icon.png', backgroundColor: ADMIN_BG }];
    if (name === 'expo-notifications') return [name, { ...opts, color: '#4F46E5' }];
    return p;
  });
}

module.exports = ({ config }) => {
  let plugins = [...(config.plugins ?? [])];
  let out = { ...config };

  if (IS_ADMIN) {
    plugins = adminPlugins(plugins);
    out = {
      ...out,
      name: 'Nearby Shops Admin',
      scheme: 'nearbyshopsadmin',
      icon: './assets/admin/icon.png',
      android: {
        ...config.android,
        package: `${config.android.package}.admin`,
        adaptiveIcon: {
          ...config.android.adaptiveIcon,
          backgroundColor: ADMIN_BG,
          foregroundImage: './assets/admin/android-icon-foreground.png',
          backgroundImage: './assets/admin/android-icon-background.png',
          monochromeImage: './assets/admin/android-icon-monochrome.png',
        },
      },
    };
  }

  return {
    ...out,
    plugins,
    extra: { ...(config.extra ?? {}), appVariant: IS_ADMIN ? 'admin' : 'main' },
  };
};
