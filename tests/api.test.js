import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { testGateway } from "../server/razorpay.js";
import { once } from "node:events";
import { testDatabase } from "./mysql.js";
import { createApi } from "../server/api.js";
import {
  changeStock,
  seedCatalog,
  verifyInventory,
} from "../server/inventory.js";
import { restoreCart } from "../src/utils/product.js";

async function setup(t, gateway = null) {
  const db = await testDatabase(),
    outbox = [];
  const server = createServer(
    createApi({ db, gateway, send: (mail) => outbox.push(mail), origin: "" }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await db.close();
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  async function api(route, data, cookie = "", status = 200, source = origin) {
    const res = await fetch(origin + "/api/" + route, {
      headers: { "Content-Type": "application/json", origin: source, cookie },
      method: data ? "POST" : "GET",
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await res.json();
    if (Array.isArray(status)) {
      assert.ok(
        status.includes(res.status),
        route + " " + JSON.stringify(result),
      );
    } else
      assert.equal(res.status, status, route + " " + JSON.stringify(result));
    return {
      ...result,
      httpStatus: res.status,
      cookie: res.headers.get("set-cookie")?.split(";")[0],
      flags: res.headers.get("set-cookie"),
    };
  }
  async function create(email) {
    await api("signup", { name: "Test", email, dob: "2002-05-23" });
    return api("verify", { token: link(), password });
  }
  const link = () => new URL(outbox.at(-1).url).hash.slice(1);
  return { db, api, create, link, outbox, origin };
}
const email = "test@example.test",
  password = "A long test password 42";
test("Razorpay requires test keys and a captured payment for exactly this account, cart and price", async (t) => {
  const secret = "fixture-only";
  const env = {
    RAZORPAY_KEY_ID: "rzp_test_fixture",
    RAZORPAY_KEY_SECRET: secret,
  };
  assert.equal(
    testGateway({ ...env, RAZORPAY_KEY_ID: "rzp_live_fixture" }),
    null,
  );
  assert.equal(testGateway({}), null);
  const orderId = "order_cvFixture";
  const id = "pay_cvFixture";
  const amount = 4999000;
  const captured = {
    id,
    order_id: orderId,
    amount,
    currency: "INR",
    status: "captured",
    captured: true,
  };
  let result = captured;
  const calls = [];
  const gateway = testGateway(env, async (url, opts) => {
    calls.push({ url, opts });
    return Response.json(
      opts.method === "POST"
        ? { id: orderId, currency: "INR", amount }
        : result,
    );
  });
  const { api, create, db } = await setup(t, gateway);
  const { cookie } = await create(email);
  const other = await create("other@example.test");
  const items = [{ id: "976", qty: 1 }];
  const { revision } = await api(
    "cart",
    { items, savedItems: [], action: "addItem", revision: 0 },
    cookie,
  );
  const data = { method: "razorpay", items, revision, expectedTotal: 49990 };
  await api("razorpay", data, "", 401);
  await api("razorpay", { ...data, expectedTotal: 1 }, cookie, 409);
  assert.equal(calls.length, 0);
  const quote = await api("razorpay", data, cookie);
  assert.equal(quote.amount, amount);
  assert.equal(quote.key, env.RAZORPAY_KEY_ID);
  assert.ok(!JSON.stringify(quote).includes(secret));
  assert.equal(calls[0].url, "https://api.razorpay.com/v1/orders");
  assert.equal(JSON.parse(calls[0].opts.body).amount, amount);
  const payment = {
    orderId,
    proof: quote.proof,
    razorpay_order_id: orderId,
    razorpay_payment_id: id,
    razorpay_signature: createHmac("sha256", secret)
      .update(orderId + "|" + id)
      .digest("hex"),
  };
  const submit = { ...data, payment };
  await api("orders", data, cookie, 400);
  await api("orders", submit, other.cookie, 400);
  await api(
    "orders",
    { ...submit, payment: { ...payment, razorpay_signature: "0".repeat(64) } },
    cookie,
    400,
  );
  await api("orders", { ...submit, expectedTotal: 1 }, cookie, 400);
  assert.equal(calls.length, 1);
  result = { ...captured, amount: 100 };
  await api("orders", submit, cookie, 400);
  result = { ...captured, status: "failed", captured: false };
  await api("orders", submit, cookie, 422);
  assert.equal((await api("cart", null, cookie)).items.length, 1);
  assert.equal((await api("orders", null, cookie)).orders.length, 0);
  result = captured;
  const saved = await api("orders", submit, cookie);
  assert.equal(saved.id, "CV-" + id);
  await api("orders", submit, cookie, 409);
  assert.equal((await api("cart", null, cookie)).items.length, 0);
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM inventory_movements WHERE reason='sale'",
      )
    ).n,
    1,
  );
});

test("mail verification, cookie, profile, password rotation, logout, reset, expiry and deletion", async (t) => {
  const { api, db, create, link } = await setup(t);
  await api("signup", { name: "Test", email, dob: "2002-05-23" });
  await api("verify", { token: link(), password: "too short" }, "", 400);
  const first = await api("verify", { token: link(), password });
  assert.match(first.flags, /HttpOnly; SameSite=Lax/);
  assert.match(
    (await db.one("SELECT password FROM users")).password,
    /^argon2id-v1/,
  );
  await api("verify", { token: link(), password }, "", 400);
  await api(
    "signup",
    { name: "Other", dob: "2007-08-19", email: email.toUpperCase() },
    "",
    409,
  );
  await api(
    "login",
    { email, name: "Wrong", dob: "2000-02-29", password: "incorrect" },
    "",
    403,
  );
  const second = await api("login", {
    email,
    password,
    name: "Test",
    dob: "2002-05-23",
  });
  await api("logout", {}, second.cookie);
  assert.equal((await api("session", null, second.cookie)).user, null);
  assert.equal(
    (
      await api(
        "profile",
        { name: " Updated ", dob: "2001-11-11" },
        first.cookie,
      )
    ).user.name,
    "Updated",
  );
  await api("password", { current: "wrong", password }, first.cookie, 403);
  const changed = await api(
    "password",
    { current: password, password: password + "!" },
    first.cookie,
  );
  await api("orders", null, first.cookie, 401);
  await api("forgot", { email });
  await api("reset", { token: link(), password });
  await api("reset", { token: link(), password }, "", 400);
  await api("orders", null, changed.cookie, 401);
  const third = await api("login", {
    email,
    password,
    name: "Test",
    dob: "2002-05-23",
  });
  await db.run("UPDATE sessions SET expires=0");
  await api("orders", null, third.cookie, 401);
  const fourth = await api("login", {
    email,
    password,
    name: "Test",
    dob: "2002-05-23",
  });
  await api("delete", { current: password }, fourth.cookie);
  await api("orders", null, fourth.cookie, 401);
  assert.equal((await db.one("SELECT count(*) AS n FROM users")).n, 0);
});
test("only a successful login updates the account's private date of birth and display name", async (t) => {
  const { api, db, link, outbox } = await setup(t);
  for (const dob of [undefined, 24, "2023-02-29", "2999-03-05"]) {
    await api("signup", { name: "Sample", email, dob }, "", 400);
  }
  assert.equal(outbox.length, 0);
  await api("signup", { name: "Sample", email, dob: "2007-08-19" });
  const first = await api("verify", { token: link(), password });
  assert.equal("age" in first.user, false);
  assert.equal(first.user.dob, "2007-08-19");
  const login = { email, password, name: "  Mira Singh  ", dob: "2005-04-03" };
  await api("login", { ...login, password: "incorrect" }, "", 403);
  await api("login", { ...login, dob: "3e1" }, "", 400);
  await api("login", { ...login, name: " " }, "", 400);
  await api("profile", { name: "Mira", dob: -1 }, first.cookie, 400);
  assert.deepEqual(await db.one("SELECT name, dob FROM users"), {
    name: "Sample",
    dob: "2007-08-19",
  });
  // Existing profiles created before the migration have no dob.
  await db.run("UPDATE users SET dob=NULL");
  const next = await api("login", login);
  assert.equal(next.user.name, "Mira Singh");
  assert.equal(next.user.dob, "2005-04-03");
  assert.deepEqual((await api("session", null, next.cookie)).user, next.user);
  assert.equal((await api("session")).user, null);
  await api("profile", { name: "Mira", dob: "2004-10-14" }, next.cookie);
  assert.equal(
    (await api("session", null, next.cookie)).user.dob,
    "2004-10-14",
  );
  await api("forgot", { email });
  assert.equal(
    (await db.one("SELECT dob FROM links WHERE purpose='reset'")).dob,
    null,
  );
});
test("server pricing, cross-user isolation and cascading deletion", async (t) => {
  const { api, create, db } = await setup(t);
  const a = await create(email),
    b = await create("other@example.test");
  const order = { items: [{ id: "976", qty: 2, price: 1 }], method: "cod" };
  await api("orders", order, "", 401);
  await api(
    "orders",
    { ...order, items: [{ id: "976", qty: -1 }] },
    a.cookie,
    400,
  );
  const { id } = await api("orders", order, a.cookie);
  assert.equal(
    (await api("orders?id=" + id, null, a.cookie)).orders[0].total,
    99980,
  );
  assert.deepEqual((await api("orders?id=" + id, null, b.cookie)).orders, []);
  await api("delete", { current: password }, a.cookie);
  assert.equal((await db.one("SELECT count(*) AS n FROM orders")).n, 0);
});
test("validation, message storage, link expiry, cross-site rejection and rate limits", async (t) => {
  const { db, api, link } = await setup(t);
  await api("contact", { name: " ", email, message: "hello" }, "", 400);
  await api("contact", { name: "Test", email, message: "hello" });
  assert.equal((await db.one("SELECT message FROM messages")).message, "hello");
  await api(
    "signup",
    { name: "Test", email, dob: "2002-05-23" },
    "",
    403,
    "https://other.example",
  );
  await api("signup", { name: "Test", email, dob: "2002-05-23" });
  await db.run("UPDATE links SET expires=0");
  await api("verify", { token: link(), password }, "", 400);
  for (let i = 0; i < 8; i++)
    await api(
      "login",
      { email, password, name: "Test", dob: "2002-05-23" },
      "",
      403,
    );
  await api(
    "login",
    { email, password, name: "Test", dob: "2002-05-23" },
    "",
    429,
  );
});
test("cart migration ignores bogus rows and merges by stock ID", () => {
  const rows = restoreCart([
    null,
    { id: "976", price: 2, qty: 1 },
    { id: "976", qty: -4 },
    { image: "https://example.test/EA_976", qty: 2 },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].qty, 3);
  assert.equal(rows[0].price, 49990);
});
test("one-time links remain single use during simultaneous submissions", async (t) => {
  const { api, link } = await setup(t);
  await api("signup", { email, name: "User", dob: "2005-04-03" });
  const data = { token: link(), password };
  const outcomes = await Promise.allSettled([
    api("verify", data),
    api("verify", data),
  ]);
  assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
  assert.match(
    outcomes.find((o) => o.status === "rejected").reason.message,
    /expired or was already used/,
  );
});
test("Google redirect and PKCE callback with stubbed provider, no live network", async (t) => {
  const { google } = await import("../server/google.js");
  const { digest } = await import("../server/security.js");
  const keys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    before = keys.map((k) => process.env[k]);
  process.env.GOOGLE_CLIENT_ID = "test-client";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  t.after(() =>
    keys.forEach((k, i) => {
      if (before[i]) process.env[k] = before[i];
      else delete process.env[k];
    }),
  );
  let url, cookie;
  const res = {
    setHeader(name, v) {
      cookie = v;
    },
    writeHead(status, headers) {
      url = new URL(headers.Location);
      return { end() {} };
    },
  };
  await google(
    { headers: {} },
    res,
    new URL("https://example.test/api/google"),
    true,
  );
  assert.equal(url.origin, "https://accounts.google.com");
  assert.match(cookie, /HttpOnly.*Secure/);
  const req = { headers: { cookie: cookie.split(";")[0] } };
  await assert.rejects(
    google(
      req,
      res,
      new URL("https://example.test/api/google/callback?code=fake&state=other"),
      true,
    ),
  );
  const callback = new URL(
    "https://example.test/api/google/callback?code=fake&state=" +
      url.searchParams.get("state"),
  );
  t.mock.method(globalThis, "fetch", async (endpoint, opts) => {
    if (endpoint === "https://oauth2.googleapis.com/token") {
      assert.equal(
        digest(opts.body.get("code_verifier")),
        url.searchParams.get("code_challenge"),
      );
      return Response.json({ access_token: "test" });
    }
    assert.equal(endpoint, "https://openidconnect.googleapis.com/v1/userinfo");
    assert.equal(opts.headers.Authorization, "Bearer test");
    return Response.json({
      sub: "example",
      email,
      email_verified: true,
      name: "Test",
    });
  });
  const user = await google(req, res, callback, true);
  assert.equal(user.email, email);
});

test("Google rejects unverified email and never takes over an existing password account", async (t) => {
  const { db, create, origin } = await setup(t);
  const local = await create(email);
  const { accountDestination } =
    await import("../src/utils/accountDestination.js");
  for (const input of [
    "//elsewhere.test",
    "https://elsewhere.test",
    "/login",
    "/checkout/../not-a-page",
    "/checkout\\other",
    "/orders\r\nLocation: other",
  ])
    assert.equal(accountDestination(input), "/account");
  assert.equal(
    accountDestination("/history?tab=requests"),
    "/history?tab=requests",
  );
  const keys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];
  const before = keys.map((k) => process.env[k]);
  process.env.GOOGLE_CLIENT_ID = "test-web";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  t.after(() =>
    keys.forEach((k, i) => {
      if (before[i] === undefined) delete process.env[k];
      else process.env[k] = before[i];
    }),
  );
  const send = globalThis.fetch;
  let verified = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token")
      return Response.json({ access_token: "test" });
    if (url === "https://openidconnect.googleapis.com/v1/userinfo")
      return Response.json({
        sub: "another-account",
        name: "Google user",
        email,
        email_verified: verified,
      });
    throw Error("Unexpected provider request");
  });
  async function attempt() {
    const start = await send(
      origin + "/api/google?mode=signup&returnTo=%2Fcheckout",
      { redirect: "manual" },
    );
    const state = new URL(start.headers.get("location")).searchParams.get(
      "state",
    );
    const res = await send(
      origin + "/api/google/callback?code=example&state=" + state,
      {
        redirect: "manual",
        headers: { cookie: start.headers.get("set-cookie").split(";")[0] },
      },
    );
    assert.equal(res.status, 303);
    assert.doesNotMatch(res.headers.get("set-cookie") || "", /cv_session=/);
    return res.headers.get("location");
  }
  assert.equal(await attempt(), "/signup?error=google&returnTo=%2Fcheckout");
  verified = true;
  assert.equal(await attempt(), "/signup?error=existing&returnTo=%2Fcheckout");
  const rows = await db.all("SELECT id, google FROM users");
  assert.deepEqual(rows, [{ id: local.user.id, google: null }]);
});

test("MySQL cart snapshots, stale revisions, order lines and ownership", async (t) => {
  const { api, create, db } = await setup(t);
  const a = await create(email),
    b = await create("other@example.test");
  for (const route of [
    "cart",
    "market",
    "history?kind=cart",
    "history?kind=listings",
  ])
    await api(route, null, "", 401);
  const cart = {
    revision: 0,
    action: "addItem",
    items: [{ id: "976", qty: 1, price: 1 }],
    savedItems: [{ id: "1086", qty: 1 }],
  };
  const { revision } = await api("cart", cart, a.cookie);
  assert.equal(revision, 1);
  await api("cart", cart, a.cookie, 409);
  await api("cart", { ...cart, accountId: a.user.id }, b.cookie, 409);
  await api(
    "cart",
    { ...cart, revision: 1, items: [{ id: "976", qty: 500 }] },
    a.cookie,
    400,
  );
  assert.equal((await api("cart", null, a.cookie)).items[0].price, 49990);
  assert.equal((await api("cart", null, b.cookie)).items.length, 0);
  const submit = { revision: 1, method: "cod", items: cart.items };
  const order = await api("orders", submit, a.cookie);
  await api("orders", submit, a.cookie, 409);
  const latest = await api("cart", null, a.cookie);
  assert.equal(latest.items.length, 0);
  assert.equal(latest.savedItems.length, 1);
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM order_items")).n, 1);
  const log = await api("history?kind=cart", null, a.cookie);
  assert.equal(log.events[0].snapshot.orderId, order.id);
  assert.equal(log.events[1].snapshot.items[0].price, 49990);
  assert.deepEqual((await api("history?kind=cart", null, b.cookie)).events, []);
  await api("delete", { current: password }, a.cookie);
  for (const table of [
    "cart_history",
    "cart_items",
    "order_items",
    "order_events",
    "orders",
  ])
    assert.equal((await db.one("SELECT COUNT(*) AS n FROM " + table)).n, 0);
  const movement = await db.one(
    "SELECT order_id,balance FROM inventory_movements WHERE reason='sale'",
  );
  assert.deepEqual(movement, { order_id: null, balance: 98 });
});
test("MySQL catalog preserves stock and prices, prevents stale checkout and records order activity", async (t) => {
  const { api, create, db } = await setup(t);
  const { cookie } = await create(email);
  const items = [{ id: "976", qty: 2, price: 1 }];
  await db.run("UPDATE products SET price=25000 WHERE id='976'");
  await db.transaction((tx) => changeStock(tx, "976", -97));
  await assert.rejects(
    db.transaction((tx) => changeStock(tx, "976", -3)),
    /Invalid stock/,
  );
  await seedCatalog(db);
  const { products } = await api("catalog");
  const ps5 = products.find((p) => p.id === "976");
  await verifyInventory(db);
  assert.equal(ps5.price, 25000);
  assert.equal(ps5.available, 2);
  await api(
    "cart",
    { items, savedItems: [], action: "addItem", revision: 0 },
    cookie,
  );
  assert.equal((await api("cart", null, cookie)).items[0].price, 25000);
  const order = { items, method: "card", revision: 1, expectedTotal: 50000 };
  await api("orders", { ...order, expectedTotal: 99980 }, cookie, 409);
  await db.run("UPDATE products SET active=0 WHERE id='976'");
  await api("orders", order, cookie, 409);
  assert.equal((await api("cart", null, cookie)).revision, 1);
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM orders")).n, 0);
  await db.run("UPDATE products SET active=1 WHERE id='976'");
  const { id } = await api("orders", order, cookie);
  await db.run("UPDATE products SET price=50000 WHERE id='976'");
  await seedCatalog(db);
  const saved = (await api("orders?id=" + id, null, cookie)).orders[0];
  assert.equal(saved.total, 50000);
  assert.equal(saved.status, "Order saved");
  await db.run(
    "UPDATE orders SET status=? WHERE id=?",
    "Simulated payment",
    id,
  );
  assert.equal(
    (await api("orders?id=" + id, null, cookie)).orders[0].status,
    "Order saved",
  );
  assert.deepEqual(
    saved.events.map((e) => e.event),
    ["placed"],
  );
  assert.equal(
    (await api("history?kind=cart", null, cookie)).events[1].snapshot.items[0]
      .price,
    25000,
  );
  const rows = await db.all(
    "SELECT reason,delta,balance FROM inventory_movements WHERE product_id='976' ORDER BY id",
  );
  assert.deepEqual(rows, [
    { reason: "opening", delta: 99, balance: 99 },
    { reason: "adjustment", delta: -97, balance: 2 },
    { reason: "sale", delta: -2, balance: 0 },
  ]);
  await verifyInventory(db);
  await db.run("UPDATE inventory SET available=1 WHERE product_id='976'");
  await assert.rejects(verifyInventory(db), /movement history for 976/);
});
test("two buyers racing for one unit can only complete one entire order", async (t) => {
  const { api, create, db } = await setup(t);
  const a = await create(email),
    b = await create("other@example.test");
  await db.transaction((tx) => changeStock(tx, "976", -98));
  const items = [
    { id: "976", qty: 1 },
    { id: "1086", qty: 2 },
  ];
  const buy = (cookie, lines) =>
    api(
      "orders",
      { items: lines, method: "cod", revision: 0 },
      cookie,
      [200, 409],
    );
  const results = await Promise.all([
    buy(a.cookie, items),
    buy(b.cookie, [...items].reverse()),
  ]);
  assert.deepEqual(results.map((r) => r.httpStatus).sort(), [200, 409]);
  assert.match(results.find((r) => r.httpStatus === 409).error, /out of stock/);
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM orders")).n, 1);
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM cart_history")).n, 1);
  assert.equal(
    (await db.one("SELECT available FROM inventory WHERE product_id='976'"))
      .available,
    0,
  );
  assert.equal(
    (await db.one("SELECT available FROM inventory WHERE product_id='1086'"))
      .available,
    97,
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM inventory_movements WHERE reason='sale'",
      )
    ).n,
    2,
  );
});
test("MySQL sale and rental histories preserve events and private, server-priced requests", async (t) => {
  const { api, create, db } = await setup(t);
  const a = await create(email),
    b = await create("other@example.test");
  const createSale = {
    kind: "sale",
    action: "created",
    item: {
      name: "Demo",
      category: "Games",
      price: 123,
      description: "Sample gear",
      condition: "Good",
    },
  };
  const urls = [
    "https://example.test/front.jpg",
    "https://example.test/back.jpg",
  ];
  for (const images of [
    [urls[0], "http://invalid.test/file"],
    Array.from({ length: 7 }, (_, i) => urls[0] + i),
    ["/api/photo?id=unowned"],
    ["data:image/jpeg;base64,aGVsbG8="],
  ]) {
    await api(
      "listings",
      { ...createSale, item: { ...createSale.item, images } },
      a.cookie,
      400,
    );
  }
  const sale = await api(
    "listings",
    { ...createSale, item: { ...createSale.item, image: urls[0] } },
    a.cookie,
  );
  assert.deepEqual(sale.images, [urls[0]]);
  const update = {
    kind: "sale",
    id: sale.id,
    action: "updated",
    item: { ...createSale.item, price: 456 },
  };
  await api("listings", update, b.cookie, 404);
  await api(
    "listings",
    { ...update, item: { ...update.item, image: "javascript:void(0)" } },
    a.cookie,
    400,
  );
  await api(
    "listings",
    { ...update, item: { ...update.item, images: urls } },
    a.cookie,
  );
  assert.deepEqual((await api("market", null, a.cookie)).sales[0].images, urls);
  await api("listings", { ...update, action: "sold" }, a.cookie);
  await api("listings", { ...update, action: "deleted" }, a.cookie);
  const listing = await api(
    "listings",
    {
      kind: "rental",
      action: "created",
      item: {
        consoleName: "Sample Switch",
        images: urls,
        type: "Switch",
        condition: "Good",
        city: "Karnal",
        ownerName: "Owner",
        hourlyRate: 175,
        extraControllerPrice: 50,
        deposit: 700,
        minHours: 2,
        includedControllers: 1,
        delivery: "Both",
        phone: "discard-me",
      },
    },
    a.cookie,
  );
  const booking = {
    listingId: listing.id,
    renterDate: "2099-04-17",
    hours: 3,
    extraControllers: 2,
    total: 1,
    phone: "discard-me",
  };
  assert.deepEqual(listing.images, urls);
  await api(
    "requests",
    { ...booking, listingId: "RENT-SEED-1" },
    a.cookie,
    404,
  );
  await api("requests", booking, b.cookie, 404);
  await api("requests", { ...booking, hours: 1 }, a.cookie, 400);
  await api(
    "requests",
    { ...booking, renterDate: "2021-02-30" },
    a.cookie,
    400,
  );
  const request = await api("requests", booking, a.cookie);
  assert.equal(request.total, 625);
  assert.equal(request.deposit, 700);
  assert.equal((await api("market", null, a.cookie)).rentals[0].id, listing.id);
  await api(
    "listings",
    { kind: "rental", id: listing.id, action: "deleted" },
    a.cookie,
  );
  await api("requests", booking, a.cookie, 404);
  const market = await api("market", null, a.cookie);
  assert.equal(market.sales.length + market.rentals.length, 0);
  assert.deepEqual(await db.all("SELECT id FROM listing_photos"), []);
  assert.equal(market.requests[0].total, 625);
  assert.equal((await api("market", null, b.cookie)).requests.length, 0);
  const log = await api("history?kind=listings", null, a.cookie);
  assert.deepEqual(
    log.events.map((e) => e.action),
    ["deleted", "created", "deleted", "sold", "updated", "created"],
  );
  assert.equal(log.events.at(-1).snapshot.price, 123);
  assert.equal(log.events.at(-2).snapshot.price, 456);
  assert.ok(!JSON.stringify([log, market]).includes("discard-me"));
  await api("delete", { current: password }, a.cookie);
  for (const table of [
    "rental_requests",
    "rental_listings",
    "sale_listings",
    "listing_history",
  ])
    assert.equal((await db.one("SELECT COUNT(*) AS n FROM " + table)).n, 0);
});

test("signup checks the 13+ cutoff before sending mail and again at verification", async (t) => {
  const { api, db, link, outbox } = await setup(t);
  const { max } = (
    await import("../src/utils/validators.js")
  ).birthDateBounds();
  const tooYoung = new Date(Date.parse(max) + 86400000)
    .toISOString()
    .slice(0, 10);
  const data = { email, name: "Test", dob: tooYoung };
  const denied = await api("signup", data, "", 400);
  assert.match(denied.error, /at least 13/);
  assert.equal(outbox.length, 0);
  await api("signup", { ...data, dob: max });
  await db.run("UPDATE links SET dob=?", tooYoung);
  await api("verify", { token: link(), password }, "", 400);
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM users")).n, 0);
  await db.run("UPDATE links SET dob=?", max);
  const { cookie, user } = await api("verify", { token: link(), password });
  assert.equal(user.dob, max);
  await api("profile", data, cookie, 400);
  await api("login", { ...data, password }, "", 400);
  assert.equal((await api("session", null, cookie)).user.dob, max);
});

test("uploaded photos are private, survive edits, and are removed with the listing", async (t) => {
  const { api, create, origin } = await setup(t);
  const owner = await create(email),
    other = await create("other@example.test");
  const { readFileSync } = await import("node:fs");
  const jpeg = readFileSync(
    new URL("../artwork/consolePh.jpg", import.meta.url),
  );
  const link = "https://example.test/back.jpg";
  const item = {
    name: "Test console",
    category: "Consoles",
    price: 100,
    description: "Console",
    condition: "Good",
  };
  const listing = await api(
    "listings",
    {
      kind: "sale",
      action: "created",
      item: {
        ...item,
        images: ["data:image/jpeg;base64," + jpeg.toString("base64"), link],
      },
    },
    owner.cookie,
  );
  const photo = listing.images[0];
  assert.ok(photo.startsWith("/api/photo?id="));
  const get = async (cookie) => fetch(origin + photo, { headers: { cookie } });
  assert.equal((await get(other.cookie)).status, 404);
  const response = await get(owner.cookie);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), jpeg);
  await api(
    "listings",
    {
      kind: "sale",
      action: "updated",
      id: listing.id,
      item: { ...item, images: [link, photo] },
    },
    owner.cookie,
  );
  const { sales } = await api("market", null, owner.cookie);
  assert.deepEqual(sales[0].images, [link, photo]);
  await api(
    "listings",
    { kind: "sale", action: "deleted", id: listing.id },
    owner.cookie,
  );
  assert.equal((await get(owner.cookie)).status, 404);
});
