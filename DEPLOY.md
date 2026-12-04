# Deploying Nearby Shops for free

```
Android app (APK) ─┐
                   ├──► Render (free): API + web app ──► Neon (free): PostgreSQL
Web browser ───────┘    https://nearby-shops.onrender.com
```

Everything below is free and needs no credit card. Do the steps in order.

---

## 1. Database: Neon

1. Sign up at **https://neon.tech** (GitHub login is fine).
2. **Create project**: name `nearby-shops`, Postgres 17 or newer, region **AWS Asia Pacific (Singapore)**.
3. On the project dashboard click **Connect** and copy the **connection string**. It looks like:
   `postgresql://neondb_owner:xxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
   Keep it secret. It's the database password.

You don't need to create tables: the server creates them and loads the product catalogue the first time it starts.

## 2. API + public web URL: Render

1. Sign up at **https://render.com** with your GitHub account and allow it to access the
   `sandeep8144/nearby-shops` repository.
2. **New → Blueprint** → choose the repo. Render reads [`render.yaml`](render.yaml).
3. When asked for **`DATABASE_URL`**, paste the Neon connection string. `JWT_SECRET` is generated automatically.
4. **Apply**. The first build takes about 5–10 minutes (it builds the web app too).
5. When it says **Live**, open your public URL, e.g. **https://nearby-shops.onrender.com**.
   If Render picked a different name (e.g. `nearby-shops-ab12`), note it: you need it in step 5.

Check: `https://<your-url>/health` should show `{"ok":true}`.

### Keep it awake (recommended)

Free Render services sleep after 15 minutes without visitors; the next visit then waits ~30–50 s.
A free pinger keeps it awake (Render's free 750 hours/month covers one service running 24/7):

1. Sign up at **https://cron-job.org** (free).
2. Create a cron job: URL `https://<your-url>/health`, every **10 minutes**.

## 3. Your admin account

Run this once on your PC, using the Neon connection string. It asks for your admin email, name and password:

```powershell
cd C:\Project\nearby-shops\server
$env:DATABASE_URL = "postgresql://...your Neon string..."
node scripts/create-admin.js
Remove-Item Env:DATABASE_URL
```

Then open `https://<your-url>/admin`.

## 4. Expo account (for the Android build)

1. Sign up at **https://expo.dev** (free).
2. In a terminal in the project folder:

   ```powershell
   npx eas-cli@latest login
   npx eas-cli@latest init      # links this project to your Expo account (adds a projectId to app.json)
   ```

## 5. Android app (APK download link)

1. If your Render URL is not `https://nearby-shops.onrender.com`, put the real URL in
   [`eas.json`](eas.json) (both `EXPO_PUBLIC_API_URL` lines).
2. Build:

   ```powershell
   npx eas-cli@latest build --platform android --profile preview
   ```

   The build runs on Expo's servers (free plan; it may wait in a queue first). When it finishes you get a
   **link and QR code**. Open it on any Android phone to download and install the APK. You may need to allow
   "Install unknown apps" for the browser.
3. Share that link with shop owners and customers. Each new build gets a new link; free-plan build artifacts
   stay available for a limited time, so keep the APK if you need it long-term.

### Updating later

- **Code change:** `git push` → Render redeploys the API and web app automatically.
- **New app version:** raise `android.versionCode` in `app.json` (2, 3, …) and run the build command again.

### Google map in the Android app (optional)

Without a key, the Android app's map tab uses the built-in radar view (shops placed by real distance and direction).
To get the full Google map: create a **Maps SDK for Android** key in Google Cloud. Then on
**expo.dev → your project → Environment variables**, add `GOOGLE_MAPS_API_KEY` (visibility: Sensitive, environment: preview)
and run the build command again. [`app.config.js`](app.config.js) switches the Google map on automatically when the key is present.

---

## What's where

| Thing | Where it lives |
|---|---|
| Code | GitHub `sandeep8144/nearby-shops` (private) |
| Database (shops, products, orders, photos, ratings, devices) | Neon |
| API + web app | Render (`render.yaml`) |
| Android builds | expo.dev → your project → Builds |
| Secrets | Render env vars (`DATABASE_URL`, `JWT_SECRET`) and your local `server/.env`, never in git |

## Admin phone app (separate APK)

The admin console is also a separate Android app, **Nearby Shops Admin** (indigo icon, package
`com.sandeep8144.nearbyshops.admin`). It opens straight into the admin sign-in. The public shop/customer
app has no admin screens; on the web, `/admin` still works.

```bash
npx eas-cli@latest build --platform android --profile admin     # admin app
npx eas-cli@latest build --platform android --profile preview   # shop / customer app
```

Share the admin APK link only with your admin team.

## Updating the apps after a change

**Permanent download links** (share these, they always give the newest APK):

- Shop / customer app: https://nearby-shops.onrender.com/download
- Admin app: https://nearby-shops.onrender.com/download/admin

**Screen / code changes** (anything in `src/`): no new APK. Push to GitHub (Render redeploys the server and website), then run

```bash
npm run app:update -- "What changed"
```

Phones download it silently in the background and use it from the next time the app is opened.

**Changes to the installed app itself** (new native module, permission, icon, app name, `app.json` plugins):

1. In `app.json`, raise `version` (e.g. 1.0.0 → 1.1.0) and `android.versionCode`.
2. `npm run app:build` and `npm run app:build:admin`.
3. Put the new APK links and versionCode in `server/releases.json`, push. Installed apps then show
   "New version available → Download", which opens the permanent link.
