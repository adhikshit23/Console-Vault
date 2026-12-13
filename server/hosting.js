import { createApi } from "./api.js";
import { connectionOptions, database } from "./database.js";
import { discovery } from "./discovery.js";
import { googleFlow } from "./google.js";

function hostedOrigin() {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN;
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL;
  return host ? "https://" + host : "";
}

// Accept a provider's connection string without passing its query parameters
// through to the driver. A URL cannot turn off certificate or host checks.
export function hostedDatabaseOptions(env = process.env) {
  let settings = env;
  if (env.MYSQL_URL) {
    try {
      const url = new URL(env.MYSQL_URL);
      if (url.protocol !== "mysql:" || url.hash) throw Error();
      settings = {
        MYSQL_HOST: url.hostname,
        MYSQL_PORT: url.port,
        MYSQL_DATABASE: decodeURIComponent(url.pathname.slice(1)),
        MYSQL_USER: decodeURIComponent(url.username),
        MYSQL_PASSWORD: decodeURIComponent(url.password),
      };
    } catch {
      throw Error("Invalid MYSQL_URL. Check the connection string format.");
    }
  }
  const config = connectionOptions("MYSQL_", {
    ...settings,
    MYSQL_SSL_CA: env.MYSQL_SSL_CA || "system",
  });
  const name = settings.MYSQL_DATABASE;
  if (!config.ssl?.verifyIdentity || !name || /[\\/\0]/.test(name))
    throw Error("A hosted MySQL database with verified TLS is required.");
  // Each warm function owns a separate pool. Allow for a sleeping database
  // to wake, then release idle sockets so it can suspend again.
  return {
    ...config,
    database: name,
    connectTimeout: 20000,
    connectionLimit: 3,
    maxIdle: 1,
    idleTimeout: 15000,
  };
}

function connect() {
  return database(hostedDatabaseOptions());
}

// The platform may expose either the incoming path or the rewrite destination.
// Preserve product filters, account IDs, Google state and callback parameters.
function resource(req, origin) {
  const url = new URL(req.url, origin);
  const route =
    url.pathname === "/api/store"
      ? (url.searchParams.get("__route") ?? req.query?.__route)
      : url.pathname.replace(/^\/(?:api\/)?/, "");
  url.searchParams.delete("__route");
  if (
    url.origin !== origin ||
    typeof route !== "string" ||
    !/^(?:[a-z]+|google\/callback|robots\.txt|sitemap\.xml)$/.test(route)
  )
    return null;
  req.url = "/api/" + route + url.search;
  return route;
}

export function createHostedHandler({
  origin = hostedOrigin(),
  openDatabase = connect,
  send,
} = {}) {
  let api;
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    const fail = (status, error) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify({ error }));
    };
    if (
      !origin ||
      !origin.startsWith("https://") ||
      origin !== "https://" + req.headers.host
    )
      return fail(403, "This domain is not configured for the store.");
    const route = resource(req, origin);
    if (!route) return fail(404, "Page unavailable.");
    if (route === "robots.txt" || route === "sitemap.xml") {
      const [type, content] = discovery("/" + route, origin);
      res.writeHead(200, { "Content-Type": type + "; charset=utf-8" });
      return res.end(content);
    }
    if (!api) {
      try {
        api = createApi({ db: openDatabase(), origin, send, trustProxy: true });
      } catch {
        console.error(
          "ConsoleVault could not initialize hosted MySQL. Check MYSQL_URL or the separate MYSQL_* settings and TLS certificate in Vercel.",
        );
        // An OAuth request is a browser navigation. Keep the visitor on the
        // correct account tab without exposing callback parameters or JSON.
        if (
          req.method === "GET" &&
          (route === "google" || route === "google/callback")
        ) {
          const flow = googleFlow(req, new URL(req.url, origin), true);
          res.writeHead(303, {
            "Referrer-Policy": "no-referrer",
            Location: flow.failure("offline"),
          });
          return res.end();
        }
        return fail(503, "The store is offline. Please try again later.");
      }
    }
    return api(req, res);
  };
}
