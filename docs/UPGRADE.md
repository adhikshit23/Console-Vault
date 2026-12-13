# ConsoleVault upgrade and handoff

## 1. Audit and repairs

The [audit table](AUDIT.md) records the original paths, line ranges, failure modes and corrections. The main problems involved plaintext browser credentials, shared orders, client-controlled prices and receipts, unsafe rental rendering, dead FAQ and listing links, a contact form that dropped messages, conflicting styles and an oversized initial bundle.

The old Xbox Series X thumbnail in data/catalog.js line 23 showed a controller. The PS4 Pro thumbnail at line 22 duplicated the Slim art in content/home.html lines 219 and 233. The new cards use local console illustrations. See [artwork and provenance](ARTWORK.md).

During browser testing, direct cart navigation failed to open its drawer, sign-out competed with the protected-route redirect, Escape first cleared search on some engines, and the hero button’s accessible name differed from the visible label. The route, session guard, dialog keyboard handler and label now have regression checks. A separate check covers page metadata in the production HTML before JavaScript runs.

## 2. Features and decisions

The [MySQL guide](MYSQL.md) documents the current database, Workbench access, migration and account history.

| Area | User benefit and implementation |
| --- | --- |
| Account page | The dedicated /login and /signup pages bring back the original logo, animated console, introduction, marketplace information, FAQ and support contacts. The form sits alongside the introduction on large displays. Get Started moves focus to the first field. |
| Item details | Product names and images open a dedicated page with art, price, description, key facts, an image viewer, save and cart controls and related products. Rental pages show the rate, minimum cost, deposit and booking action. Resale pages reflect the listing status and let the owner edit active listings. |
| Motion | CSS animates page introductions, cards, drawers, tabs, imagery, cart counts, saves and FAQ answers. Smooth scrolling covers navigation, forms, shelves, drawers and the Back to top control. Reduced motion disables scroll easing and transitions and starts the account page with a static background. |
| Identity | Signup sends a one-time link before setting a password. Reset uses a separate link type. Links expire in 30 minutes. Password fields support reveal, confirmation and strength checks. The verified email identifies the account. The display name is editable. Password change and deletion require reauthentication. |
| Sessions | Node checks the account on every protected API request. Opaque session cookies use HttpOnly and SameSite=Lax, with Secure and the host prefix on a public HTTPS origin. Sessions expire after seven days. The browser rechecks on focus. Changing or resetting the password revokes old sessions. |
| Credential handling | The server uses salted Argon2id, stores digests of link and session tokens, enforces request size and origin checks, and rate-limits attempts in MySQL. Implementation references include [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). |
| Optional integrations | Nodemailer supports SMTP delivery. Local development can print links to the terminal. [Google sign-in and sign-up](GOOGLE.md) use server-side code exchange, state and PKCE. Both tabs offer email access if the Google client is unavailable. |
| Shopping | MySQL supplies store prices and stock. Checkout checks inventory and records stock changes, order activity and cart history together. Saved items and undo make accidental removals reversible. Orders and confirmation are account-specific. The optional map waits for user action and a second confirmation before changing the address. |
| Marketplace | Sell includes category estimates, sample market prices, image fallback, edit, mark sold and delete. Rentals support city and type filters, list and browse links, price calculations, deposits and account history. New requests omit phone values from persistent records. |
| Navigation | Active links, a genre dropdown, mobile menu and footer lead to the catalog, rentals, selling, support and account pages. Search opens from the header or Ctrl/Cmd + K. Old hash bookmarks convert to clean paths. Direct visits to unknown paths return a 404 in the production server. |
| Help | Contact stores validated messages and returns a reference. The FAQ, About, shipping, wallet, trade-in, support, team, privacy and terms pages explain the project. The original refund policy remains a labeled sample. |
| Accessibility | Semantic headings, labeled forms, keyboard focus, skip navigation, dialogs, live feedback, empty states, skeletons, reduced motion and opaque glass fallbacks support more devices. The hero carousel advances only on demand. |
| Preferences | The banner lets visitors choose whether to persist the theme. Essential sign-in, cart, listing and consent storage are explained under Privacy. Cookie settings remain accessible in the footer. No analytics scripts were added. |
| Delivery | Local fonts, WebP thumbnails, a scalable icon, deferred product images, split page bundles and an on-demand map reduce startup work. The production server supplies page titles, descriptions, Open Graph tags, robots directives and a public sitemap. |

The project remains a demo. Third-party advertisements and sample customer testimonials were replaced with catalog-based promotions. No real payments, deliveries, support replies or owner notifications are automated. No unverified legacy account or order was assigned to a new user. Sign up again to use the server-backed profile. See [setup and migration notes](../README.md).

## 3. Design system

The source of truth is [system.css](../src/styles/system.css). [store.css](../src/styles/store.css) defines the navigation, hero, carousels, cards and responsive breakpoints. The original near-black base and blue accents remain. Light mode changes the neutral surfaces while preserving the blue identity.

| Tokens | Purpose |
| --- | --- |
| --canvas, --ink, --muted | Dark base #070d19, text #f5f8ff and secondary #c1cfe4. Light mode uses #edf4ff, #081932 and #334866. |
| --blue, --deep, --cyan, --link | Core accents #3b82f6, #2563eb, #58b8d7 and theme-specific link color. |
| --film, --surface, --raised, --header | Translucent panel, solid fallback, overlay and navigation backgrounds. |
| --control, --hover, --field, --line, --edge, --shine | Interactive states, form fill, light borders and inset highlights. |
| --veil | Light mode tint for the original consolePh.jpg wallpaper. Dark mode keeps the photo visible through transparent blue gradients. |
| --glaze, --gloss, --rim, --lens | Panel reflections, control highlights, inner edge lighting and button depth. Hover reflections respect reduced motion. |
| --blur, --blur-heavy, --frost | Panels use 22 px blur, headers and dialogs use 38 px and controls use 20 px, all with 150% saturation. The first hero slide uses 3 px so the console silhouette stays visible. |
| --sm, --radius, --lg, --pill | 16 px controls, 22 px panels, 28 px hero and fully rounded actions. |
| --space, --pad, --gap, --gutter | 8 px base spacing with fluid panel, grid and page spacing. |
| --bloom, --haze, --shadow, --ease | Blue background lighting, layered shadows and a 240 ms interaction curve. |

## 4. Complete code

The project contains the updated files directly. Use the whole project folder so the shared catalog, backend and public assets travel together. [README](../README.md) links the entry points and lists the commands. The lockfile pins installed versions. The example environment file contains no credentials.

## MySQL verification on 13 December 2026

- The production build and all 10 Node tests passed. The tests covered cart revision conflicts, ownership checks, server pricing, order lines, history after removal, and account deletion using isolated MySQL schemas.
- All 26 browser tests passed across Chrome, Firefox and WebKit. Each engine checked cart, listing, rental and request history after signing out, clearing local storage and signing back in.
- The project instance restarted on 127.0.0.1 port 3307. All 13 tables were present, and the running Vite session API reconnected. The existing service on port 3306 stayed up. The earlier SQLite file contained no accounts, orders or messages.

## Storefront verification on 12 December 2026, before the MySQL upgrade

- The production build completed. The initial JavaScript bundle went from 557.87 kB to 251.18 kB, or from 158.80 kB to 83.66 kB when gzipped. Leaflet and the product descriptions load separately. The original 178.63 kB console wallpaper and its bundled copy have matching SHA-256 hashes.
- npm audit reported zero known vulnerabilities after the upgrade. Node reported its experimental SQLite warning.
- Eight Node tests passed, covering authentication, simultaneous link use, cookie handling, account isolation, server prices, contact persistence, throttling, cart recovery, a stubbed Google exchange, product descriptions and sitemap coverage.
- All 23 Playwright tests passed. Seven scenarios ran on each of Chrome, Firefox and WebKit. Chrome also ran an accessibility scan and opened all 26 product pages to verify their images, descriptions, details and cart controls. The route checks covered widths of 320, 390, 768, 1100 and 1440 CSS pixels.
- Visual review included the home page, catalog, sign-in, rentals, resale listings and item detail pages. With motion enabled at 390 and 1440 pixels, additional checks verified image clicks, zoom, Get Started focus and switching to reduced motion.
- The axe checks on Home, Games, Rentals, Sell, Login, Contact, FAQ and sample product, rental and resale pages reported no violations in the selected WCAG A and AA rules across both themes. Automated checks do not establish full accessibility conformance.
- The development server returned the session API, app entry point, stylesheet, deep link, robots file and sitemap. The browser tests used the built server, memory-only SQLite and a test mailbox. Real Safari devices, live SMTP and Google accounts, the production proxy and external map services remain manual checks.

## 5. Manual release checklist

- [ ] Compare the description, price, image, model, game edition and compatibility of every item with actual inventory before using these demo listings for sales.
- [ ] Follow a link from a card, global search, saved items and cart. Open the image viewer, return with Escape, and verify a related item. Check rental requests and resale editing from detail links.
- [ ] Try Get Started, stop and restart the login background, and switch between Login and Sign up. Verify the original support contacts, project details and policy links.

- [ ] Verify mail delivery with the intended SMTP account and a test inbox. Check expiry, reuse, spam filtering, incorrect passwords, account deletion and reset on a second device.
- [ ] If enabling Google, register the exact callback on the deployed domain. Check cancellation, first and returning sign-ins, an existing email and setting a password.
- [ ] Confirm the TLS proxy sends the correct Host, redirects HTTP and preserves cookie flags. With proxy rate limits enabled, verify the proxy overwrites X-Real-IP.
- [ ] Try a real iPhone and iPad in Safari, a keyboard and a screen reader. Test zoom, landscape, reduced motion, dialog focus return, native selects and light/dark contrast over imagery.
- [ ] Check the console wallpaper behind the home carousel, catalog and sign-in form in each theme. Scroll under the floating header, open the cart and verify that the text remains legible.
- [ ] Check the cart, saved items, legacy bookmarks, search keyboard shortcut, pagination, both checkout outcomes and cash on delivery. Verify two accounts cannot read each other’s orders.
- [ ] Test map tiles, click and drag, failed lookups, manual entry and accepting a suggested address. Check the map provider’s requirements before public use.
- [ ] Test sample rental pricing, past dates, invalid numbers, listing edits, broken image URLs, blocked storage and refresh. Guest listings are shared on this browser. Check signed-in listings on a second device.
- [ ] Confirm the server operator can read a test message with npm run inbox. Review contact details, retention, backups and example policy text.
- [ ] Check the public sitemap, sharing previews, icon, sample pricing, stock descriptions and rights to catalog images. Review the generated hero for product accuracy.
