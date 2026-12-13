import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import { database } from "./database.js";
import { mailer } from "./mail.js";
import { google, googleFlow, enabled } from "./google.js";
import {
  cookie,
  readCookie,
  token,
  digest,
  clean,
  correct,
  hash,
  requireThat,
} from "./security.js";
import { validEmail, passwordIssue } from "../src/utils/validators.js";
import { checkout, orders, readCart, saveCart } from "./cart.js";
import { catalog } from "./inventory.js";
import { market, book, changeListing, history } from "./marketplace.js";

const lifetime = 7 * 24 * 3600;
const invalidLink =
  "This link has expired or was already used. Request a new one.";
const loginError = "Email or password is incorrect.";
const existing = "Email already registered. Sign in or reset your password.";
function emailOf(value) {
  const email = clean(value, "email", 254).toLowerCase();
  requireThat(validEmail(email), "Enter a valid email address.");
  return email;
}
function profileFields(data) {
  const name = clean(data.name, "display name", 80);
  const age =
    typeof data.age === "string" && /^\d{1,3}$/.test(data.age)
      ? Number(data.age)
      : data.age;
  requireThat(
    Number.isInteger(age) && age >= 1 && age <= 125,
    "Enter your age in whole years from 1 to 125.",
  );
  return { name, age };
}
async function body(req) {
  requireThat(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    "JSON required.",
    415,
  );
  let data;
  try {
    // Vercel can supply parsed JSON. Local Node and Vite provide a stream.
    requireThat(
      Number(req.headers["content-length"] || 0) <= 16384,
      "Request is too large.",
      413,
    );
    if (req.body !== undefined) {
      data = req.body;
      requireThat(
        Buffer.byteLength(JSON.stringify(data)) <= 16384,
        "Request is too large.",
        413,
      );
    } else {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        requireThat(size <= 16384, "Request is too large.", 413);
        chunks.push(chunk);
      }
      data = JSON.parse(Buffer.concat(chunks).toString());
    }
  } catch (error) {
    if (error.status === 413) throw error;
    requireThat(false, "Invalid request.");
  }
  requireThat(
    data && typeof data === "object" && !Array.isArray(data),
    "Invalid request.",
  );
  return data;
}

const profile = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  age: user.age ?? null,
  hasPassword: Boolean(user.password),
});
export function createApi({
  db = database(),
  send,
  origin = process.env.APP_ORIGIN,
  trustProxy = process.env.TRUST_PROXY === "1",
} = {}) {
  const byEmail = (email, tx = db) =>
    tx.one(
      "SELECT * FROM users WHERE email=?" + (tx === db ? "" : " FOR UPDATE"),
      email,
    );
  const findSession = (id, tx = db) =>
    tx.one(
      "SELECT u.*,s.expires FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.id=? AND s.expires>?" +
        (tx === db ? "" : " FOR UPDATE"),
      id,
      Date.now(),
    );
  let nextCleanup = 0;

  async function throttle(key, max) {
    const id = digest(key),
      now = Date.now(),
      expiry = now + 900000;
    const row = await db.transaction(async (tx) => {
      await tx.run(
        "INSERT INTO limits (id,attempts,expires) VALUES(?,1,?) ON DUPLICATE KEY UPDATE attempts=IF(expires<=?,1,attempts+1),expires=IF(expires<=?,?,expires)",
        id,
        expiry,
        now,
        now,
        expiry,
      );
      return tx.one("SELECT attempts FROM limits WHERE id=?", id);
    });
    requireThat(
      row.attempts <= max,
      "Too many attempts. Try again in 15 minutes.",
      429,
    );
  }
  async function replacePassword(tx, user, password) {
    await tx.run("UPDATE users SET password=? WHERE id=?", password, user.id);
    await tx.run("DELETE FROM sessions WHERE user_id=?", user.id);
    await tx.run("DELETE FROM links WHERE email=?", user.email);
  }

  return async function api(req, res) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    const json = (data) => res.end(JSON.stringify(data));
    function jsonError(code, error) {
      res.statusCode = code;
      json({ error });
    }
    const callback = req.url.split("?")[0] === "/api/google/callback";
    let oauth;
    let oauthFailure = "offline";
    try {
      const host = req.headers.host;
      const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
      const base = origin || "http://" + host;
      const secure = base.startsWith("https://");
      requireThat(
        (local || secure) && new URL(base).host === host,
        "Check the store origin and HTTPS configuration.",
        403,
      );
      const url = new URL(req.url, base);
      requireThat(url.origin === base, "Invalid request origin.", 403);
      const route = url.pathname.slice(5);
      if (req.method === "GET" && (route === "google" || callback))
        oauth = googleFlow(req, url, secure);
      const session = digest(readCookie(req, "cv_session", secure));
      const forwarded = req.headers["x-real-ip"];
      const ip =
        secure && trustProxy && isIP(forwarded)
          ? forwarded
          : req.socket.remoteAddress;
      async function issue(tx, user) {
        const raw = token(),
          expires = Date.now() + lifetime * 1000;
        await tx.run("DELETE FROM sessions WHERE id=?", session);
        await tx.run(
          "INSERT INTO sessions (id,user_id,expires) VALUES(?,?,?)",
          digest(raw),
          user.id,
          expires,
        );
        return { raw, expires, user: profile(user) };
      }
      function setSession({ raw, user, expires }) {
        res.appendHeader(
          "Set-Cookie",
          cookie("cv_session", raw || "", raw ? lifetime : 0, secure),
        );
        return { user, expires };
      }
      const clearSession = () => json(setSession({ user: null, expires: 0 }));
      if (Date.now() >= nextCleanup) {
        nextCleanup = Date.now() + 60000;
        for (const table of ["limits", "links", "sessions"])
          await db.run(
            "DELETE FROM " + table + " WHERE expires<=?",
            Date.now(),
          );
      }
      if (req.method === "GET") {
        if (route === "catalog") return json(await catalog(db));
        const current = await findSession(session);
        if (route === "session")
          return json({
            user: current ? profile(current) : null,
            expires: current?.expires || 0,
            google: enabled(),
            devMail: !secure && !process.env.SMTP_HOST,
          });
        if (oauth) {
          if (!enabled())
            return res
              .writeHead(303, { Location: oauth.failure("unavailable") })
              .end();
          await throttle("google:" + ip, 80);
          oauthFailure = "google";
          const account = await google(req, res, url, secure, oauth);
          if (!account) return;
          oauthFailure = "offline";
          const login = await db.transaction(async (tx) => {
            let user = await tx.one(
              "SELECT * FROM users WHERE google=? FOR UPDATE",
              account.sub,
            );
            if (!user) {
              if (await byEmail(account.email, tx)) return null;
              await tx.run(
                "INSERT INTO users(id,email,name,google) VALUES(?,?,?,?)",
                randomUUID(),
                account.email,
                account.name,
                account.sub,
              );
              user = await byEmail(account.email, tx);
            }
            return issue(tx, user);
          });
          if (!login)
            return res
              .writeHead(303, { Location: oauth.failure("existing") })
              .end();
          setSession(login);
          return res.writeHead(303, { Location: oauth.destination }).end();
        }
        requireThat(current, "Sign in to continue.", 401);
        const user = current.id;
        if (url.searchParams.has("accountId"))
          requireThat(
            url.searchParams.get("accountId") === user,
            "Account changed. Reload the page.",
            409,
          );
        if (route === "orders")
          return json(await orders(db, user, url.searchParams.get("id")));
        if (route === "cart")
          return json(await db.transaction((tx) => readCart(tx, user)));
        if (route === "market") return json(await market(db, user));
        if (route === "history")
          return json(await history(db, user, url.searchParams));
        return jsonError(404, "Page unavailable.");
      }
      requireThat(req.method === "POST", "Method unavailable.", 405);
      requireThat(req.headers.origin === base, "Request origin rejected.", 403);
      const data = await body(req);
      if (route === "contact") {
        await throttle("contact:" + ip, 8);
        const id = randomUUID();
        await db.run(
          "INSERT INTO messages (id,created,email,name,message) VALUES(?,?,?,?,?)",
          id,
          Date.now(),
          emailOf(data.email),
          clean(data.name, "name", 80),
          clean(data.message, "message", 2500, 5),
        );
        return json({ id });
      }
      if (route === "logout") {
        await db.run("DELETE FROM sessions WHERE id=?", session);
        return clearSession();
      }
      if (["signup", "forgot", "login", "verify", "reset"].includes(route))
        await throttle("auth:" + ip, 80);
      if (["signup", "forgot", "login"].includes(route)) {
        const email = emailOf(data.email);
        await throttle(route + ":" + email, route === "login" ? 8 : 5);
        const user = await byEmail(email);
        if (route === "login") {
          const details = profileFields(data);
          const ok = await correct(data.password, user?.password);
          requireThat(ok, loginError, 403);
          const result = await db.transaction(async (tx) => {
            const fresh = await byEmail(email, tx);
            requireThat(fresh?.password === user.password, loginError, 403);
            if (details.name !== fresh.name || details.age !== fresh.age) {
              await tx.run(
                "UPDATE users SET name=?, age=? WHERE id=?",
                details.name,
                details.age,
                fresh.id,
              );
            }
            await tx.run(
              "DELETE FROM limits WHERE id=?",
              digest(route + ":" + email),
            );
            return issue(tx, { ...fresh, ...details });
          });
          return json(setSession(result));
        }
        const purpose = route === "signup" ? "verify" : "reset";
        const { name, age } =
          purpose === "verify"
            ? profileFields(data)
            : { name: user?.name, age: null };
        if (purpose === "verify") requireThat(!user, existing, 409);
        if (name) {
          const raw = token(),
            id = digest(raw);
          await db.run(
            "INSERT INTO links (id,email,purpose,name,age,expires) VALUES(?,?,?,?,?,?)",
            id,
            email,
            purpose,
            name,
            age,
            Date.now() + 1800000,
          );
          try {
            await (send || mailer(!secure))({
              to: email,
              purpose,
              url: base + "/" + purpose + "#" + raw,
            });
          } catch {
            await db.run("DELETE FROM links WHERE id=?", id);
            return jsonError(
              503,
              "Email delivery unavailable. Please try again later.",
            );
          }
        }
        return json({ ok: true });
      }
      if (route === "verify" || route === "reset") {
        const id = digest(clean(data.token, "link", 100));
        const link = await db.one(
          "SELECT * FROM links WHERE id=? AND purpose=? AND expires>?",
          id,
          route,
          Date.now(),
        );
        requireThat(link, invalidLink);
        const problem = passwordIssue(data.password);
        requireThat(!problem, problem);
        const password = await hash(data.password);
        const result = await db.transaction(async (tx) => {
          // Consume after hashing. Concurrent submissions can only commit once.
          requireThat(
            (await tx.run(
              "DELETE FROM links WHERE id=? AND expires>?",
              id,
              Date.now(),
            )) === 1,
            invalidLink,
          );
          const user = await byEmail(link.email, tx);
          if (route === "verify") {
            requireThat(!user, existing, 409);
            await tx.run(
              "INSERT INTO users(id,email,name,age,password) VALUES(?,?,?,?,?)",
              randomUUID(),
              link.email,
              link.name,
              link.age,
              password,
            );
            await tx.run("DELETE FROM links WHERE email=?", link.email);
            return issue(tx, await byEmail(link.email, tx));
          }
          requireThat(user, invalidLink);
          await replacePassword(tx, user, password);
          await tx.run("DELETE FROM sessions WHERE id=?", session);
        });
        return result ? json(setSession(result)) : clearSession();
      }
      const current = await findSession(session);
      requireThat(current, "Sign in to continue.", 401);
      const user = current.id;
      // Reject a queued operation from another tab's previous account.
      if (data.accountId !== undefined)
        requireThat(
          data.accountId === user,
          "Account changed. Reload the page.",
          409,
        );
      if (["orders", "cart", "listings", "requests"].includes(route)) {
        await throttle(route + ":" + user, route === "cart" ? 600 : 100);
        const handler = {
          orders: checkout,
          cart: saveCart,
          listings: changeListing,
          requests: book,
        }[route];
        return json(await db.transaction((tx) => handler(tx, user, data)));
      }
      if (route === "profile") {
        const { name, age } = profileFields(data);
        await db.run(
          "UPDATE users SET name=?, age=? WHERE id=?",
          name,
          age,
          user,
        );
        return json({ user: profile({ ...current, name, age }) });
      }
      if (route === "password" || route === "delete") {
        await throttle("sensitive:" + user, 8);
        requireThat(
          await correct(data.current, current.password),
          "Current password is incorrect.",
          403,
        );
        if (route === "password") {
          const problem = passwordIssue(data.password);
          requireThat(!problem, problem);
        }
        const password =
          route === "password" ? await hash(data.password) : null;
        const result = await db.transaction(async (tx) => {
          requireThat(
            (await findSession(session, tx))?.id === user,
            "Session expired.",
            401,
          );
          if (password) {
            await replacePassword(tx, current, password);
            return issue(tx, { ...current, password });
          }
          await tx.run("DELETE FROM links WHERE email=?", current.email);
          await tx.run("DELETE FROM users WHERE id=?", user);
        });
        return result ? json(setSession(result)) : clearSession();
      }
      return jsonError(404, "Page unavailable.");
    } catch (error) {
      if (oauth) {
        // The store can fail before the redirect or when saving a session.
        const reason =
          error.status === 429
            ? "limited"
            : error.code === "ER_DUP_ENTRY"
              ? "existing"
              : oauthFailure;
        if (reason === "offline")
          console.error("OAuth database failure", error.code);
        return res.writeHead(303, { Location: oauth.failure(reason) }).end();
      }
      if (error.code === "ER_DUP_ENTRY")
        return jsonError(409, "That record already exists.");
      if (!error.status) console.error("API failure", error.code || error.name);
      jsonError(
        error.status || 500,
        error.status
          ? error.message
          : "The store is unavailable. Try again shortly.",
      );
    }
  };
}
