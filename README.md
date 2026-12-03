<p align="center"><img src="assets/logo.png" width="96" alt="Nearby Shops logo" /></p>

# Nearby Shops

Find open shops within 1 km, check prices in your own language, and order for pickup.

- **Customers:** see nearby shops (open or closed), search products in 15 languages (Odia, Hindi, Bengali, Tamil,
  Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, English and more), compare prices, order for pickup,
  get a "ready" alert, rate the shop.
- **Shop owners:** register once, open or close the shop with one tap, add products with photos (camera, gallery
  or the built-in catalogue), set prices per kg, g, L, piece and so on, track expiry dates, handle orders, rate customers.
- **Admin:** a hidden portal at `/admin` with every shop, customer, order, product, rating and signed-in device.

| Part | Tech |
|---|---|
| App (Android + web) | Expo SDK 58, React Native, Expo Router, TanStack Query |
| API | Node.js + Express (`server/`) |
| Database | PostgreSQL (photos stored in the database too) |

## Run locally

See **[SETUP.md](SETUP.md)**. In short:

```bash
cd server && npm install && npm run db:setup && npm run dev   # API on :5050
npx expo start                                                # app
```

## Deploy (free)

See **[DEPLOY.md](DEPLOY.md)**: Neon (database) + Render (API and public web URL) + EAS Build (Android APK).
