import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";

// Test credentials are intentionally separate from the application account.
export function connectionOptions(prefix = "MYSQL_", env = process.env) {
  const get = (key) => env[prefix + key];
  const host = get("HOST") || "127.0.0.1";
  const user = get("USER"),
    password = get("PASSWORD");
  if (!user || !password)
    throw Error("Missing " + prefix + "USER or password. See docs/MYSQL.md.");
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  const ca = get("SSL_CA");
  if (!local && !ca)
    throw Error("Set " + prefix + "SSL_CA for the remote database.");
  // Hosted deployments can use the system trust store or an environment
  // variable containing the provider's PEM. Local MySQL uses a file path.
  const certificate =
    !ca || ca === "system"
      ? undefined
      : ca.includes("-----BEGIN CERTIFICATE-----")
        ? ca.replaceAll("\\n", "\n")
        : readFileSync(ca);
  return {
    host,
    port: Number(get("PORT") || 3306),
    user,
    password,
    charset: "utf8mb4",
    dateStrings: true,
    connectTimeout: 8000,
    // MySQL's own per-instance certificate has no local hostname.
    ...(ca
      ? {
          ssl: {
            ...(certificate ? { ca: certificate } : {}),
            rejectUnauthorized: true,
            verifyIdentity: !local,
          },
        }
      : {}),
  };
}
function statements(conn) {
  const all = async (sql, ...args) => (await conn.execute(sql, args))[0];
  return {
    all,
    one: async (sql, ...args) => (await all(sql, ...args))[0],
    run: async (sql, ...args) => (await all(sql, ...args)).affectedRows,
  };
}
export function database(
  config = {
    ...connectionOptions(),
    database: process.env.MYSQL_DATABASE || "consolevault",
  },
) {
  const pool = mysql.createPool({
    ...config,
    waitForConnections: true,
    connectionLimit: config.connectionLimit ?? 8,
    queueLimit: 100,
  });
  return {
    ...statements(pool),
    async transaction(work) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const result = await work(statements(conn));
        await conn.commit();
        return result;
      } catch (error) {
        await conn.rollback();
        throw error;
      } finally {
        conn.release();
      }
    },
    close: () => pool.end(),
  };
}
