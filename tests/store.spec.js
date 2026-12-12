import { test, expect } from "@playwright/test";
import { once } from "node:events";
import AxeBuilder from "@axe-core/playwright";
import { createStore } from "../server/index.js";
import { database } from "../server/database.js";
import { pages } from "../src/data/routes.js";
import catalog from "../src/data/catalog.js";

let server, base, db;
const mail = [];
const errors = [];
const button = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
test.beforeAll(async () => {
  db = database(":memory:");
  server = createStore({
    db,
    send: async (message) => mail.push(message),
    origin: "",
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
test.afterAll(() => {
  server?.close();
  db?.close();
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
  await page.goto(base);
  await page.locator(".hero .primary").click();
  await button(page, "Shopping cart, 1 items").click();
  await page.locator("dialog a.primary").click();
  await field(page, "Address").fill("Sample street number 12");
  await button(page, "Continue to payment").click();
  await button(page, "Simulate failed payment").click();
  await expect(page.locator("dialog")).toContainText("failed");
  await button(page, "Simulate successful payment").click();
  await expect(page.locator("main")).toContainText("Demo order recorded");
  await page.goto(base + "/orders");
  await expect(page.locator("main")).toContainText("₹49,990");
  await page.goto(base + "/settings");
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
  await field(page, "Password").fill(password + "2");
  await button(page, "Sign in").click();
  await expect(page).toHaveURL(base + "/account");
  await page.goto(base + "/settings");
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
  await field(page, "Product name").fill("PlayStation 5 Slim");
  await button(page, "Check market price").click();
  await page.locator("aside button").last().click();
  await field(page, "Description").fill("Good condition");
  await button(page, "Publish listing").click();
  await page
    .getByRole("link", { name: "PlayStation 5 Slim", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText("PlayStation 5 Slim");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("PlayStation 5 Slim");
  await button(page, "Edit listing").click();
  await expect(field(page, "Product name")).toHaveValue("PlayStation 5 Slim");
  await field(page, "Product name").fill("New title");
  await button(page, "Save changes").click();
  await button(page, "Mark sold").click();
  await button(page, "Delete").click();
  await button(page, "Delete listing").click();
  await expect(page.locator("#market")).not.toContainText("New title");
  await page.goto(base + "/rentals?tab=list");
  await field(page, "Console name").fill("<b>Sample</b>");
  await field(page, "City or area").fill("Demo city");
  await field(page, "Display name").fill("Owner");
  await field(page, "Sample phone number").fill("0000000000");
  await button(page, "List my console").click();
  await expect(page.locator(".tiles article").first().locator("h2")).toHaveText(
    "<b>Sample</b>",
  );
  await page.locator(".tiles article").first().getByRole("link").click();
  await expect(page.locator("h1")).toHaveText("<b>Sample</b>");
  await button(page, "Rent this console").click();
  await button(page, "Increase Hours").click();
  await button(page, "Increase Extra controllers").click();
  await field(page, "Preferred date").fill("2035-09-30");
  await field(page, "Display name").fill("Sample renter");
  await field(page, "Sample phone number").fill("0000000000");
  await button(page, "Request rental · ₹850").click();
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
    "rentals/RENT-SEED-1",
    "sell/demo-1",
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
  await field(page, "Password").fill(pass);
  await button(page, "Sign in").click();
  await expect(page.locator("h1")).toHaveText("Checkout");
  await field(page, "Address").fill("Test address 123");
  await field(page, "Cash on delivery").check();
  await button(page, "Place demo order").click();
  await expect(page.locator("main")).toContainText("Pay on delivery (demo)");
  await expect(page.locator("main")).toContainText("Demo order recorded");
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
  await expect(field(page, "Email address")).toBeFocused();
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
  for (const path of [
    "product/s1817070",
    "product/976",
    "rentals/RENT-SEED-1",
    "sell/demo-1",
  ]) {
    const response = await page.goto(base + "/" + path);
    expect(response.status()).toBe(200);
    await expect(page.locator(".detailInfo h1")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
  for (const path of ["product/missing", "rentals/missing", "sell/missing"]) {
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
