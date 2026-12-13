import { test, expect } from "@playwright/test";
import { once } from "node:events";
import { createStore } from "../server/index.js";
import { testDatabase } from "./mysql.js";

test("Google signup, cancellation, returning sign-in and cart handoff", async ({
  page,
}) => {
  // The browser visits the real app and callback. Only the three off-site
  // Google requests are simulated. No credentials or test accounts are sent.
  const db = await testDatabase();
  const server = createStore({ db, origin: "", send: async () => {} });
  const original = globalThis.fetch;
  const keys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];
  const saved = keys.map((key) => process.env[key]);
  let cancelled = false;
  const requests = [];
  try {
    process.env.GOOGLE_CLIENT_ID = "test-web-client";
    process.env.GOOGLE_CLIENT_SECRET = "";
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const callback = origin + "/api/google/callback";
    globalThis.fetch = async (url, options) => {
      if (url === "https://oauth2.googleapis.com/token") {
        requests.push("token");
        expect(options.body.get("client_secret")).toBe("test-web-secret");
        expect(options.body.get("redirect_uri")).toBe(callback);
        return Response.json({ access_token: "provider-token" });
      }
      if (url === "https://openidconnect.googleapis.com/v1/userinfo") {
        requests.push("profile");
        expect(options.headers.Authorization).toBe("Bearer provider-token");
        return Response.json({
          sub: "example-id",
          email: "Gamer@example.test",
          email_verified: true,
          name: "Vault Gamer",
        });
      }
      return original(url, options);
    };
    // Intercept the first hop, before the browser follows any external redirect.
    await page.route(
      (url) => url.pathname === "/api/google",
      async (route) => {
        const response = await route.fetch({ maxRedirects: 0 });
        const auth = new URL(response.headers().location);
        expect(auth.origin).toBe("https://accounts.google.com");
        const params = auth.searchParams;
        expect(params.get("client_id")).toBe("test-web-client");
        expect(params.has("client_secret")).toBe(false);
        expect(params.get("redirect_uri")).toBe(callback);
        expect(params.get("code_challenge_method")).toBe("S256");
        const result = new URL(callback);
        result.searchParams.set("state", params.get("state"));
        if (cancelled) result.searchParams.set("error", "access_denied");
        else result.searchParams.set("code", "provider-code");
        // WebKit disallows intercepted 302 responses. Use a tiny simulated
        // consent page that returns the browser to the real callback.
        await route.fulfill({
          status: 200,
          headers: { "set-cookie": response.headers()["set-cookie"] },
          contentType: "text/html",
          body: `<a href="${result.href.replaceAll("&", "&amp;")}">Return from Google</a>`,
        });
      },
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.goto(origin + "/login");
    await click("Allow preferences");
    await click("Sign in with Google");
    await expect(page.locator(".googleNotice")).toContainText("use email");
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeEditable();

    process.env.GOOGLE_CLIENT_SECRET = "test-web-secret";
    await page.goto(origin);
    await page.locator(".hero .primary").click();
    await page.goto(origin + "/checkout");
    await expect(page).toHaveURL(origin + "/login");
    await page.getByRole("link", { name: "Sign up", exact: true }).click();
    await click("Sign up with Google");
    await page.getByRole("link", { name: "Return from Google" }).click();
    await expect(page).toHaveURL(origin + "/checkout");
    await expect(page.locator("h1")).toHaveText("Checkout");
    await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(
      "gamer@example.test",
    );
    await page.goto(origin + "/account");
    await expect(page.locator("h1")).toHaveText("Vault Gamer");
    await page.getByRole("link", { name: "Profile and security" }).click();
    await expect(
      page.getByRole("heading", { name: "Signed in with Google" }),
    ).toBeVisible();
    await page.goto(origin + "/account");
    await click("Sign out");
    await expect(page).toHaveURL(origin + "/");

    await page.setViewportSize({ width: 375, height: 780 });
    await page.goto(origin + "/history?tab=requests");
    cancelled = true;
    await click("Sign in with Google");
    await page.getByRole("link", { name: "Return from Google" }).click();
    await expect(page.locator(".googleNotice")).toContainText("cancelled");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
    cancelled = false;
    await click("Sign in with Google");
    await page.getByRole("link", { name: "Return from Google" }).click();
    await expect(page).toHaveURL(origin + "/history?tab=requests");
    await expect(page.locator("h1")).toHaveText("My activity");
    await expect(page.locator(".activity h2")).toHaveText("No activity yet");
    expect(requests).toEqual(["token", "profile", "token", "profile"]);
    const users = await db.all("SELECT id, google, password FROM users");
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ google: "example-id", password: null });
    expect((await db.one("SELECT user_id FROM cart_items")).user_id).toBe(
      users[0].id,
    );
  } finally {
    globalThis.fetch = original;
    keys.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    });
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  }
});
