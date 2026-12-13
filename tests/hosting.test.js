import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";
import {
  createHostedHandler,
  hostedDatabaseOptions,
} from "../server/hosting.js";
import { testDatabase } from "./mysql.js";
import { connectionOptions, database } from "../server/database.js";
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
    dob: "2000-02-29",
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
  const login = await get("/api/store?__route=login", {
    email,
    password,
    name: "Demo User",
    dob: "2005-04-03",
  });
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

test("Vercel Google routes keep the callback, cookies and return destination across rewrites", async (t) => {
  const db = await testDatabase();
  t.after(() => db.close());
  const get = await site(t, { openDatabase: () => db });
  const keys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];
  const saved = keys.map((key) => process.env[key]);
  t.after(() =>
    keys.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    }),
  );
  process.env.GOOGLE_CLIENT_ID = "test-web";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  const send = globalThis.fetch;
  const callback = origin + "/api/google/callback";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token") {
      assert.equal(options.body.get("redirect_uri"), callback);
      assert.equal(options.body.get("code"), "test-code");
      return Response.json({ access_token: "test-token" });
    }
    if (url === "https://openidconnect.googleapis.com/v1/userinfo")
      return Response.json({
        sub: "web-account",
        name: "Test user",
        email: "hosted@example.test",
        email_verified: true,
      });
    if (url.startsWith("http://127.0.0.1:")) return send(url, options);
    throw Error("Unexpected provider request");
  });
  const start = await get(
    "/api/store?__route=google&mode=signup&returnTo=%2Fcheckout",
  );
  assert.equal(start.status, 302);
  const target = new URL(start.headers.get("location"));
  assert.equal(target.origin, "https://accounts.google.com");
  assert.equal(target.searchParams.get("redirect_uri"), callback);
  const cookie = start.headers.get("set-cookie");
  assert.match(cookie, /^__Host-cv_oauth=.*HttpOnly; SameSite=Lax;.*Secure/);
  const result = await get(
    "/api/store?__route=google%2Fcallback&code=test-code&state=" +
      target.searchParams.get("state"),
    null,
    cookie.split(";")[0],
  );
  assert.equal(result.status, 303);
  assert.equal(
    result.headers.get("location"),
    "/signup?google=finish&returnTo=%2Fcheckout",
  );
  const cookies = result.headers.getSetCookie();
  assert.match(cookies[0], /^__Host-cv_oauth=;.*Max-Age=0/);
  assert.match(
    cookies[1],
    /^__Host-cv_signup=.*HttpOnly; SameSite=Lax;.*Secure/,
  );
  const pending = cookies[1].split(";")[0];
  const state = await (await get("/api/session", null, pending)).json();
  assert.equal(state.user, null);
  const details = { name: "Test user", email: "hosted@example.test" };
  assert.deepEqual(state.googleSignup, details);
  const finish = (dob) =>
    get("/api/store?__route=googlesignup", { ...details, dob }, pending);
  assert.equal((await finish("2020-01-01")).status, 400);
  assert.equal((await db.all("SELECT id FROM users")).length, 0);
  const created = await finish("2000-03-03");
  assert.equal(created.status, 200);
  assert.equal((await finish("2000-03-03")).status, 400);
  const sessionCookie = created.headers.getSetCookie()[0];
  assert.match(
    sessionCookie,
    /^__Host-cv_session=.*HttpOnly; SameSite=Lax;.*Secure/,
  );
  const session = await get("/api/session", null, sessionCookie.split(";")[0]);
  assert.equal((await session.json()).user.email, "hosted@example.test");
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
  const google = await get(
    "/api/store?__route=google&mode=signup&returnTo=%2Fcheckout",
  );
  assert.equal(google.status, 303);
  assert.equal(
    google.headers.get("location"),
    "/signup?error=offline&returnTo=%2Fcheckout",
  );
  const callback = await get(
    "/api/google/callback?code=private-code&state=private-state",
  );
  assert.equal(callback.headers.get("location"), "/login?error=offline");
  assert.equal(callback.headers.get("referrer-policy"), "no-referrer");
  assert.match(
    await (await get("/robots.txt")).text(),
    /https:\/\/consolevault.example\/sitemap.xml/,
  );
  assert.match(
    await (await get("/api/store?__route=sitemap.xml")).text(),
    /<urlset/,
  );
});

test("hosted MySQL bounds each pool and releases idle connections", (t) => {
  const createPool = t.mock.method(mysql, "createPool", () => ({}));
  database(
    hostedDatabaseOptions({ MYSQL_URL: "mysql://app:test@sql.example/cv" }),
  );
  const [options] = createPool.mock.calls[0].arguments;
  assert.equal(options.connectionLimit, 3);
  assert.equal(options.maxIdle, 1);
  assert.equal(options.idleTimeout, 15000);
  assert.equal(options.connectTimeout, 20000);
  assert.equal(options.waitForConnections, true);
});

test("hosted MySQL URLs handle encoded credentials and always verify the server", () => {
  const MYSQL_URL =
    "mysql://store%40app:p%23%25%40@sql.example:25060/cv?ssl=false";
  const config = hostedDatabaseOptions({ MYSQL_URL });
  assert.equal(config.host, "sql.example");
  assert.equal(config.user, "store@app");
  assert.equal(config.password, "p#%@");
  assert.equal(config.database, "cv");
  assert.equal(config.port, 25060);
  assert.deepEqual(config.ssl, {
    rejectUnauthorized: true,
    verifyIdentity: true,
  });
  const pem = "-----BEGIN CERTIFICATE-----\nexample";
  assert.equal(
    hostedDatabaseOptions({ MYSQL_URL, MYSQL_SSL_CA: pem }).ssl.ca,
    pem,
  );
  assert.deepEqual(
    hostedDatabaseOptions({
      MYSQL_HOST: "sql.example",
      MYSQL_USER: "store@app",
      MYSQL_PASSWORD: "p#%@",
      MYSQL_DATABASE: "cv",
      MYSQL_PORT: "25060",
    }),
    config,
  );
  for (const invalid of [
    "invalid-secret",
    "postgres://cv:secret@sql.example/cv",
    "mysql://cv:secret@sql.example",
    "mysql://cv:secret@127.0.0.1/cv",
    "mysql://cv:secret@sql.example/one%2Ftwo",
    "mysql://cv@sql.example/cv",
  ]) {
    assert.throws(
      () => hostedDatabaseOptions({ MYSQL_URL: invalid }),
      (error) => !error.message.includes("secret"),
    );
  }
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
