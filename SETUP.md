# Running Nearby Shops

The project has two parts:

| Part | Folder | What it does |
|---|---|---|
| **API server** | `server/` | Node.js + Express on **port 5050**. Talks to PostgreSQL and stores photos. |
| **Mobile app** | project root | Expo app. Talks only to the API, never to the database directly. |

Database: **PostgreSQL**, database **`nearby_shops`**, UTF-8 so Odia, Hindi and other scripts store correctly.
The connection settings are in `server/.env`, which is git-ignored.

## First-time setup (already done on this computer)

```powershell
cd C:\Project\nearby-shops\server
npm install
npm run db:setup        # creates the nearby_shops database (UTF-8) and its tables
npm run seed:catalog    # loads 56 common products with free-licensed photos
```

`npm run seed:catalog` can be run again at any time. It keeps photos it already downloaded; add `-- --force` to download them again.
To add catalogue items, edit `DICTIONARY` in `src/lib/catalog.ts` and run it again.

## Admin portal (only for you)

The admin portal is not linked anywhere in the app. Shop owners and customers can't see it,
and their logins are refused there.

1. Create your admin account once. You'll be asked for an email, name and password; the password is stored encrypted:

   ```powershell
   cd C:\Project\nearby-shops\server
   npm run admin:create
   ```

2. Open **http://localhost:5050/admin** (production build) or press `w` in Expo and go to `/admin`.
   On a phone, open `nearbyshops://admin`.

What you get:
- **Overview:** totals, open shops, sales, average rating, active devices, a 14-day orders chart, top shops, latest orders.
- **Shops:** every shop with owner email, products, orders, sales and rating. Open one for its full product list, orders, ratings both ways and devices, and to **block or unblock** it.
- **Customers:** name, mobile, email, orders, amount spent, rating from shops, last seen. **Block or unblock** from the detail page.
- **Orders:** every order, with search and status filter.
- **More:** all products, all ratings, and every signed-in **device** (model, OS, app version, IP address, last seen), with a **Sign out device** button.

Blocking an account signs it out on every device, hides the shop from customers, and stops it logging in.

## Logins and devices

- Owners register with email and password. Customers register with mobile number and password, plus an optional email.
- At every sign-in the app sends the phone's model, OS and app version, and the server records the IP address.
- After that the app opens straight into the right portal (shop or customer) with no language or login screen,
  until the person taps **Logout**, which also ends that device's session on the server.

## Order alerts

While the app is open or in the background, orders refresh every 15 seconds. Customers get a notification and an
in-app banner when the shop **accepts** or marks the order **ready**. Owners get one for each **new order**.
These are local notifications, so they work in Expo Go. Alerts while the app is fully closed need remote push
notifications and a development build (`eas build --profile development`).

## Every day: two terminals

**Terminal 1: API**

```powershell
cd C:\Project\nearby-shops\server
npm run dev
```

It prints the address the phone will use, e.g. `phone: http://192.168.1.10:5050`.

**Terminal 2: app**

```powershell
cd C:\Project\nearby-shops
npx expo start
```

Scan the QR code with Expo Go. The app finds the API automatically on the same computer, so no `.env` is needed in development.

### Fast web app (no 10-second wait)

`npx expo start` is the **development** bundler: on the first visit it compiles about 1,500 files,
which takes roughly 10 seconds (longer with `--clear`). For an instant-loading web app, use the
production build, served by the API server:

```powershell
cd C:\Project\nearby-shops
npm run web:build                 # about 1 minute; run again after changing app code
cd server
npm run dev                       # serves the web app and the API on port 5050
```

Then open **http://localhost:5050** (or `http://<PC-IP>:5050` on a phone browser). The page loads in
well under a second, and repeat visits come from the browser cache.

The app also keeps the last-loaded data (shop, products, orders, nearby shops, your last location)
on the device, so screens fill in instantly on launch, even offline, while fresh data loads.

Development tips: avoid `--clear` unless something is broken, since it throws away the bundler cache.
After the first load, later reloads in Expo Go and the browser take about a second.

### Phone can't connect ("Cannot reach the server")

- Phone and PC must be on the **same Wi-Fi**.
- Windows Firewall must allow port 5050. Run this once in an **Administrator** PowerShell:

  ```powershell
  New-NetFirewallRule -DisplayName "Nearby Shops API 5050" -Direction Inbound -Protocol TCP -LocalPort 5050 -Action Allow -Profile Private
  ```

- Check from the phone's browser: `http://<PC-IP>:5050/health` should show `{"ok":true}`.

## API overview

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/register` | new owner: account + shop in one step |
| POST | `/api/auth/login` | owner |
| GET | `/api/auth/me` | owner |
| GET / PATCH | `/api/me/shop` | owner (open/close, details, photo, location) |
| GET / POST | `/api/me/products` | owner |
| PATCH / DELETE | `/api/me/products/:id` | owner |
| POST | `/api/me/uploads?kind=product\|shop` | owner (JPEG/PNG/WebP, max 5 MB) |
| GET | `/api/me/orders` | owner: orders for their shop |
| PATCH | `/api/me/orders/:id` | owner: accept / reject / ready / completed |
| GET | `/api/catalog` | public |
| GET | `/api/shops/nearby?lat=&lng=&radius=1000&q=&cats=` | public: shops in range, open first; `q` searches shop names and product names in any language |
| GET | `/api/shops/:id` | public |
| GET | `/api/shops/:id/products` | public (in stock and not expired only) |
| POST | `/api/customer/session` | customer: name + mobile → login token |
| GET / PATCH | `/api/customer/me` | customer |
| GET / POST | `/api/customer/orders` | customer: pickup orders (prices are calculated by the server) |
| POST | `/api/customer/orders/:id/cancel` | customer (pending orders only) |

**Login:** an owner registers once. The app keeps a 180-day login token in the phone's secure keychain,
so every launch opens straight to the dashboard, even offline. Signing out happens only from **Shop settings → Logout**.

**Before going live:** put the API behind **HTTPS** (Android release builds block plain `http://`),
set `EXPO_PUBLIC_API_URL` to that address, and use a strong `DB_PASSWORD` and `JWT_SECRET`.
