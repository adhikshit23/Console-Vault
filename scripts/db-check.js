import { database } from "../server/database.js";
import { verifyInventory } from "../server/inventory.js";
const db = database();
try {
  const info = await db.one(
    "SELECT DATABASE() AS db, @@port AS port, VERSION() AS version",
  );
  console.log(
    "MySQL " + info.version + " · " + info.db + " · port " + info.port,
  );
  const totals = {};
  for (const table of [
    "users",
    "categories",
    "products",
    "inventory",
    "inventory_movements",
    "orders",
    "order_events",
    "order_items",
    "cart_items",
    "cart_history",
    "sale_listings",
    "rental_listings",
    "listing_history",
    "rental_requests",
    "messages",
    "sessions",
    "links",
    "limits",
  ]) {
    totals[table] = (await db.one("SELECT COUNT(*) AS n FROM " + table)).n;
  }
  console.table(totals);
  await verifyInventory(db);
  console.log(
    "All catalog products are tracked and stock balances match movement history.",
  );
} finally {
  await db.close();
}
