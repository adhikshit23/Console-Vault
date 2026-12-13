import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { createApi } from "./api.js";
import { discovery } from "./discovery.js";
import { meta } from "../src/data/routes.js";

const root = resolve("dist");
const escapeHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const template = readFileSync(resolve(root, "index.html"), "utf8");
const origin = process.env.APP_ORIGIN;
if (
  origin &&
  (!origin.startsWith("https://") || new URL(origin).origin !== origin)
)
  throw Error("APP_ORIGIN must be an HTTPS origin without a trailing slash.");
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".gif": "image/gif",
};
export function createStore(options) {
  const api = createApi(options);
  return createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' https://checkout.razorpay.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://tile.openstreetmap.org https://nominatim.openstreetmap.org; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    );
    if (origin) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    const host = req.headers.host;
    if (
      origin
        ? new URL(origin).host !== host
        : !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    )
      return res.writeHead(403).end();
    const base = origin || "http://" + host;
    const path = req.url.split("?")[0];
    if (path.startsWith("/api/")) return api(req, res);
    if (!["HEAD", "GET"].includes(req.method)) return res.writeHead(405).end();
    function send(type, content, status = 200) {
      res
        .writeHead(status, { "Content-Type": type + "; charset=utf-8" })
        .end(content);
    }
    const result = discovery(path, base);
    if (result) return send(...result);
    const file = resolve(root, "." + path);
    const type = types[extname(file)];
    if (
      type &&
      file.startsWith(root + sep) &&
      existsSync(file) &&
      statSync(file).isFile()
    ) {
      res.setHeader(
        "Cache-Control",
        path.startsWith("/assets/")
          ? "public,max-age=31536000,immutable"
          : "public,max-age=86400",
      );
      res.setHeader("Content-Type", type);
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
      return;
    }
    const resultMeta = meta(path);
    const { index, found, image } = resultMeta;
    const title = escapeHtml(resultMeta.title);
    const description = escapeHtml(resultMeta.description);
    const page = template
      .replace(/<title>.*?<\/title>/, "<title>" + title + "</title>")
      .replace(
        /(<meta\s+(?:name="description"|property="og:description")\s+content=")[^"]*/g,
        "$1" + description,
      )
      .replace('content="ConsoleVault"', 'content="' + title + '"')
      .replace(
        'content="/cover.webp"',
        'content="' + base + (image || "/cover.webp") + '"',
      )
      .replace(
        'content="index,follow"',
        index ? 'content="index,follow"' : 'content="noindex,nofollow"',
      );
    res.setHeader("Cache-Control", "no-cache");
    send("text/html", page, found ? 200 : 404);
  });
}
