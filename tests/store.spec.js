import { test, expect } from "@playwright/test";
import { once } from "node:events";
import AxeBuilder from "@axe-core/playwright";
import { createStore } from "../server/index.js";
import { testDatabase } from "./mysql.js";
import { changeStock } from "../server/inventory.js";
import { pages } from "../src/data/routes.js";
import catalog from "../src/data/catalog.js";

let server, base, db;
const mail = [];
const errors = [];
const button = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
test.beforeAll(async () => {
  db = await testDatabase();
  server = createStore({
    db,
    send: async (message) => mail.push(message),
    origin: "",
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
test.afterAll(async () => {
  server?.close();
  await db?.close();
});
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (
      msg.type() === "error" &&
      !/404|401|403|Failed to load resource/.test(msg.text())
    )
      errors.push(msg.text());
  });
  await page.goto(base);
  await button(page, "Allow preferences").click();
});
test.afterEach(() => expect(errors).toEqual([]));
test("catalog, search, cart, legacy links, mobile menu and themes", async ({
  page,
}) => {
  await button(page, "Next feature").click();
  await expect(page.locator("h1")).toHaveText("DualSense");
  await button(page, "Previous feature").click();
  await button(page, "Save Elden Ring").click();
  await button(page, "Saved items").click();
  await button(page, "Move to cart").click();
  await button(page, "Cart (1)").click();
  await button(page, "Increase Elden Ring").click();
  await expect(page.locator("dialog")).toContainText("₹7,998");
  await button(page, "Remove Elden Ring").click();
  await button(page, "Undo removal").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.goto(base + "/cart");
  await expect(page.locator("dialog")).toContainText("Elden Ring");
  await button(page, "Close").click();
  await button(page, "Search catalog").click();
  await expect(field(page, "Search products")).toBeFocused();
  await field(page, "Search products").fill("last of us");
  await page.locator("dialog a").first().click();
  await expect(page.locator("h1")).toContainText("Last of Us");
  await expect(page).toHaveURL(base + "/product/4169");
  await page.goto(base + "/games?highlight=Last%20of%20Us%20II%20Remastered");
  await expect(page.locator(".highlighted")).toContainText("Last of Us");
  await button(page, "Game genres").click();
  await page.locator(".genres").getByText("Action").click();
  await expect(page.locator(".product")).toHaveCount(4);
  await page.goto(base + "/#/games?category=rpg");
  await expect(page.locator(".product")).toHaveCount(3);
  await button(page, "All games").click();
  await button(page, "2").click();
  await expect(page.locator(".product")).toHaveCount(1);
  await field(page, "Search this collection").fill("nothing matches");
  await button(page, "Clear filters").click();
  await page.locator("header .theme").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.setViewportSize({ width: 375, height: 730 });
  await button(page, "Open menu").click();
  await page
    .locator("dialog")
    .getByRole("link", { name: "Accessories" })
    .click();
  await expect(page.locator("h1")).toHaveText("Accessories");
});
test("signup, verification, checkout, orders, profile, password, reset, deletion", async ({
  page,
}) => {
  const email = "shopper@example.test",
    password = "Sensible Sample 42";
  await page.goto(base + "/signup");
  await field(page, "Display name").fill("Test shopper");
  await field(page, "Date of birth").fill("2000-02-29");
  await field(page, "Email address").fill(email);
  await button(page, "Send verification link").click();
  await expect(page.locator("h1")).toContainText("Check your email");
  await page.goto(mail.at(-1).url);
  async function passwords(value) {
    await field(page, "New password").fill(value);
    await field(page, "Confirm password").fill(value);
  }
  await passwords(password);
  await button(page, "Show new password").click();
  await button(page, "Verify and sign in").click();
  await expect(page.locator("h1")).toHaveText("Test shopper");
  await expect(page.locator("header .account span")).toHaveText("Test shopper");
  await page.goto(base);
  await page.locator(".hero .primary").click();
  await button(page, "Shopping cart, 1 items").click();
  await page.locator("dialog a.primary").click();
  await field(page, "Address").fill("Sample street number 12");
  await button(page, "Review order").click();
  await expect(page.locator("dialog")).toContainText(
    "Payment preference · UPI",
  );
  await button(page, "Back to checkout").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Address", exact: true }),
  ).toHaveValue("Sample street number 12");
  await button(page, "Review order").click();
  await button(page, "Save order").click();
  await expect(page.locator("main")).toContainText("Order saved · UPI");
  await expect(page.locator("main")).toContainText("No payment was collected");
  await expect(page.locator("main")).not.toContainText(/demo|simulated/i);
  expect(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM inventory_movements WHERE reason='sale'",
      )
    ).n,
  ).toBe(1);
  await page.goto(base + "/orders");
  await expect(page.locator("main")).toContainText("₹49,990");
  await page.goto(base + "/settings");
  await expect(field(page, "Date of birth")).toHaveValue("2000-02-29");
  await field(page, "Date of birth").fill("2004-10-14");
  await field(page, "Display name").fill("New name");
  await button(page, "Save profile").click();
  await expect(page.locator("header")).toContainText("New");
  await field(page, "Current password").fill(password);
  await passwords(password + "1");
  await button(page, "Update password").click();
  await expect(page.locator(".toast")).toContainText("Password updated");
  await button(page, "Account options for New name").click();
  await button(page, "Sign out").click();
  await expect(page).toHaveURL(base + "/");
  await page.goto(base + "/orders");
  await expect(page).toHaveURL(base + "/login");
  await page.getByText("Forgot password?").click();
  await expect(page.locator("h1")).toHaveText("Forgot password?");
  await field(page, "Email address").fill(email);
  await button(page, "Send reset link").click();
  await expect(page.locator("h1")).toHaveText("Check your email");
  await page.goto(mail.at(-1).url);
  await passwords(password + "2");
  await button(page, "Save password").click();
  await field(page, "Email address").fill(email);
  await field(page, "Display name").fill("Mira Singh");
  await field(page, "Date of birth").fill("2005-04-03");
  await field(page, "Password").fill(password + "2");
  await button(page, "Sign in").click();
  await expect(page).toHaveURL(base + "/account");
  await page.reload();
  const accountButton = page.locator("header .account");
  await expect(accountButton).toHaveText("Mira Singh");
  await expect(accountButton).toHaveAccessibleName(
    "Account options for Mira Singh",
  );
  await expect(page.locator("header")).not.toContainText("2005-04-03");
  await page.goto(base + "/settings");
  await expect(field(page, "Date of birth")).toHaveValue("2005-04-03");
  await expect(field(page, "Display name")).toHaveValue("Mira Singh");
  await button(page, "Delete account").click();
  await page.locator("dialog input").fill(password + "2");
  await button(page, "Permanently delete account").click();
  await expect(page).toHaveURL(base + "/");
});
test("contact, listing and rental request", async ({ page }) => {
  await page.goto(base + "/contact");
  await field(page, "Name").fill("Demo");
  await field(page, "Email address").fill("demo@example.test");
  await field(page, "Message").fill("Sample message");
  await button(page, "Send message").click();
  await expect(page.locator("main")).toContainText("support inbox");
  await page.goto(base + "/sell");
  await expect(page.locator("#market")).toContainText("No listings yet");
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles([
    "public/products/976.webp",
    "public/products/1086.webp",
  ]);
  await button(page, "Use photo 2 as cover").click();
  await expect(page.locator(".photoPreview")).toHaveCount(2);
  await field(page, "Product name").fill("PlayStation 5 Slim");
  await button(page, "Check market price").click();
  await page.locator("aside button").last().click();
  await field(page, "Description").fill("Good condition");
  await button(page, "Publish listing").click();
  const count = page.locator(".photoCount");
  await expect(count).toHaveText("1 / 2");
  await button(page, "Next photo").click();
  await expect(count).toHaveText("2 / 2");
  await page.locator(".photoTrack").press("ArrowLeft");
  await expect(count).toHaveText("1 / 2");
  await page
    .getByRole("link", { name: "PlayStation 5 Slim", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText("PlayStation 5 Slim");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("PlayStation 5 Slim");
  await page.setViewportSize({ width: 360, height: 770 });
  await button(page, "Next photo").click();
  await expect(count).toHaveText("2 / 2");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await button(page, "Edit listing").click();
  await button(page, "Remove photo 2").click();
  await expect(page.locator(".photoPreview")).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await expect(field(page, "Product name")).toHaveValue("PlayStation 5 Slim");
  await field(page, "Product name").fill("New title");
  await button(page, "Save changes").click();
  await button(page, "Mark sold").click();
  await button(page, "Delete").click();
  await button(page, "Delete listing").click();
  await expect(page.locator("#market")).not.toContainText("New title");
  await page.goto(base + "/rentals?tab=list");
  await picker.setInputFiles([
    "public/products/976.webp",
    "public/products/1086.webp",
  ]);
  await expect(page.locator(".photoPreview")).toHaveCount(2);
  await field(page, "Console name").fill("<b>Sample</b>");
  await field(page, "City or area").fill("Demo city");
  await field(page, "Display name").fill("Owner");
  await button(page, "List my console").click();
  await expect(page.locator(".tiles article").first().locator("h2")).toHaveText(
    "<b>Sample</b>",
  );
  await page.locator(".tiles article").first().getByRole("link").click();
  await expect(page.locator("h1")).toHaveText("<b>Sample</b>");
  await button(page, "Previous photo").click();
  await expect(count).toHaveText("2 / 2");
  await button(page, "Plan rental").click();
  await button(page, "Increase Hours").click();
  await button(page, "Increase Extra controllers").click();
  await field(page, "Preferred date").fill("2035-09-30");
  await button(page, "Save request · ₹850").click();
  await button(page, "Done").click();
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByText("Rentals")
    .click();
  await page.reload();
  await expect(page.locator("main")).toContainText("My requests (1)");
});
test("public routes, mobile widths, assets, sitemap and HTTP errors", async ({
  page,
  request,
}) => {
  for (const path of [
    ...Object.keys(pages),
    "login",
    "signup",
    "forgot",
    "verify",
    "reset",
  ]) {
    const response = await page.goto(base + "/" + path);
    expect(response.status(), path).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main")).not.toContainText("We couldn’t open");
    await expect(page.locator("body")).not.toContainText(
      /\b(demo|simulated|sample|prototype|student-built)\b/i,
    );
    await expect(page.locator("meta[name=description]")).not.toHaveAttribute(
      "content",
      /\bdemo\b/i,
    );
    for (const width of [320, 390, 768, 1100, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, path + " at " + width).toBeLessThanOrEqual(1);
    }
  }
  const preview = await (await request.get(base + "/games")).text();
  expect(preview).toContain("Games at ConsoleVault.");
  expect(preview).toContain(base + "/cover.webp");
  expect((await page.goto(base + "/missing")).status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("Page not found");
  expect(await (await request.get(base + "/sitemap.xml")).text()).toContain(
    base + "/games",
  );
  expect((await request.get(base + "/.data/store.sqlite")).status()).toBe(404);
  await page.goto(base);
  await page.evaluate(async () => {
    // CSS wallpaper isn't part of document.images. Decode it separately.
    const layers = getComputedStyle(document.body, "::before").backgroundImage;
    const photo = new Image();
    const wallpaper = layers.match(/url\(["']?([^"')]*consolePh[^"')]*\.jpg)/);
    if (!wallpaper) throw new Error("Missing console wallpaper");
    photo.src = wallpaper[1];
    await photo.decode();
    await Promise.all(
      Array.from(document.images, (img) => {
        img.loading = "eager";
        return img.decode();
      }),
    );
  });
});
test("automated accessibility scan", async ({ page }) => {
  const issues = [];
  for (const path of [
    "",
    "games",
    "product/s1245620",
    "rentals",
    "sell",
    "login",
    "contact",
    "faq",
  ]) {
    await page.goto(base + "/" + path);
    await page.locator("h1").waitFor();
    for (const theme of ["dark", "light"]) {
      if ((await page.locator("html").getAttribute("data-theme")) !== theme)
        await page.locator("header .theme").click();
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      for (const violation of audit.violations)
        issues.push([
          path,
          theme,
          violation.id,
          violation.nodes[0].target,
          violation.nodes[0].failureSummary,
        ]);
    }
  }
  expect(issues).toEqual([]);
});

async function mockCheckoutMap(page) {
  // Reproduce the production referrer policy without using public map servers.
  await page.route(base + "/checkout", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "referrer-policy": "no-referrer" },
    });
  });
  await page.route("**/api/session", (route) =>
    route.fulfill({
      json: {
        user: {
          id: "checkout-map",
          name: "Buyer",
          email: "buyer@example.test",
          dob: "2000-01-01",
        },
      },
    }),
  );
  await page.route("**/api/cart?*", (route) =>
    route.fulfill({
      json: {
        items: [{ id: "976", qty: 1 }],
        savedItems: [],
        revision: 0,
      },
    }),
  );
  const map = { blocked: false, refs: [], lookups: [] };
  const headers = { "access-control-allow-origin": "*" };
  await page.route("https://tile.openstreetmap.org/**", async (route) => {
    map.refs.push(await route.request().headerValue("referer"));
    await route.fulfill({
      status: map.blocked ? 403 : 200,
      headers,
      path: "public/google-signin.png",
    });
  });
  await page.route("https://nominatim.openstreetmap.org/**", async (route) => {
    map.refs.push(await route.request().headerValue("referer"));
    const params = new URL(route.request().url()).searchParams;
    map.lookups.push([params.get("lat"), params.get("lon")]);
    await route.fulfill({
      headers,
      json: map.lookupError
        ? { error: "No result" }
        : { display_name: "Selected address, Ambala" },
    });
  });
  return map;
}

test("Razorpay checkout supports dismissal, failure, retry and verified success", async ({
  page,
}) => {
  await mockCheckoutMap(page);
  let saved;
  await page.route("**/api/razorpay", (route) =>
    route.fulfill({
      json:
        route.request().method() === "GET"
          ? { enabled: true }
          : {
              key: "rzp_test_fixture",
              orderId: "order_123",
              proof: "signed",
              amount: 4999000,
              currency: "INR",
            },
    }),
  );
  await page.route("https://checkout.razorpay.com/v1/checkout.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.Razorpay=class {
      constructor(options){ this.options=options; }
      on(event,fn){ if(event==="payment.failed")this.fail=fn; }
      close(){ this.options.modal.ondismiss(); }
      open(){
        const opts=this.options;
        if(document.querySelector("dialog[open]") || opts.order_id!=="order_123" || opts.amount!==4999000)
          throw Error("Incorrect checkout");
        window.attempts=(window.attempts||0)+1;
        if(window.attempts===1) this.close();
        else if(window.attempts===2) this.fail();
        else opts.handler({razorpay_payment_id:"pay_123",razorpay_order_id:opts.order_id,razorpay_signature:"test"});
      }
    }`,
    }),
  );
  await page.route("**/api/orders*", (route) => {
    if (route.request().method() === "POST") {
      saved = route.request().postDataJSON();
      return route.fulfill({ json: { id: "CV-pay_123", revision: 1 } });
    }
    return route.fulfill({
      json: {
        orders: [
          {
            id: "CV-pay_123",
            method: "razorpay",
            status: "Test payment verified",
            created: Date.now(),
            items: [],
            total: 49990,
          },
        ],
      },
    });
  });
  await page.goto(base + "/checkout");
  await expect(field(page, "Razorpay · Test Mode")).toBeChecked();
  const pay = async () => {
    await button(page, "Review order").click();
    await page.getByRole("button", { name: /Pay .* in Test Mode/ }).click();
  };
  await pay();
  await expect(page.getByText(/Payment cancelled/)).toBeVisible();
  await pay();
  await expect(page.getByText(/Test payment failed/)).toBeVisible();
  expect(saved).toBeUndefined();
  await pay();
  await expect(page.locator("main")).toContainText("Test payment verified");
  expect(saved.payment.razorpay_payment_id).toBe("pay_123");
  expect(saved.payment.proof).toBe("signed");
  expect(saved.method).toBe("razorpay");
});

test("checkout map identifies the site, handles blocked tiles and fills the address", async ({
  page,
}) => {
  const map = await mockCheckoutMap(page);
  map.blocked = true;
  const checkout = await page.goto(base + "/checkout");
  expect(checkout.status()).toBe(200);
  await expect(page).toHaveTitle("Checkout | ConsoleVault");
  const address = page.getByRole("textbox", { name: "Address", exact: true });
  await address.fill("Manually entered address");
  await button(page, "Select on map").click();
  await expect(button(page, "Retry map")).toBeVisible();
  await expect(page.locator(".addressMap")).toHaveCount(0);
  await expect(address).toHaveValue("Manually entered address");
  await expect(button(page, "Review order")).toBeEnabled();
  map.blocked = false;
  await button(page, "Retry map").click();
  await expect(page.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await page.locator(".addressMap").click({ position: { x: 95, y: 140 } });
  await button(page, "Use this address").click();
  await expect(address).toHaveValue("Selected address, Ambala");
  expect([...new Set(map.refs)]).toEqual([base + "/"]);
});

test("checkout map uses location only on request and preserves manual edits", async ({
  page,
}) => {
  const map = await mockCheckoutMap(page);
  await page.setViewportSize({ width: 390, height: 820 });
  await page.addInitScript(() => {
    window.requests = [];
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition(success, error) {
          window.requests.push({
            allow: () =>
              success({ coords: { latitude: 30.3752, longitude: 76.7821 } }),
            deny: () => error({ code: 1 }),
          });
        },
      },
    });
  });
  await page.goto(base + "/checkout");
  const address = page.getByRole("textbox", { name: "Address", exact: true });
  const locate = button(page, "Use my current location");
  await address.fill("My original address");
  await button(page, "Select on map").click();
  await expect(locate).toBeVisible();
  expect(await page.evaluate(() => window.requests.length)).toBe(0);
  await locate.click();
  await expect(locate).toBeDisabled();
  await page.evaluate(() => window.requests.at(-1).deny());
  await expect(page.getByText(/Location access is off/)).toBeVisible();
  await expect(address).toHaveValue("My original address");
  await locate.click();
  await address.fill("My corrected address");
  await page.evaluate(() => window.requests.at(-1).allow());
  await button(page, "Select on map").click();
  map.lookupError = true;
  await locate.click();
  await page.evaluate(() => window.requests.at(-1).allow());
  await expect(page.getByText(/Lookup unavailable/)).toBeVisible();
  await expect(address).toHaveValue("My corrected address");
  map.lookupError = false;
  await locate.click();
  await page.evaluate(() => window.requests.at(-1).allow());
  await expect(address).toHaveValue("Selected address, Ambala");
  await expect(button(page, "Select on map")).toBeVisible();
  expect(map.lookups).toEqual([
    ["30.3752", "76.7821"],
    ["30.3752", "76.7821"],
  ]);
  await address.fill("Flat 3, Selected address, Ambala");
  await expect(address).toHaveValue("Flat 3, Selected address, Ambala");
});

test("mobile consent, empty results, keyboard behavior and checkout return", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await button(page, "Cookie settings").click();
  await button(page, "Essential only").click();
  await button(page, "Open menu").click();
  await page.locator("dialog .theme").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press("Control+k");
  await field(page, "Search products").fill("nonesuch");
  await expect(page.locator("dialog")).toContainText("No matches");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.locator(".hero .primary").click();
  await page.goto(base + "/checkout");
  await expect(page.locator("h1")).toHaveText("Sign in");
  await page.goto(base + "/signup");
  const account = "mobile@example.test";
  const pass = "Mobile sample 42";
  await field(page, "Display name").fill("Mobile test");
  await field(page, "Date of birth").fill("2000-02-29");
  await field(page, "Email address").fill(account);
  await button(page, "Send verification link").click();
  await expect(page.locator("h1")).toHaveText("Check your email");
  await page.goto(mail.at(-1).url);
  await field(page, "New password").fill(pass);
  await field(page, "Confirm password").fill(pass);
  await button(page, "Verify and sign in").click();
  await expect(page.locator("h1")).toHaveText("Mobile test");
  await button(page, "Sign out").click();
  await expect(page).toHaveURL(base + "/");
  await page.goto(base + "/checkout");
  await expect(page.locator("h1")).toHaveText("Sign in");
  await field(page, "Email address").fill(account);
  await field(page, "Display name").fill("Mobile test");
  await field(page, "Date of birth").fill("2005-04-03");
  await field(page, "Password").fill(pass);
  await button(page, "Sign in").click();
  await expect(page.locator("h1")).toHaveText("Checkout");
  await expect(page.locator("header .account span")).toBeVisible();
  await expect(page.locator("header .account span")).toHaveText("Mobile test");
  await field(page, "Address").fill("Test address 123");
  await field(page, "Cash on delivery").check();
  await button(page, "Review order").click();
  await button(page, "Save order").click();
  await expect(page.locator("main")).toContainText(
    "Order saved · Cash on delivery",
  );
  await expect(page.locator("main")).toContainText("Cash on delivery selected");
  await expect(page.locator("main")).toContainText("No payment was collected");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("standalone login, original info, animation controls and keyboard access", async ({
  page,
}) => {
  await page.locator("header .account").click();
  await expect(page.locator("h1")).toHaveText("Sign in");
  await expect(page.locator(".desktopNav")).toHaveCount(0);
  await expect(page.locator(".accessHeadline")).toContainText(
    "Buy. Sell. Rent.",
  );
  await expect(page.locator(".accessBackdrop img")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const loop = page.locator(".accessBackdrop img");
  await expect(loop).toHaveCount(1);
  await loop.evaluate((img) => img.decode());
  await button(page, "Stop background animation").click();
  await expect(loop).toHaveCount(0);
  await button(page, "Get Started").click();
  await expect(field(page, "Display name")).toBeFocused();
  await expect(field(page, "Date of birth")).toBeVisible();
  await field(page, "Date of birth").fill("2999-12-31");
  const dob = field(page, "Date of birth");
  expect(await dob.evaluate((input) => input.checkValidity())).toBe(false);
  await dob.fill("2000-02-29");
  expect(await dob.evaluate((input) => input.checkValidity())).toBe(true);
  await page.getByRole("link", { name: "Sign up", exact: true }).click();
  await expect(field(page, "Display name")).toBeVisible();
  await expect(loop).toHaveCount(0);
  await button(page, "Play background animation").click();
  await expect(loop).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(loop).toHaveCount(0);
  await page.locator(".accessFaq summary").first().click();
  await expect(page.locator(".accessFaq details[open] p")).toContainText(
    "sealed",
  );
  await expect(page.locator("footer")).toContainText("Chitkara University");
  await expect(page.locator("footer a[href^='mailto']")).toHaveAttribute(
    "href",
    "mailto:consolevault@gmail.com",
  );
  await page.getByRole("link", { name: "Back to store" }).click();
  await expect(page.locator("h1")).toHaveText("PlayStation 5");
});

test("clickable products, independent controls, image viewer and listing pages", async ({
  page,
}) => {
  await page.locator(".hero .cardLink").click();
  await expect(page.locator("h1")).toContainText("Sony PlayStation 5");
  await page.getByRole("button", { name: /Enlarge image/ }).click();
  await expect(page.locator(".zoomArt")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator(".detailButtons .saveProduct").click();
  await expect(page.locator(".saveProduct")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator(".detailButtons .primary").click();
  await button(page, "View cart (1)").click();
  await page.locator("dialog .cartLine .stack a").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.locator(".related .cardLink").first().press("Enter");
  await expect(page.locator("h1")).toContainText("Nintendo Switch");
  await page.goto(base + "/games");
  const first = page.locator(".product").first();
  const art = first.locator(".boxart");
  await art.scrollIntoViewIfNeeded();
  const area = await art.boundingBox();
  await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);
  await expect(page.locator("h1")).toHaveText("EA Sports FC 24");
  await page.reload();
  await expect(page.locator(".facts dt")).toHaveCount(3);
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ["product/s1817070", "product/976"]) {
    const response = await page.goto(base + "/" + path);
    expect(response.status()).toBe(200);
    await expect(page.locator(".detailInfo h1")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
  for (const path of [
    "product/missing",
    "rentals/missing",
    "sell/missing",
    "rentals/RENT-SEED-1",
    "sell/demo-1",
  ]) {
    const response = await page.goto(base + "/" + path);
    expect(response.status()).toBe(404);
    await expect(page.locator("h1")).toHaveText("Page not found");
  }
});

test("every catalog entry has a card, deep link, description, specs and working image", async ({
  page,
}) => {
  const links = await page
    .locator(".product .cardLink")
    .evaluateAll((nodes) => nodes.map((n) => n.pathname));
  expect(links.sort()).toEqual(catalog.map((p) => "/product/" + p.id).sort());
  for (const p of catalog) {
    const response = await page.goto(base + "/product/" + p.id);
    expect(response.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(p.title);
    await expect(page.locator(".detailInfo > p")).not.toBeEmpty();
    await expect(page.locator(".facts dt")).toHaveCount(3);
    await page.locator(".mainArt").evaluate((img) => img.decode());
    await expect(page.locator(".mainArt")).toHaveAttribute("src", p.image);
    await expect(page.locator(".detailButtons .primary")).toBeEnabled();
  }
});

test("signed-in activity follows the account after clearing browser storage", async ({
  page,
}) => {
  const email = "history@example.test",
    password = "Good sample password 42";
  await page.goto(base + "/signup");
  await field(page, "Display name").fill("Demo customer");
  await field(page, "Date of birth").fill("2000-02-29");
  await field(page, "Email address").fill(email);
  await button(page, "Send verification link").click();
  await expect(page.locator("h1")).toHaveText("Check your email");
  await page.goto(mail.at(-1).url);
  await field(page, "New password").fill(password);
  await field(page, "Confirm password").fill(password);
  await button(page, "Verify and sign in").click();
  await expect(page.locator("h1")).toHaveText("Demo customer");
  await page.goto(base + "/product/976");
  await page.locator(".detailButtons .primary").click();
  await expect(page.locator("header .basket")).toHaveText("1");
  await page.locator(".detailButtons .saveProduct").click();
  await page.locator("header .account").click();
  await page.getByRole("link", { name: "My activity" }).click();
  await expect(page.locator(".activity")).toContainText("Item added");
  await expect(page.locator(".activity")).toContainText("Saved items changed");
  await page.goto(base + "/sell");
  await page
    .locator('input[type="file"]')
    .setInputFiles(["public/products/976.webp", "public/products/1086.webp"]);
  await expect(page.locator(".photoPreview")).toHaveCount(2);
  await field(page, "Product name").fill("Test listing");
  await field(page, "Asking price (₹)").fill("3200");
  await field(page, "Description").fill("Lightly used");
  await button(page, "Publish listing").click();
  await button(page, "Mark sold").click();
  await expect(page.locator("#market")).toContainText("Sold");
  await page.reload();
  await button(page, "Next photo").click();
  await expect(page.locator(".photoCount")).toHaveText("2 / 2");
  await expect
    .poll(() =>
      page
        .locator(".photoSlide img")
        .last()
        .evaluate((img) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.goto(base + "/rentals?tab=list");
  await field(page, "Console name").fill("Test console");
  await field(page, "City or area").fill("Pune");
  await button(page, "List my console").click();
  await page.locator(".tiles article").first().getByRole("button").click();
  await field(page, "Preferred date").fill("2099-05-10");
  await button(page, "Save request · ₹500").click();
  await button(page, "Done").click();
  await page.goto(base + "/account");
  await button(page, "Sign out").click();
  await expect(page.locator("header .basket")).toHaveText("");
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + "/history?tab=requests");
  await button(page, "Allow preferences").click();
  await field(page, "Email address").fill(email);
  await field(page, "Display name").fill("Demo customer");
  await field(page, "Date of birth").fill("2005-04-03");
  await field(page, "Password").fill(password);
  await button(page, "Sign in").click();
  await expect(page.locator(".activity")).toContainText("Test console");
  await expect(page.locator(".activity")).toContainText("₹500");
  await expect(page.locator("header .basket")).toHaveText("1");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole("link", { name: "Listed rentals" }).click();
  await expect(page.locator(".activity")).toContainText("Pune");
  await page.getByRole("link", { name: "Listing history" }).click();
  await expect(page.locator(".activity")).toContainText("Resale listing sold");
  await page.getByRole("link", { name: "Cart history" }).click();
  await expect(page.locator(".activity")).toContainText("PlayStation");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("catalog prices, stock limits and unavailable cart items follow MySQL", async ({
  page,
}) => {
  const id = "s1245620";
  const product = catalog.find((p) => p.id === id);
  const stock = async (delta) =>
    db.transaction((tx) => changeStock(tx, id, delta));
  const original = (
    await db.one("SELECT available FROM inventory WHERE product_id=?", id)
  ).available;
  try {
    await db.run("UPDATE products SET price=2750 WHERE id=?", id);
    await stock(1 - original);
    await page.goto(base + "/product/" + id);
    await expect(page.locator(".detailPrice")).toHaveText("₹2,750");
    await expect(page.locator("main")).toContainText("1 in stock");
    const add = page.locator(".detailButtons .primary");
    await add.click();
    await expect(add).toBeDisabled();
    await button(page, "Shopping cart, 1 items").click();
    await expect(button(page, "Increase Elden Ring")).toBeDisabled();
    await expect(page.locator("dialog")).toContainText("₹2,750");
    await stock(-1);
    await page.reload();
    await expect(page.locator(".detailButtons .primary")).toHaveText(
      "Out of stock",
    );
    await expect(add).toBeDisabled();
    await button(page, "Shopping cart, 1 items").click();
    await expect(page.locator("dialog")).toContainText(
      "Adjust unavailable quantities",
    );
    await expect(page.locator("dialog a.primary")).toHaveCount(0);
  } finally {
    const current = (
      await db.one("SELECT available FROM inventory WHERE product_id=?", id)
    ).available;
    if (current !== original) await stock(original - current);
    await db.run("UPDATE products SET price=? WHERE id=?", product.price, id);
  }
});

test("smooth page, drawer and shelf scrolling respects reduced motion", async ({
  page,
}) => {
  const root = page.locator("html");
  const rail = page.locator(".rail").first();
  await expect(root).toHaveCSS("scroll-behavior", "auto");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(root).toHaveCSS("scroll-behavior", "smooth");
  await expect(rail).toHaveCSS("scroll-behavior", "smooth");
  await button(page, "Search catalog").click();
  await expect(page.locator(".searchResults")).toHaveCSS(
    "scroll-behavior",
    "smooth",
  );
  await expect(page.locator("dialog")).toHaveCSS("scroll-behavior", "smooth");
  await page.keyboard.press("Escape");
  await page.mouse.move(580, 360);
  await page.mouse.wheel(0, 120);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  // A new jump must take precedence over an in-progress wheel animation.
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  const top = button(page, "Back to top");
  await expect(top).toBeVisible();
  await top.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator("main")).toBeFocused();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(root).toHaveCSS("scroll-behavior", "auto");
  await expect(rail).toHaveCSS("scroll-behavior", "auto");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await top.click();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(top).toBeHidden();
});

test("wheel steps flow together, scroll independently in search and yield to keyboard input", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "smooth");
  const scrollY = () => page.evaluate(() => window.scrollY);
  const burst = await page.evaluate(async () => {
    const main = document.querySelector("main");
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    const roll = (deltaY) =>
      main.dispatchEvent(
        new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY }),
      );
    // Media query change listeners run at the next rendering opportunity.
    await frame();
    await frame();
    const intercepted = !roll(100);
    await frame();
    await frame();
    roll(125);
    roll(120);
    const samples = [window.scrollY];
    while (samples.length < 90 && samples.at(-1) < 345) {
      await frame();
      samples.push(window.scrollY);
    }
    return { intercepted, samples };
  });
  expect(burst.intercepted).toBe(true);
  expect(burst.samples.some((value) => value > 0 && value < 345)).toBe(true);
  expect(burst.samples).toEqual([...burst.samples].sort((a, b) => a - b));
  await expect.poll(scrollY).toBe(345);

  // A locator click scrolls the sticky header into view before clicking.
  // Open search directly so we can verify that the underlying page stays put.
  await page.keyboard.press("Control+k");
  const results = page.locator(".searchResults");
  await results.evaluate((el) =>
    el.dispatchEvent(
      new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true }),
    ),
  );
  await expect.poll(() => results.evaluate((el) => el.scrollTop)).toBe(120);
  expect(await scrollY()).toBe(345);
  await page.keyboard.press("Escape");
  await page.keyboard.press("PageDown");
  await expect.poll(scrollY).toBeGreaterThan(345);

  const native = await page.evaluate(() => {
    const main = document.querySelector("main");
    return [
      { deltaY: 120, ctrlKey: true },
      { deltaY: 6.5 },
      { deltaY: 100 },
      { deltaX: 120 },
    ].map((event) =>
      main.dispatchEvent(
        new WheelEvent("wheel", { bubbles: true, cancelable: true, ...event }),
      ),
    );
  });
  expect(native).toEqual([true, true, true, true]);
});

test("touch scrolling stays native on mobile pages and product shelves", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Touch input is emulated with Chromium's device protocol.",
  );
  await page.setViewportSize({ width: 390, height: 780 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const device = await page.context().newCDPSession(page);
  await device.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  async function swipe(x, y, dx, dy) {
    const point = (type, t) =>
      device.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd" ? [] : [{ x: x + dx * t, y: y + dy * t }],
      });
    await point("touchStart", 0);
    for (let i = 1; i <= 8; i++) await point("touchMove", i / 8);
    await point("touchEnd", 1);
  }
  const rail = page.locator(".rail").first();
  await rail.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const box = await rail.boundingBox();
  await swipe(320, box.y + box.height / 2, -220, 0);
  await expect
    .poll(() => rail.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(10);
  const y = await page.evaluate(() => window.scrollY);
  await swipe(230, 640, 0, -310);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(y + 70);
  await device.detach();
});
