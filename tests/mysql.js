import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import mysql from "mysql2/promise";
import { seedCatalog } from "../server/inventory.js";
import { connectionOptions, database } from "../server/database.js";
if (existsSync(".env.test")) process.loadEnvFile(".env.test");
export async function testDatabase({ setupSql } = {}) {
  const config = connectionOptions("MYSQL_TEST_");
  const name = "cvtest_" + randomBytes(12).toString("hex");
  const admin = await mysql.createConnection(config);
  await admin.query("CREATE DATABASE " + name + " CHARACTER SET utf8mb4");
  const db = database({ ...config, database: name });
  const close = async () => {
    await db.close();
    try {
      await admin.query("DROP DATABASE " + name);
    } finally {
      await admin.end();
    }
  };
  try {
    await admin.query("USE " + name);
    const sql =
      setupSql ??
      readFileSync(new URL("../server/schema.sql", import.meta.url), "utf8");
    for (const ddl of sql.split(";").filter((x) => x.trim()))
      await admin.query(ddl);
    if (!setupSql) await seedCatalog(db);
    return { ...db, close };
  } catch (e) {
    await close();
    throw e;
  }
}
