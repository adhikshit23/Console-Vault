import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { database } from "../server/database.js";
import { createApi } from "../server/api.js";
import { restoreCart } from "../src/utils/product.js";

async function setup(t) {
  const db = database(":memory:"),
    outbox = [];
  const server = createServer(
    createApi({ db, send: (mail) => outbox.push(mail), origin: "" }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    db.close();
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  async function api(route, data, cookie = "", status = 200, source = origin) {
    const res = await fetch(origin + "/api/" + route, {
      headers: { "Content-Type": "application/json", origin: source, cookie },
      method: data ? "POST" : "GET",
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await res.json();
    assert.equal(res.status, status, route + " " + JSON.stringify(result));
    return {
      ...result,
      cookie: res.headers.get("set-cookie")?.split(";")[0],
      flags: res.headers.get("set-cookie"),
    };
  }
  async function create(email) {
    await api("signup", { name: "Test", email });
    return api("verify", { token: link(), password });
  }
  const link = () => new URL(outbox.at(-1).url).hash.slice(1);
  return { db, api, create, link, outbox };
}
const email = "test@example.test",
  password = "A long test password 42";
test("mail verification, cookie, profile, password rotation, logout, reset, expiry and deletion", async (t) => {
  const { api, db, create, link } = await setup(t);
  await api("signup", { name: "Test", email });
  await api("verify", { token: link(), password: "too short" }, "", 400);
  const first = await api("verify", { token: link(), password });
  assert.match(first.flags, /HttpOnly; SameSite=Lax/);
  assert.match(
    db.prepare("SELECT password FROM users").get().password,
    /^argon2id-v1/,
  );
  await api("verify", { token: link(), password }, "", 400);
  await api("signup", { name: "Other", email: email.toUpperCase() }, "", 409);
  await api("login", { email, password: "incorrect" }, "", 403);
  const second = await api("login", { email, password });
  await api("logout", {}, second.cookie);
  assert.equal((await api("session", null, second.cookie)).user, null);
  assert.equal(
    (await api("profile", { name: " Updated " }, first.cookie)).user.name,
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
  const third = await api("login", { email, password });
  db.exec("UPDATE sessions SET expires=0");
  await api("orders", null, third.cookie, 401);
  const fourth = await api("login", { email, password });
  await api("delete", { current: password }, fourth.cookie);
  await api("orders", null, fourth.cookie, 401);
  assert.equal(db.prepare("SELECT count(*) AS n FROM users").get().n, 0);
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
  assert.equal(db.prepare("SELECT count(*) AS n FROM orders").get().n, 0);
});
test("validation, message storage, link expiry, cross-site rejection and rate limits", async (t) => {
  const { db, api, link } = await setup(t);
  await api("contact", { name: " ", email, message: "hello" }, "", 400);
  await api("contact", { name: "Test", email, message: "hello" });
  assert.equal(
    db.prepare("SELECT message FROM messages").get().message,
    "hello",
  );
  await api(
    "signup",
    { name: "Test", email },
    "",
    403,
    "https://other.example",
  );
  await api("signup", { name: "Test", email });
  db.exec("UPDATE links SET expires=0");
  await api("verify", { token: link(), password }, "", 400);
  for (let i = 0; i < 8; i++) await api("login", { email, password }, "", 403);
  await api("login", { email, password }, "", 429);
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
  await api("signup", { email, name: "User" });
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
