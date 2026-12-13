import { defineConfig, loadEnv } from "vite";
import { discovery } from "./server/discovery.js";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: "consolevault-dev-api",
      async configureServer(server) {
        const env = loadEnv(mode, process.cwd(), "");
        for (const key of [
          "SMTP_HOST",
          "SMTP_PORT",
          "SMTP_USER",
          "SMTP_PASS",
          "MAIL_FROM",
          "GOOGLE_CLIENT_ID",
          "GOOGLE_CLIENT_SECRET",
          "RAZORPAY_KEY_ID",
          "RAZORPAY_KEY_SECRET",
          "MYSQL_HOST",
          "MYSQL_PORT",
          "MYSQL_DATABASE",
          "MYSQL_USER",
          "MYSQL_PASSWORD",
          "MYSQL_SSL_CA",
        ])
          if (env[key]) process.env[key] = env[key];
        const { createApi } = await import("./server/api.js");
        const { database } = await import("./server/database.js");
        const db = database();
        await db.one("SELECT id FROM users LIMIT 1");
        server.httpServer?.once("close", () => db.close());
        const api = createApi({ db, origin: "" });
        server.middlewares.use((req, res, next) => {
          if (req.url.startsWith("/api/")) return api(req, res);
          if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host)) {
            const result = discovery(req.url, "http://" + req.headers.host);
            if (result) {
              res.setHeader("Content-Type", result[0]);
              return res.end(result[1]);
            }
          }
          next();
        });
      },
    },
  ],
  server: {
    watch: { ignored: ["**/.data/**"] },
    host: "127.0.0.1",
    cors: false,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.data/**",
        "**/client_secret*.json",
        "**/google-client.json",
        "**/*.sqlite*",
      ],
    },
  },
  build: { target: ["es2022", "safari16"] },
}));
