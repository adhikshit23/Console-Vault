import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
export function database(
  file = process.env.DATABASE_FILE || ".data/store.sqlite",
) {
  if (file !== ":memory:")
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT, google TEXT UNIQUE
 );
 CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS links (
  id TEXT PRIMARY KEY, email TEXT, purpose TEXT, name TEXT, expires INTEGER
 );
 CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, count INTEGER, expires INTEGER);
 CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE, created INTEGER, details TEXT NOT NULL
 );
 CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);CREATE INDEX IF NOT EXISTS link_expiry ON links(expires);CREATE INDEX IF NOT EXISTS limit_expiry ON limits(expires);CREATE INDEX IF NOT EXISTS orders_by_user ON orders(user,created);
 CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, created INTEGER, email TEXT, name TEXT, message TEXT);
 `);
  return db;
}
