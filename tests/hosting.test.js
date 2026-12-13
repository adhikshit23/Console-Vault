import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createHostedHandler } from "../server/hosting.js";
import { testDatabase } from "./mysql.js";
import { connectionOptions } from "../server/database.js";
import { verifyInventory } from "../server/inventory.js";
import { privatePages, pages, itemPages } from "../src/data/routes.js";

const origin = "https://consolevault.example";

test("Workbench script creates a complete empty store and can be run twice", async (t) => {
  const sql = readFileSync(
    new URL("../docs/ConsoleVault-setup.sql", import.meta.url),
    "utf8",
  );
  const db = await testDatabase({ setupSql: sql + "\n" + sql });
  t.after(() => db.close());
  await verifyInventory(db);
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM users")).n, 0);
  assert.equal(
    (await db.one("SELECT COUNT(*) AS n FROM inventory_movements")).n,
    26,
  );
  assert.equal((await db.one("SELECT COUNT(*) AS n FROM products")).n, 26);
});

async function site(t, options) {
  const handler = createHostedHandler({ origin, ...options });
  const server = createServer(async (req, res) => {
    req.headers.host = new URL(origin).host;
    // Exercise both an already-parsed platform request and a normal stream.
    if (req.headers["x-test-parsed"]) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      req.body = JSON.parse(Buffer.concat(chunks).toString());
    }
    await handler(req, res);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port;
  return (path, data, cookie = "", parsed = true) =>
    fetch(base + path, {
      method: data ? "POST" : "GET",
      redirect: "manual",
      headers: {
        origin,
        cookie,
        "content-type": "application/json",
        ...(data && parsed ? { "x-test-parsed": "yes" } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
}

test("Vercel routes send deep links to the app and keep API and asset responses separate", () => {
  const { rewrites } = JSON.parse(
    readFileSync(new URL("../vercel.json", import.meta.url)),
  );
  const app = new RegExp(
    "^" + rewrites.find((r) => r.destination === "/index.html").source + "$",
  );
  for (const slug of [
    ...Object.keys(pages),
    ...Object.keys(privatePages),
    ...itemPages.keys(),
  ]) {
    assert.match("/" + slug, app);
  }
  for (const path of [
    "/api/session",
    "/api/google/callback",
    "/assets/index.js",
    "/products/976.webp",
    "/robots.txt",
    "/sitemap.xml",
  ])
    assert.doesNotMatch(path, app);
  assert.equal(
    rewrites.find((r) => r.source === "/api/:__route(.*)").destination,
    "/api/store?__route=:__route",
  );
});

test("hosted function serves sessions, JSON posts, verified cookies and the existing MySQL account", async (t) => {
  const db = await testDatabase();
  const delivery = [];
  let pools = 0;
  const get = await site(t, {
    openDatabase: () => {
      pools++;
      return db;
    },
    send: async (message) => delivery.push(message),
  });
  t.after(() => db.close());
  const session = await get("/api/store?__route=session");
  assert.equal(session.status, 200);
  assert.equal((await session.json()).user, null);
  assert.equal((await (await get("/api/catalog")).json()).products.length, 26);
  const email = "hosting@example.test";
  const password = "Local checkout test 123";
  const signup = await get("/api/store?__route=signup", {
    email,
    name: "Demo",
  });
  assert.equal(signup.status, 200);
  const reset = new URL(delivery[0].url);
  assert.equal(reset.origin, origin);
  const verify = await get(
    "/api/verify",
    { token: reset.hash.slice(1), password },
    "",
    false,
  );
  assert.equal(verify.status, 200);
  const cookie = verify.headers.get("set-cookie");
  assert.match(cookie, /^__Host-cv_session=.*HttpOnly; SameSite=Lax;.*Secure/);
  const signedIn = await get("/api/session", null, cookie.split(";")[0]);
  assert.equal((await signedIn.json()).user.email, email);
  const login = await get("/api/store?__route=login", { email, password });
  assert.equal(login.status, 200);
  const history = await get(
    "/api/store?__route=history&kind=cart",
    null,
    login.headers.get("set-cookie").split(";")[0],
  );
  assert.equal(history.status, 200);
  assert.equal(
    (await get("/api/login", { email, password: "x".repeat(16400) })).status,
    413,
  );
  assert.equal(pools, 1);
});

test("a missing hosted DB returns clear JSON, while discovery files remain available", async (t) => {
  t.mock.method(console, "error", () => {});
  const get = await site(t, {
    openDatabase: () => {
      throw Error("private-config");
    },
  });
  const res = await get("/api/session");
  assert.equal(res.status, 503);
  assert.match(res.headers.get("content-type"), /application\/json/);
  assert.doesNotMatch(await res.text(), /private-config/);
  assert.match(
    await (await get("/robots.txt")).text(),
    /https:\/\/consolevault.example\/sitemap.xml/,
  );
  assert.match(
    await (await get("/api/store?__route=sitemap.xml")).text(),
    /<urlset/,
  );
});

test("hosted MySQL accepts a PEM or system roots with hostname checks enabled", () => {
  Object.assign(process.env, {
    HOSTED_TEST_HOST: "db.example",
    HOSTED_TEST_USER: "test",
    HOSTED_TEST_PASSWORD: "test",
  });
  const config = () => connectionOptions("HOSTED_TEST_");
  assert.throws(config, /SSL_CA/);
  process.env.HOSTED_TEST_SSL_CA = "system";
  assert.deepEqual(config().ssl, {
    rejectUnauthorized: true,
    verifyIdentity: true,
  });
  process.env.HOSTED_TEST_SSL_CA = "-----BEGIN CERTIFICATE-----\\nexample";
  assert.equal(config().ssl.ca, "-----BEGIN CERTIFICATE-----\nexample");
});
