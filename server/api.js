import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import { database } from "./database.js";
import { mailer } from "./mail.js";
import { google, enabled } from "./google.js";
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
import { byId, quantityLimit } from "../src/utils/product.js";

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
async function body(req) {
  requireThat(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    "JSON required.",
    415,
  );
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    requireThat(size <= 16384, "Request is too large.", 413);
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString());
  } catch {}
  requireThat(
    data && typeof data === "object" && !Array.isArray(data),
    "Invalid request.",
  );
  return data;
}
function orderDetails(data) {
  const { method, items } = data;
  requireThat(
    ["cod", "upi", "card", "netbanking"].includes(method),
    "Select a payment method.",
  );
  requireThat(
    Array.isArray(items) && items.length && items.length <= byId.size,
    "Check your cart.",
  );
  const seen = new Set();
  const lines = items.map((item) => {
    const p = byId.get(item?.id);
    requireThat(
      p &&
        !seen.has(p.id) &&
        Number.isInteger(item.qty) &&
        item.qty > 0 &&
        item.qty <= quantityLimit,
      "Check your cart quantities.",
    );
    seen.add(p.id);
    return { id: p.id, title: p.title, price: p.price, qty: item.qty };
  });
  return {
    items: lines,
    total: lines.reduce((sum, item) => sum + item.price * item.qty, 0),
    method,
    status: method === "cod" ? "Pay on delivery (demo)" : "Simulated payment",
  };
}

export function createApi({
  db = database(),
  send,
  origin = process.env.APP_ORIGIN,
} = {}) {
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  const one = (sql, ...params) => db.prepare(sql).get(...params);
  const byEmail = (email) => one("SELECT * FROM users WHERE email=?", email);
  const findSession = (id) =>
    one(
      "SELECT u.*,s.expires FROM sessions s JOIN users u ON s.user=u.id WHERE s.id=? AND s.expires>?",
      id,
      Date.now(),
    );
  function throttle(key, max) {
    const row = one(
      "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count",
      digest(key),
      Date.now() + 900000,
    );
    requireThat(
      row.count <= max,
      "Too many attempts. Try again in 15 minutes.",
      429,
    );
  }
  function issue(user, res, secure) {
    const raw = token(),
      expires = Date.now() + lifetime * 1000;
    run("INSERT INTO sessions VALUES(?,?,?)", digest(raw), user.id, expires);
    res.appendHeader("Set-Cookie", cookie("cv_session", raw, lifetime, secure));
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        hasPassword: Boolean(user.password),
      },
      expires,
    };
  }
  function replacePassword(user, password) {
    db.exec("BEGIN IMMEDIATE");
    try {
      run("UPDATE users SET password=? WHERE id=?", password, user.id);
      run("DELETE FROM sessions WHERE user=?", user.id);
      run("DELETE FROM links WHERE email=?", user.email);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return async function api(req, res) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    const json = (data) => res.end(JSON.stringify(data));
    const callback = req.url.split("?")[0] === "/api/google/callback";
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
      const session = digest(readCookie(req, "cv_session", secure));
      let current = findSession(session);
      const authenticated = () =>
        requireThat(current, "Sign in to continue.", 401);
      for (const table of ["limits", "links", "sessions"])
        run("DELETE FROM " + table + " WHERE expires<=?", Date.now());

      if (req.method === "GET") {
        if (route === "session") {
          return json({
            user: current
              ? {
                  id: current.id,
                  name: current.name,
                  email: current.email,
                  hasPassword: Boolean(current.password),
                }
              : null,
            expires: current?.expires || 0,
            google: enabled(),
            devMail: !secure && !process.env.SMTP_HOST,
          });
        }
        if (route === "google" || callback) {
          const account = await google(req, res, url, secure);
          if (!account) return;
          // Do not silently link a Google identity to an existing password account.
          let user = one("SELECT * FROM users WHERE google=?", account.sub);
          if (!user) {
            if (byEmail(account.email))
              return res
                .writeHead(303, { Location: "/login?error=existing" })
                .end();
            run(
              "INSERT INTO users(id,email,name,google) VALUES(?,?,?,?)",
              randomUUID(),
              account.email,
              account.name,
              account.sub,
            );
            user = byEmail(account.email);
          }
          run("DELETE FROM sessions WHERE id=?", session);
          issue(user, res, secure);
          return res.writeHead(303, { Location: "/account" }).end();
        }
        if (route === "orders") {
          authenticated();
          const id = url.searchParams.get("id");
          const rows = db
            .prepare(
              "SELECT id,created,details FROM orders WHERE user=? AND (? IS NULL OR id=?) ORDER BY created DESC",
            )
            .all(current.id, id, id);
          return json({
            orders: rows.map(({ id, created, details }) => ({
              id,
              created,
              ...JSON.parse(details),
            })),
          });
        }
        return jsonError(404, "Page unavailable.");
      }
      requireThat(req.method === "POST", "Method unavailable.", 405);
      requireThat(req.headers.origin === base, "Request origin rejected.", 403);
      const data = await body(req);
      current = findSession(session);
      // With one trusted TLS proxy, X-Real-IP must be overwritten at the proxy.
      const forwarded = req.headers["x-real-ip"];
      const ip =
        secure && process.env.TRUST_PROXY === "1" && isIP(forwarded)
          ? forwarded
          : req.socket.remoteAddress;
      if (route === "contact") {
        throttle("contact:" + ip, 8);
        const id = randomUUID();
        run(
          "INSERT INTO messages VALUES(?,?,?,?,?)",
          id,
          Date.now(),
          emailOf(data.email),
          clean(data.name, "name", 80),
          clean(data.message, "message", 2500, 5),
        );
        return json({ id });
      }
      if (route === "logout") {
        run("DELETE FROM sessions WHERE id=?", session);
        res.setHeader("Set-Cookie", cookie("cv_session", "", 0, secure));
        return json({ user: null, expires: 0 });
      }
      if (route === "orders") {
        authenticated();
        throttle("orders:" + current.id, 50);
        const details = orderDetails(data),
          id = "CV-" + randomUUID().toUpperCase().slice(0, 13);
        run(
          "INSERT INTO orders VALUES(?,?,?,?)",
          id,
          current.id,
          Date.now(),
          JSON.stringify(details),
        );
        return json({ id });
      }
      throttle("auth:" + ip, 80);
      if (["signup", "forgot", "login"].includes(route)) {
        const email = emailOf(data.email);
        throttle(route + ":" + email, route === "login" ? 8 : 5);
        const user = byEmail(email);
        if (route === "login") {
          const ok = await correct(data.password, user?.password);
          requireThat(
            ok && byEmail(email)?.password === user.password,
            loginError,
            403,
          );
          run("DELETE FROM limits WHERE id=?", digest(route + ":" + email));
          run("DELETE FROM sessions WHERE id=?", session);
          return json(issue(user, res, secure));
        }
        const purpose = route === "signup" ? "verify" : "reset";
        const name =
          purpose === "verify" ? clean(data.name, "name", 80) : user?.name;
        if (purpose === "verify") requireThat(!user, existing, 409);
        if (name) {
          const raw = token(),
            id = digest(raw);
          run(
            "INSERT INTO links VALUES(?,?,?,?,?)",
            id,
            email,
            purpose,
            name,
            Date.now() + 1800000,
          );
          try {
            await (send || mailer(!secure))({
              to: email,
              purpose,
              url: base + "/" + purpose + "#" + raw,
            });
          } catch {
            run("DELETE FROM links WHERE id=?", id);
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
        const link = one(
          "SELECT * FROM links WHERE id=? AND purpose=?",
          id,
          route,
        );
        requireThat(link, invalidLink);
        const problem = passwordIssue(data.password);
        requireThat(!problem, problem);
        const password = await hash(data.password);
        // Atomically consume after hashing so concurrent uses cannot both win.
        requireThat(
          run("DELETE FROM links WHERE id=? AND expires>?", id, Date.now())
            .changes === 1,
          invalidLink,
        );
        if (route === "verify") {
          requireThat(!byEmail(link.email), existing, 409);
          run(
            "INSERT INTO users(id,email,name,password) VALUES(?,?,?,?)",
            randomUUID(),
            link.email,
            link.name,
            password,
          );
          run("DELETE FROM links WHERE email=?", link.email);
          run("DELETE FROM sessions WHERE id=?", session);
          return json(issue(byEmail(link.email), res, secure));
        }
        const user = byEmail(link.email);
        requireThat(user, invalidLink);
        replacePassword(user, password);
        run("DELETE FROM sessions WHERE id=?", session);
        res.setHeader("Set-Cookie", cookie("cv_session", "", 0, secure));
        return json({ user: null, expires: 0 });
      }
      authenticated();
      if (route === "profile") {
        const name = clean(data.name, "display name", 80);
        run("UPDATE users SET name=? WHERE id=?", name, current.id);
        return json({
          user: {
            id: current.id,
            email: current.email,
            name,
            hasPassword: Boolean(current.password),
          },
        });
      }
      if (route === "password" || route === "delete") {
        throttle("sensitive:" + current.id, 8);
        requireThat(
          await correct(data.current, current.password),
          "Current password is incorrect.",
          403,
        );
        const problem = passwordIssue(data.password);
        if (route === "password") requireThat(!problem, problem);
        const password =
          route === "password" ? await hash(data.password) : null;
        requireThat(
          findSession(session)?.id === current.id,
          "Session expired.",
          401,
        );
        if (password) {
          replacePassword(current, password);
          return json(issue({ ...current, password }, res, secure));
        }
        run("DELETE FROM links WHERE email=?", current.email);
        run("DELETE FROM users WHERE id=?", current.id);
        res.setHeader("Set-Cookie", cookie("cv_session", "", 0, secure));
        return json({ user: null, expires: 0 });
      }
      return jsonError(404, "Page unavailable.");
    } catch (error) {
      if (callback)
        return res.writeHead(303, { Location: "/login?error=google" }).end();
      if (!error.status) console.error("API failure", error.code || error.name);
      jsonError(
        error.status || 500,
        error.status
          ? error.message
          : "The store is unavailable. Try again shortly.",
      );
    }
    function jsonError(code, error) {
      res.statusCode = code;
      json({ error });
    }
  };
}
