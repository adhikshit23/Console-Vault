import { byId, labels } from "../src/utils/product.js";
import { requireThat } from "./security.js";

export const openingStock = 99;

// Only create missing rows. Re-running setup must never restock sold items or
// overwrite prices, names and availability managed in MySQL.
export async function seedCatalog(db) {
  await db.transaction(async (tx) => {
    for (const [id, name] of Object.entries(labels)) {
      await tx.run(
        "INSERT INTO categories(id,name) VALUES(?,?) ON DUPLICATE KEY UPDATE id=id",
        id,
        name,
      );
    }
    for (const id of [...byId.keys()].sort()) {
      const product = byId.get(id);
      await tx.run(
        "INSERT INTO products(id,category_id,title,price) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=id",
        id,
        product.category,
        product.title,
        product.price,
      );
      if (
        await tx.one(
          "SELECT product_id FROM inventory WHERE product_id=? FOR UPDATE",
          id,
        )
      )
        continue;
      const now = Date.now();
      await tx.run(
        "INSERT INTO inventory(product_id,available,updated) VALUES(?,?,?)",
        id,
        openingStock,
        now,
      );
      await tx.run(
        "INSERT INTO inventory_movements(product_id,created,reason,delta,balance) VALUES(?,?,'opening',?,?)",
        id,
        now,
        openingStock,
        openingStock,
      );
    }
    // Earlier purchases predate inventory tracking. Preserve their original totals.
    await tx.run(`INSERT INTO order_events(order_id,created,event)
      SELECT o.id,o.created,'recorded' FROM orders o
      WHERE NOT EXISTS (SELECT 1 FROM order_events e WHERE e.order_id=o.id)`);
  });
}

const products = `SELECT p.id,p.title,p.category_id AS category,p.price,
  IF(p.active, i.available, 0) AS available
  FROM products p JOIN inventory i ON i.product_id=p.id`;

export async function catalog(db) {
  const rows = await db.all(products);
  return { products: rows.filter((row) => byId.has(row.id)) };
}

export async function verifyInventory(db) {
  const rows = await db.all(`SELECT i.product_id, i.available,
    COALESCE(SUM(m.delta), 0) AS net, COUNT(m.id) AS movements
    FROM inventory i LEFT JOIN inventory_movements m ON m.product_id=i.product_id
    GROUP BY i.product_id, i.available`);
  const tracked = new Set(rows.map((row) => row.product_id));
  const missing = [...byId.keys()].filter((id) => !tracked.has(id));
  if (missing.length)
    throw Error(
      "Run npm run db:seed for missing products " + missing.join(", "),
    );
  const mismatch = rows.filter(
    (row) => !row.movements || Number(row.net) !== row.available,
  );
  if (mismatch.length)
    throw Error(
      "Stock differs from movement history for " +
        mismatch.map((row) => row.product_id).join(", "),
    );
}

// All callers already hold a transaction. Acquire locks in product ID order,
// regardless of which order the buyer added the items to their cart.
export async function priceLines(tx, lists, checkout = false) {
  const ids = [...new Set(lists.flat().map((item) => item.id))].sort();
  if (!ids.length) return lists;
  const rows = [];
  if (checkout) {
    for (const id of ids) {
      rows.push(await tx.one(products + " WHERE p.id=? FOR UPDATE", id));
    }
  } else {
    const slots = ids.map(() => "?").join(",");
    rows.push(
      ...(await tx.all(products + " WHERE p.id IN (" + slots + ")", ...ids)),
    );
  }
  const prices = new Map(rows.filter(Boolean).map((p) => [p.id, p]));
  return lists.map((list) =>
    list.map(({ id, qty }) => {
      const row = prices.get(id);
      requireThat(row, "A product is unavailable. Refresh your cart.", 409);
      if (checkout) {
        requireThat(
          row.available >= qty,
          row.title +
            (row.available
              ? " has only " + row.available + " left."
              : " is out of stock.") +
            " Review your cart.",
          409,
        );
      }
      return { id, title: row.title, price: row.price, qty };
    }),
  );
}

// Stock and its audit entry always change together, including manual restocks.
export async function changeStock(tx, id, delta, orderId = null) {
  requireThat(
    Number.isInteger(delta) && delta !== 0 && Math.abs(delta) <= 2147483647,
    "Provide a nonzero whole quantity.",
  );
  const row = await tx.one(
    "SELECT available FROM inventory WHERE product_id=? FOR UPDATE",
    id,
  );
  requireThat(row, "Unknown product.");
  const balance = row.available + delta,
    now = Date.now();
  requireThat(
    balance >= 0 && balance <= 4294967295,
    "Invalid stock balance.",
    409,
  );
  await tx.run(
    "UPDATE inventory SET available=?,updated=? WHERE product_id=?",
    balance,
    now,
    id,
  );
  await tx.run(
    "INSERT INTO inventory_movements(product_id,order_id,created,reason,delta,balance) VALUES(?,?,?,?,?,?)",
    id,
    orderId,
    now,
    orderId ? "sale" : "adjustment",
    delta,
    balance,
  );
  return balance;
}
