// Sends the current app code to every installed phone (both apps) with EAS Update.
// Phones download it silently in the background and switch to it the next time the app opens.
//
//   npm run app:update -- "What changed"
//
// Only for screen / code changes. Changes to the installed app itself (new native module,
// permission, icon, app name, app.json plugins) need a new APK — bump "version" in app.json first.
const { execSync } = require('node:child_process');

const message = process.argv.slice(2).join(' ') || 'App update';
const API = 'https://nearby-shops.onrender.com'; // same as eas.json build profiles

const apps = [
  { name: 'Nearby Shops', channel: 'main', env: {} },
  { name: 'Nearby Shops Admin', channel: 'admin', env: { APP_VARIANT: 'admin' } },
];

for (const app of apps) {
  console.log(`\n▶ Publishing to ${app.name} (channel "${app.channel}")…`);
  execSync(
    `npx eas-cli@latest update --channel ${app.channel} --platform android --environment preview ` +
      `--input-dir dist-update --non-interactive --message ${JSON.stringify(message)}`,
    { stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_API_URL: API, ...app.env } },
  );
}
console.log('\n✔ Done. Phones pick it up on their next app open (and use it from the open after that).');
