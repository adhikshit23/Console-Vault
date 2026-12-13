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
import {
  validEmail,
  passwordIssue,
  validBirthDate,
  ageRequirement,
} from "../src/utils/validators.js";
import { checkout, orders, readCart, saveCart, orderQuote } from "./cart.js";
import { testGateway } from "./razorpay.js";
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
  const { dob } = data;
  requireThat(
    validBirthDate(dob),
    "Enter a valid date of birth. " + ageRequirement,
  );
  return { name, dob };
}
async function body(req, limit = 16384) {
  requireThat(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    "JSON required.",
    415,
  );
  let data;
  try {
    // Vercel can supply parsed JSON. Local Node and Vite provide a stream.
    requireThat(
      Number(req.headers["content-length"] || 0) <= limit,
      "Request is too large.",
      413,
    );
    if (req.body !== undefined) {
      data = req.body;
      requireThat(
        Buffer.byteLength(JSON.stringify(data)) <= limit,
        "Request is too large.",
        413,
      );
    } else {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        requireThat(size <= limit, "Request is too large.", 413);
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
  dob: user.dob ?? null,
  hasPassword: Boolean(user.password),
});
export function createApi({
  db = database(),
  gateway = testGateway(),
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
      const signupToken = readCookie(req, "cv_signup", secure);
      const signupId = signupToken && digest(signupToken);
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
        for (const table of ["limits", "links", "sessions", "google_signups"])
          await db.run(
            "DELETE FROM " + table + " WHERE expires<=?",
            Date.now(),
          );
      }
      if (req.method === "GET") {
        if (route === "catalog") return json(await catalog(db));
        if (route === "razorpay") return json({ enabled: Boolean(gateway) });
        const current = await findSession(session);
        if (route === "session") {
          const pending =
            !current && signupId
              ? await db.one(
                  "SELECT name, email FROM google_signups WHERE id=? AND expires>?",
                  signupId,
                  Date.now(),
                )
              : null;
          return json({
            googleSignup: pending || null,
            user: current ? profile(current) : null,
            expires: current?.expires || 0,
            google: enabled(),
            devMail: !secure && !process.env.SMTP_HOST,
          });
        }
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
            const user = await tx.one(
              "SELECT * FROM users WHERE google=? FOR UPDATE",
              account.sub,
            );
            if (user) return issue(tx, user);
            if (await byEmail(account.email, tx)) return null;
            // Keep proof of Google identity separate from accounts and sessions.
            const pending = token();
            await tx.run(
              "INSERT INTO google_signups(id,google,email,name,expires) VALUES(?,?,?,?,?)",
              digest(pending),
              account.sub,
              account.email,
              account.name,
              Date.now() + 600000,
            );
            return { pending };
          });
          if (!login)
            return res
              .writeHead(303, { Location: oauth.failure("existing") })
              .end();
          if (login.pending) {
            res.appendHeader(
              "Set-Cookie",
              cookie("cv_signup", login.pending, 600, secure),
            );
            const query = new URLSearchParams({
              google: "finish",
              returnTo: oauth.destination,
            });
            return res.writeHead(303, { Location: "/signup?" + query }).end();
          }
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
        if (route === "photo") {
          const row = await db.one(
            "SELECT jpeg FROM listing_photos WHERE user_id=? AND id=?",
            user,
            url.searchParams.get("id"),
          );
          requireThat(row?.jpeg, "Photo unavailable.", 404);
          res.setHeader("Content-Type", "image/jpeg");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
          return res.end(row.jpeg);
        }
        if (route === "market") return json(await market(db, user));
        if (route === "history")
          return json(await history(db, user, url.searchParams));
        return jsonError(404, "Page unavailable.");
      }
      requireThat(req.method === "POST", "Method unavailable.", 405);
      requireThat(req.headers.origin === base, "Request origin rejected.", 403);
      const data = await body(req, route === "listings" ? 1500000 : 16384);
      if (route === "googlesignup") {
        const { name, dob } = profileFields(data);
        const expired = "Google sign-up expired. Continue with Google again.";
        requireThat(enabled() && signupId, expired);
        const result = await db.transaction(async (tx) => {
          const pending = await tx.one(
            "SELECT email,google FROM google_signups WHERE id=? AND expires>? FOR UPDATE",
            signupId,
            Date.now(),
          );
          requireThat(pending && pending.email === data.email, expired);
          await tx.run("DELETE FROM google_signups WHERE id=?", signupId);
          requireThat(!(await byEmail(pending.email, tx)), existing, 409);
          await tx.run(
            "INSERT INTO users(id,email,name,google,dob) VALUES(?,?,?,?,?)",
            randomUUID(),
            pending.email,
            name,
            pending.google,
            dob,
          );
          return issue(tx, await byEmail(pending.email, tx));
        });
        const response = setSession(result);
        res.appendHeader("Set-Cookie", cookie("cv_signup", "", 0, secure));
        return json(response);
      }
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
            if (details.name !== fresh.name || details.dob !== fresh.dob) {
              await tx.run(
                "UPDATE users SET name=?, dob=? WHERE id=?",
                details.name,
                details.dob,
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
        const { name, dob } =
          purpose === "verify"
            ? profileFields(data)
            : { name: user?.name, dob: null };
        if (purpose === "verify") requireThat(!user, existing, 409);
        if (name) {
          const raw = token(),
            id = digest(raw);
          await db.run(
            "INSERT INTO links (id,email,purpose,name,dob,expires) VALUES(?,?,?,?,?,?)",
            id,
            email,
            purpose,
            name,
            dob,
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
        if (route === "verify") profileFields(link);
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
              "INSERT INTO users(id,email,name,dob,password) VALUES(?,?,?,?,?)",
              randomUUID(),
              link.email,
              link.name,
              link.dob,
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
      if (
        route === "razorpay" ||
        (route === "orders" && data.method === "razorpay")
      ) {
        await throttle(route + ":" + user, 30);
        requireThat(gateway, "Razorpay Test Mode is unavailable.", 503);
        if (route === "razorpay") {
          requireThat(data.method === "razorpay", "Select Razorpay Test Mode.");
          const { order } = await db.transaction((tx) =>
            orderQuote(tx, user, data),
          );
          return json(await gateway.start(user, data.revision, order.total));
        }
        const paymentId = await gateway.verify(user, data);
        return json(
          await db.transaction((tx) => checkout(tx, user, data, paymentId)),
        );
      }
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
        const { name, dob } = profileFields(data);
        await db.run(
          "UPDATE users SET name=?, dob=? WHERE id=?",
          name,
          dob,
          user,
        );
        return json({ user: profile({ ...current, name, dob }) });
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
