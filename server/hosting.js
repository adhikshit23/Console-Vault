import { createApi } from "./api.js";
import { connectionOptions, database } from "./database.js";
import { discovery } from "./discovery.js";

function hostedOrigin() {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN;
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL;
  return host ? "https://" + host : "";
}

function connect() {
  const config = connectionOptions();
  if (!config.ssl?.verifyIdentity || !process.env.MYSQL_DATABASE)
    throw Error("A hosted MySQL database with verified TLS is required.");
  return database({
    ...config,
    database: process.env.MYSQL_DATABASE,
    connectionLimit: 3,
  });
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
          "ConsoleVault could not initialize hosted MySQL. Check the server environment and TLS configuration.",
        );
        return fail(
          503,
          "The store database is not configured. Please contact the site owner.",
        );
      }
    }
    return api(req, res);
  };
}
