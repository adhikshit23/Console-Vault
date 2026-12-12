# ConsoleVault

ConsoleVault is a student marketplace for games, pre-owned hardware, accessories and hourly console rentals. Prices are in Indian rupees. Checkout simulates payment and delivery. Sell and rental listings stay in the current browser. Accounts, demo orders and support messages use a Node server and SQLite.

## Run locally

Run these commands from the folder containing package.json with Node 24.7 or newer. The project was tested with Node 24.13.0. Node may print an experimental SQLite warning.

```sh
npm ci
npm run dev
```

Open the loopback URL printed by Vite. Use the same hostname and port throughout a sign-in flow. Vite serves the React UI and the API in development. No separate database process is needed.

1. Open **Sign in → Create account** and submit a name and email.
2. With SMTP unset, open the verification URL printed in the server terminal. Only local development uses this mail preview. Choose a new password to complete sign-up.
3. Try checkout with sample details. The order appears in **My orders**. Password resets use the same link delivery method.
4. Open **Contact us** to submit a support message. Run `npm run inbox` on the server to read the private SQLite inbox. The form does not forward messages to the example contact address.

The original site used browser records as accounts. On first load the app removes the old plaintext password and session keys. Create a verified account to continue. The app leaves old local order data untouched and never imports it because it has no reliable ownership information. Old cart and saved items are matched to current catalog entries on load. Browser storage is shared across accounts on the same device. Use sample information for listings and bookings.

## Build and serve

```sh
npm run build
npm start
```

Open [the local production preview](http://127.0.0.1:4173). The Node server serves the compiled app, API, per-route metadata, robots file and sitemap. Keep the server code, dependencies and shared source modules with the build. Uploading dist alone leaves the API unavailable. The server listens on loopback and expects a site at the domain root. Old bookmarks such as `/#/games?category=rpg` still work.

Copy .env.example to .env for configuration. Keep secrets outside source control. Only configure providers you intend to use.

| Variable | Use |
| --- | --- |
| APP_ORIGIN | Exact public HTTPS origin with no trailing slash. For a public deployment use a TLS reverse proxy that redirects HTTP to HTTPS and preserves the original Host header. |
| PORT | Loopback production port, default 4173. |
| DATABASE_FILE | Persistent SQLite path, default .data/store.sqlite. Keep the directory private, writable and backed up. Development reads this override from the process environment. |
| SMTP_HOST, SMTP_PORT, MAIL_FROM | Verification and recovery mail delivery. Port 465 uses TLS at connection time. Other ports require STARTTLS. Public instances reject mail requests without a delivery configuration. |
| SMTP_USER, SMTP_PASS | SMTP credentials when required. |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | Enables the Google button when both exist. Register the exact callback `https://your-host/api/google/callback` with the provider. The callback exchanges the code server-side. A matching password account isn't automatically linked. Google-only users can set a password by email to enable sensitive actions. |
| TRUST_PROXY | Leave unset by default. Set to 1 only behind a single local reverse proxy that overwrites X-Real-IP with the peer address. Otherwise the IP limits apply to the proxy as a whole. |

Do not expose the Vite development server or terminal mail links publicly. Configure SMTP, review the sample policies and contact details, and verify artwork permissions before any public launch. This project has no live payment processor, shipping integration or real rental bookings.

## Verification

```sh
npm test
npm run build
npx playwright install firefox webkit
npm run test:browser
npm audit
```

The browser tests also use the installed Google Chrome browser. Each suite starts its own loopback server with an in-memory database and a test mailbox. No email provider or real customer data is needed. The same tests can be run by project with `npm run test:browser -- --project=Chrome`.

## Project guide

- [Audit with original file and line references](docs/AUDIT.md)
- [Changes, design system and manual QA](docs/UPGRADE.md)
- [Theme variables and shared components](src/styles/system.css) and [store layouts](src/styles/store.css)
- [Standalone login](src/components/AccessFrame.jsx), [access styles](src/styles/access.css), [product pages](src/pages/Product.jsx), [listing layouts](src/styles/detail.css) and [motion](src/styles/motion.css)
- [Routes](src/App.jsx), [catalog](src/data/catalog.js), [cart](src/store/cartSlice.js), [account state](src/context/AuthContext.jsx)
- [API](server/api.js), [schema](server/database.js), [production server](server/index.js), [mail](server/mail.js)
- [Server tests](tests/api.test.js), [inventory checks](tests/details.test.js) and [browser tests](tests/store.spec.js)

Each catalog record opens at `/product/:id`. When adding products, include a matching entry in [details.js](src/data/details.js) and its local artwork in public/products. The sitemap and storefront read the catalog directly. Resale and rental links use `/sell/:id` and `/rentals/:id`. Listings you create are visible only in the browser where you saved them.

Keep [the wallpaper](artwork/consolePh.jpg), [the wordmark](artwork/logo.png) and [the login animation](artwork/sign-in.webp) in place for Vite. The original GIF remains in artwork for reference. Run `node scripts/images.js` only to regenerate the catalog WebPs from their original remote URLs.
