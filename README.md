# ConsoleVault

ConsoleVault is a student marketplace for games, pre-owned hardware, accessories and hourly console rentals. Prices are in Indian rupees. Checkout simulates payment and delivery. Accounts, demo orders, cart changes, listings, rental requests, history and support messages use Node and MySQL 8. See [MySQL setup and Workbench](docs/MYSQL.md).

## Run locally

MySQL Workbench connects to a database. The local connection on this computer is separate from the public Vercel website. For production, see [Vercel and hosted MySQL](docs/VERCEL.md).

Run these commands from the folder containing package.json with Node 24.7 or newer. The project was tested with Node 24.13.0. The Windows setup command uses MySQL Server 8.0 binaries to create an isolated instance on port 3307. If you have a configured server, follow the [existing instance instructions](docs/MYSQL.md) instead of running the local initializer.

```sh
npm ci
npm run db:local
npm run dev
```

Open the loopback URL printed by Vite. Use the same hostname and port throughout a sign-in flow. Vite serves the React UI and the API in development. The local setup starts its own MySQL process automatically when needed.

1. Open **Sign in → Create account** and submit a name and email.
2. With SMTP unset, open the verification URL printed in the server terminal. Only local development uses this mail preview. Choose a new password to complete sign-up.
3. Try checkout with sample details. The order appears in **My orders**. Password resets use the same link delivery method.
4. Open **Contact us** to submit a support message. Run `npm run inbox` on the server to read the private MySQL inbox. The form does not forward messages to the example contact address.

The original site used browser records as accounts. On first load the app removes the old plaintext password and session keys. Create a verified account to continue. The app leaves old local order data untouched and never imports it because it has no reliable ownership information. Old cart and saved items are matched to current catalog entries on load. Guest carts merge into an account at sign-in. Signed-in users can view their own orders, cart changes, listing history, rentals and requests under My account. Use sample information for listings and bookings.

## Razorpay Test Mode

Generate **Test Mode** credentials in the [Razorpay dashboard](https://dashboard.razorpay.com/). Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in the local ignored `.env` or the Vercel project's server environment. Restart the local server or redeploy Vercel after changing keys. Never prefix these settings with `VITE_`. The gateway accepts only IDs starting with `rzp_test_`. Without test credentials the checkout still supports saving orders without payment.

Sign in, add a product, and choose **Razorpay · Test Mode** at checkout. Review the order and use [Razorpay's test payment details](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) in the hosted window. Do not enter real payment information. Enable automatic capture in the test account. The store saves an order only after checking the payment signature, amount, currency and capture status. A successful test updates the store's stock and cart. No money moves or delivery is arranged.

## Sign in or sign up with Google

Both [Sign in](http://127.0.0.1:5173/login) and [Sign up](http://127.0.0.1:5173/signup) offer Google access. Email remains available without Google credentials. Follow the [Google setup guide](docs/GOOGLE.md) to connect a Web application client.

## Build and serve

```sh
npm run build
npm start
```

Open [the local production preview](http://127.0.0.1:4173). The Node server serves the compiled app, API, per-route metadata, robots file and sitemap. Keep the server code, dependencies and shared source modules with the build. Uploading dist alone leaves the API unavailable. The server listens on loopback and expects a site at the domain root. Old bookmarks such as `/#/games?category=rpg` still work.

The managed installer creates .env. Use .env.example as a reference when configuring another server. Keep secrets outside source control. Only configure providers you intend to use.

| Variable | Use |
| --- | --- |
| APP_ORIGIN | Exact public HTTPS origin with no trailing slash. For a public deployment use a TLS reverse proxy that redirects HTTP to HTTPS and preserves the original Host header. |
| PORT | Loopback production port, default 4173. |
| MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD, MYSQL_SSL_CA | Private database connection settings. See [MySQL](docs/MYSQL.md) for access, migration, tests and backups. |
| SMTP_HOST, SMTP_PORT, MAIL_FROM | Verification and recovery mail delivery. Port 465 uses TLS at connection time. Other ports require STARTTLS. Public instances reject mail requests without a delivery configuration. |
| SMTP_USER, SMTP_PASS | SMTP credentials when required. |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | Connect both Google buttons using a Web application client. The server can also read the downloaded client file from .data/google-client.json. See [Google setup](docs/GOOGLE.md). |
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

The browser tests also use the installed Google Chrome browser. Each suite starts its own loopback server with a temporary MySQL schema and a test mailbox. No email provider or real customer data is needed. The same tests can be run by project with `npm run test:browser -- --project=Chrome`.

## Project guide

- [Audit with original file and line references](docs/AUDIT.md)
- [Changes, design system and manual QA](docs/UPGRADE.md)
- [Theme variables and shared components](src/styles/system.css) and [store layouts](src/styles/store.css)
- [Standalone login](src/components/AccessFrame.jsx), [access styles](src/styles/access.css), [product pages](src/pages/Product.jsx), [listing layouts](src/styles/detail.css) and [motion](src/styles/motion.css)
- [Routes](src/App.jsx), [catalog](src/data/catalog.js), [cart](src/store/cartSlice.js), [account state](src/context/AuthContext.jsx)
- [API](server/api.js), [schema](server/schema.sql), [database connection](server/database.js), [inventory](server/inventory.js), [production server](server/index.js), [mail](server/mail.js)
- [Server tests](tests/api.test.js), [inventory checks](tests/details.test.js) and [browser tests](tests/store.spec.js)

Each product opens at `/product/:id`. Add new IDs to [catalog.js](src/data/catalog.js), include a matching entry in [details.js](src/data/details.js) and artwork in public/products, then run `npm run db:seed`. MySQL supplies prices and availability for those IDs. See [stock adjustments and order activity](docs/MYSQL.md#catalog-and-stock). Resale and rental links use `/sell/:id` and `/rentals/:id`. Signed-in listings follow your account. Guest listings are visible only in the browser where you saved them.

Page navigation, product shelves, forms and dialogs use smooth scrolling. Long pages include a [Back to top control](src/components/PageScroll.jsx). [Mouse wheel scrolling](src/utils/wheelScroll.js) carries speed between steps and stops when direction changes. Search results and drawers scroll independently. Touch gestures, precision scrolling, keyboard input and zoom use browser controls. Reduced motion disables easing.

Keep [the wallpaper](artwork/consolePh.jpg), [the wordmark](artwork/logo.png) and [the login animation](artwork/sign-in.webp) in place for Vite. The original GIF remains in artwork for reference. Run `node scripts/images.js` only to regenerate the catalog WebPs from their original remote URLs.
