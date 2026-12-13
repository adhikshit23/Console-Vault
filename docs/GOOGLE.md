# Google sign-in and sign-up

## Connect your Google client

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), choose your project. Configure the app name, support email and audience if prompted. When the app is in testing, add your Google account as a test user if required.
2. Select **Create client** and choose **Web application**. An existing Web application client also works.
3. Under **Authorized redirect URIs**, add the exact URL for each site you use. Match the protocol, hostname, port and path. See [Google's web server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).

| Site | Authorized redirect URI |
| --- | --- |
| Local Vite server | `http://127.0.0.1:5173/api/google/callback` |
| Local production preview | `http://127.0.0.1:4173/api/google/callback` |
| Vite opened with localhost | `http://localhost:5173/api/google/callback` |
| ConsoleVault on Vercel | `https://consolevault.vercel.app/api/google/callback` |

4. Download the client JSON. For this local project, save it as `.data/google-client.json` next to the `.data/mysql` directory, then restart `npm run dev`. Keep this file private. It must contain the Google Web application client under the `web` key.
5. For deployment, configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the server environment and set `APP_ORIGIN` to the site's HTTPS origin. The environment pair takes precedence over the JSON file. Keep credentials out of source control, public folders, browser code, chat and variables beginning with `VITE_`.

## Verify the flow

Check [the live session API](https://consolevault.vercel.app/api/session) first. The email and Google buttons both need a reachable account database. The Google button below the email form also needs the server to report `"google":true`. Once the deployment is ready, choose **Reconnect** on an open login form to refresh its status without losing entered values. See [Vercel setup](VERCEL.md) for the production settings.

- On [Sign up](http://127.0.0.1:5173/signup), choose **Sign up with Google** and select a verified Google account. On the first visit, ConsoleVault asks for a private date of birth before creating an account. Users must be at least 13. The server holds the verified Google identity in google_signups for a ten-minute signup window, then removes expired entries during routine cleanup. It creates the user and session only after validation and returns the user to their original page. Google receives no birth date. A Google-only account has no password until you set one through email.
- Sign out, visit [Sign in](http://127.0.0.1:5173/login) and choose **Sign in with Google** with the same account. Confirm that the same profile and saved cart appear.
- Start from checkout as a guest. After sign-in, the site should return to checkout with the cart intact. Cancelling Google access should return you to the original access tab.
- The store identifies a returning Google account by its unique Google subject. A matching password account stays separate. Sign in with that account's password or use password recovery.

Both buttons use [the same callback](../server/google.js). The server exchanges an authorization code, reads the verified profile and issues a ConsoleVault session. The store saves the Google identifier, email and display name. It does not store Google access tokens. The temporary OAuth cookie expires after ten minutes. If Google reports a redirect mismatch, check the exact origin in the address bar and append `/api/google/callback`.

Run `npm run build` and `npm run test:browser -- tests/google.spec.js` for the browser flow using a simulated provider and an isolated MySQL test schema. The button uses the [official Google brand asset](https://developers.google.com/identity/branding-guidelines).
