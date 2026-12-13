# ConsoleVault on Vercel

## Which site am I using?

| Website | Database | Where to view records |
| --- | --- | --- |
| [Local site](http://127.0.0.1:5173/login) | MySQL on this PC | Workbench → ConsoleVault → Schemas → consolevault |
| [Public site](https://consolevault.vercel.app/login) | Hosted MySQL, once configured | A second Workbench connection to the hosting provider |

For local testing, run `npm run dev` in the folder with package.json. Without SMTP, the verification link appears in that terminal. After verification, refresh the users table in Workbench. A newly created Workbench connection only saves the address and login for a database. It does not copy records or host a database online.

## Set up the public site

1. Create an empty database on a hosted **MySQL 8** server with TLS. Keep the existing local database private. Do not open port 3307 on your router.
2. In Workbench, add a **second** connection with the host, port, credentials and certificate settings supplied by the provider. Use an account with permission to create tables for the initial setup.
3. Open the hosted connection and double-click the new database under **Schemas** to make it the default. Check the destination with `SELECT DATABASE(), @@hostname;`. Choose **File → Open SQL Script**, open [ConsoleVault-setup.sql](ConsoleVault-setup.sql) and run the entire script. It creates 18 tables with 26 demo products and six categories. It copies no passwords, local accounts, messages or orders.
4. Create a separate app user with SELECT, INSERT, UPDATE and DELETE on that database. In **Vercel → Project → Settings → Environment Variables**, add the production settings below. Keep secrets in the server environment. Leave `CV_LOCAL_MYSQL` unset and never upload the local .env file.
5. Deploy the updated project, including [api/store.js](../api/store.js), [server](../server), [vercel.json](../vercel.json) and the shared source files. Use the directory containing package.json as the project root, the Vite preset, Node.js 24.x, `npm run build` and the dist output directory. A standalone upload of dist omits the API. Vercel documents [Node.js functions](https://vercel.com/docs/functions/runtimes/node-js) and [Vite deep links](https://vercel.com/docs/frameworks/frontend/vite).

| Production variable | Value |
| --- | --- |
| APP_ORIGIN | `https://consolevault.vercel.app` with no trailing slash |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET | Optional pair for [Razorpay Test Mode](../README.md#razorpay-test-mode). Use a test key ID starting with `rzp_test_`. Set the secret as a sensitive server variable and redeploy. |
| MYSQL_URL | A private connection string in the form `mysql://user:password@host:port/database`. Percent-encode special characters in the username and password. If set, this takes precedence over the separate connection settings below. |
| MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD | Use these five separate provider settings when you don't have a connection string. |
| MYSQL_SSL_CA | Supply your provider's CA as PEM text if it uses a private certificate authority. The default is `system` for publicly trusted certificates. Both methods verify the server's identity. |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM | Mail provider settings and verified sender for signup and password resets |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | Optional [Google login configuration](GOOGLE.md) with `https://consolevault.vercel.app/api/google/callback` as the redirect URI |

Use a separate test database for preview deployments. For the production domain, redeploy after changing environment variables.

## Check the deployment

1. Open [the session endpoint](https://consolevault.vercel.app/api/session) in a private browser window. Expect HTTP 200 and JSON with `"user":null` and `"google":true` when both Google credentials are set. A 404 means the API route is missing. For a 503, check the production database settings and the Vercel function logs. If the session loads but `"google":false`, check that the Google client ID and secret are both present in the deployed environment.
2. Check [the catalog](https://consolevault.vercel.app/api/catalog) for product data. Visit [the login page](https://consolevault.vercel.app/login) directly and refresh it.
3. Sign up with a test email you control, follow the verification link, then sign out and sign in again. Check the hosted connection in Workbench using `SELECT id, name, email FROM users;`.
4. If the account exists only in the local connection, use the local website for that account. There is no automatic synchronization between the two databases.
