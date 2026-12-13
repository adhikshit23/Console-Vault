# ConsoleVault MySQL

## Open the database on this computer

ConsoleVault runs on its own MySQL 8.0 instance. The existing Windows MySQL service on port 3306 is separate.

1. Open MySQL Workbench and select **+** beside MySQL Connections.
2. Choose **Standard TCP/IP**. Use the connection details below.
3. Set **SSL** to **Verify CA** and choose the file `.data/mysql/data/ca.pem` in this project. Retrieve the password from the local `.env` file. Keep it private.
4. Select **Test Connection** and open the connection. Refresh the **Schemas** panel and expand **consolevault → Tables**.

| Setting | Value |
| --- | --- |
| Connection name | ConsoleVault |
| Hostname | 127.0.0.1 |
| Port | 3307 |
| Username | cv_app |
| Password | MYSQL_PASSWORD in .env |
| Default schema | consolevault |

Run `npm run db:check` to print the installed MySQL version and row counts without displaying private account details. The app account can read and change rows only in the project schema. Keep the local .env files, .data/mysql directory, and backups out of source control and shared folders.

## What gets stored

| Tables | Contents |
| --- | --- |
| users | Verified accounts, display names, password hashes, optional Google identifiers and cart revisions |
| sessions, links, limits | Session and email link digests, expiration times and rate limits |
| categories, products | Six categories, names, active flags and current prices for the 26 storefront products |
| inventory, inventory_movements | Stock on hand plus opening amounts, sales and manual adjustments with resulting balances |
| orders, order_items | Purchases and their item names, prices and quantities at checkout |
| order_events | Order placement and the simulated payment or cash-on-delivery choice, shown under Order activity |
| cart_items, cart_history | Current shopping cart and saved products, plus ordered snapshots of each change |
| sale_listings, rental_listings | Individual sale and rental listings, rates, conditions, deposits and current state |
| listing_history | Snapshots of creations, edits, sales and removals |
| rental_requests | Requested date, duration, controllers, price, deposit and status, including requests for sample consoles |
| messages | Support inbox |

All money fields are whole rupees. Event timestamps are Unix milliseconds. Rental dates use calendar dates. Use the following read-only examples in Workbench.

```sql
USE consolevault;

SELECT id, name FROM users;

SELECT p.id,p.title,c.name AS category,p.price,p.active,i.available
FROM products p JOIN categories c ON c.id=p.category_id
JOIN inventory i ON i.product_id=p.id
ORDER BY c.name,p.title;

SELECT product_id, reason, delta, balance, order_id, FROM_UNIXTIME(created / 1000) AS changed_at
FROM inventory_movements ORDER BY id DESC;

SELECT order_id, event, FROM_UNIXTIME(created / 1000) AS recorded_at
FROM order_events ORDER BY id DESC;

SELECT o.id, o.user_id, FROM_UNIXTIME(o.created / 1000) AS ordered_at,
       i.title, i.qty, i.price, o.total, o.status
FROM orders o JOIN order_items i ON i.order_id = o.id
ORDER BY o.created DESC, i.position_no;

SELECT user_id, revision, action, snapshot FROM cart_history ORDER BY id DESC;
SELECT user_id, console_name, city, hourly_rate, status FROM rental_listings;
SELECT user_id, kind, action, snapshot FROM listing_history ORDER BY id DESC;
SELECT user_id, console_name, renter_date, hours, total, deposit, status
FROM rental_requests ORDER BY created DESC;
```

Sign in before using Sell or Rentals to save activity across devices. The account page links to **My orders**, **Cart history**, **Listing history**, **Listed rentals** and **My requests**. Listings remain private to their owner in this demo. Guests can still try the store locally. The guest cart and saved items merge into the account at sign-in. Existing guest listings and requests stay in their original browser because they have no verified owner. Built-in samples stay in the catalog. Removing a listing preserves its history. Deleting an account cascades to its activity, orders, cart and listings. Support messages remain separate.

## Catalog and stock

The initial demo quantity is 99 per product, matching the largest allowed cart quantity. This is a sample value. The opening balance represents stock on hand when tracking starts. Older orders keep their saved prices and have a single recorded event. They do not reduce this opening balance. The database stores no card numbers, bank credentials or checkout addresses.

Use `npm run db:stock -- 976 5` to add five units to product 976 or `npm run db:stock -- 976 -2` to subtract two. These examples change the database. The command records the change and rejects negative balances. Editing the inventory table directly bypasses this history. Product prices can be edited in the products table. Set active to 0 to stop purchases while leaving the product page available.

The store refreshes prices and availability when opening a product, starting checkout or returning to the tab. Carts do not reserve units. Checkout locks the requested rows in a consistent order and checks the displayed total against the database. A successful checkout updates the order, stock, activity and cart in one transaction. A shortage or changed total leaves the cart intact. Account deletion removes order events and unlinks the order from the stock ledger. It does not restock sold units.

## Local commands

Run commands alongside package.json. The local setup is already initialized on this computer.

| Command | Purpose |
| --- | --- |
| `npm run db:local` | Initialize a new project instance, or reapply the idempotent [schema](../server/schema.sql) to the managed instance |
| `npm run db:seed` | Fill missing catalog and opening inventory rows without overwriting existing quantities or prices |
| `npm run db:stock -- PRODUCT_ID SIGNED_QUANTITY` | Adjust stock with a history entry |
| `npm run db:start` | Start the managed instance after a restart |
| `npm run db:stop` | Gracefully stop only the managed instance after stopping the app and tests |
| `npm run db:check` | Check table counts, catalog coverage and stock balances against the movement history |
| `npm run dev` | Start local development, automatically starting managed MySQL when necessary |
| `npm run build` then `npm start` | Build and serve the local app with MySQL |
| `npm test` and `npm run test:browser` | Run against isolated, randomly named MySQL test schemas |

On a new Windows machine install MySQL Server 8 with its command-line client and run `npm ci` and `npm run db:local`. The installer looks under C:/Program Files/MySQL/MySQL Server 8.0/bin. Set MYSQL_BIN to another binary directory if necessary. It requires an unused port 3307 and creates .env, .env.test and .data/mysql. It will not overwrite existing configuration or initialize an existing MySQL data directory. It uses a local background process and does not register a Windows service. Keep the entire .data/mysql directory intact. Use Workbench Data Export for backups of the consolevault schema before moving the project.

## Bring your own MySQL 8 server

For a new database on a hosting provider, [ConsoleVault-setup.sql](ConsoleVault-setup.sql) combines the schema and the public starter catalog in one Workbench script. See [Vercel deployment](VERCEL.md) for the connection settings. Regenerate the file with `npm run db:workbench` after changing the schema or catalog.

For an existing database, apply [the listing photos migration](../server/migrations/004-listing-photos.sql) before deploying galleries. Old sale image links still work. Photos uploaded from a device are stored as compressed JPEGs and served only to the listing owner.

For existing installations, run [the Google signup migration](../server/migrations/003-google-signups.sql) before deploying the 13+ signup rule. It adds a table for short-lived Google registrations.

Check for a dob column in users and links. If both are missing, run [the date of birth migration](../server/migrations/002-profile-dob.sql) once before deploying. Old ages cannot determine birth dates. The new app ignores legacy age columns and asks for the date on sign-in. Run `npm run db:seed` once after the tables and application credentials are in place. The managed Windows command `npm run db:local` includes both steps.

For another development or hosted instance, create an empty schema and apply [server/schema.sql](../server/schema.sql) as its administrator. Use a dedicated application login with SELECT, INSERT, UPDATE and DELETE privileges on that schema. Supply MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD and MYSQL_SSL_CA via the environment or .env. Set MYSQL_SSL_CA to the path of the issuing CA certificate and use a matching DNS name for a remote service. Leave CV_LOCAL_MYSQL unset. Never use a VITE_ prefix for these values.

Provision a separate test login only on a development database server. Grant privileges on schemas matching the escaped pattern `cvtest\\_%` only. Supply MYSQL_TEST_HOST, MYSQL_TEST_PORT, MYSQL_TEST_USER, MYSQL_TEST_PASSWORD and MYSQL_TEST_SSL_CA in .env.test. Tests create a random schema for each suite and remove it on completion.

## Optional SQLite import

Stop the earlier app, back up the source and use an empty target database. Run `npm run db:import` to read .data/store.sqlite, or pass a source path after `--`. The importer copies verified users with existing hashes, orders and contact messages in one transaction. It leaves the SQLite file intact. Existing account, order or message rows in the target cancel the import. Users sign in again and need fresh links for any pending password resets. Browser-only accounts and orders lack verified ownership and are excluded.
