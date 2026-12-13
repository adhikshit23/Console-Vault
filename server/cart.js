import { randomUUID } from "node:crypto";
import { byId, quantityLimit } from "../src/utils/product.js";
import { requireThat } from "./security.js";
import { changeStock, priceLines } from "./inventory.js";

const actions = [
  "merge",
  "addItem",
  "decrease",
  "removeItem",
  "restoreLastRemoved",
  "saveForLater",
  "toggleSaved",
  "moveToCart",
  "clearCart",
];
function lines(items) {
  requireThat(
    Array.isArray(items) && items.length <= byId.size,
    "Check your cart.",
  );
  const seen = new Set();
  return items.map((item) => {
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
    return { id: p.id, qty: item.qty };
  });
}
async function orderDetails(tx, data) {
  const { method } = data;
  requireThat(
    ["cod", "upi", "card", "netbanking", "razorpay"].includes(method),
    "Select a payment method.",
  );
  const [items] = await priceLines(tx, [lines(data.items)], true);
  requireThat(items.length, "Your cart is empty.");
  const total = items.reduce((sum, p) => sum + p.price * p.qty, 0);
  requireThat(
    data.expectedTotal === undefined || data.expectedTotal === total,
    "Prices have changed. Review the updated total and try again.",
    409,
  );
  return {
    items,
    total,
    method,
    status: "Order saved",
  };
}
export async function readCart(tx, user) {
  // Lock the account first so two tabs cannot overwrite the same revision.
  const row = await tx.one(
    "SELECT cart_revision AS revision FROM users WHERE id=? FOR UPDATE",
    user,
  );
  requireThat(row, "Sign in again.", 401);
  const cart = { revision: row.revision, items: [], savedItems: [] };
  const rows = await tx.all(
    `SELECT c.product_id AS id,c.qty,c.bucket,p.title,p.price
     FROM cart_items c JOIN products p ON p.id=c.product_id
     WHERE c.user_id=? ORDER BY c.position_no`,
    user,
  );
  for (const { id, qty, bucket, title, price } of rows) {
    const p = byId.get(id);
    if (p)
      cart[bucket === "cart" ? "items" : "savedItems"].push({
        ...p,
        title,
        price,
        qty,
      });
  }
  return cart;
}
function checkRevision(before, rev) {
  requireThat(
    before.revision === rev,
    "The cart changed on another device. Refresh and try again.",
    409,
  );
}
async function writeCart(tx, user, revision, snapshot, action) {
  await tx.run("DELETE FROM cart_items WHERE user_id=?", user);
  for (const [bucket, list] of [
    ["cart", snapshot.items],
    ["saved", snapshot.savedItems],
  ])
    for (const [pos, item] of list.entries())
      await tx.run(
        "INSERT INTO cart_items (user_id,product_id,bucket,qty,position_no) VALUES(?,?,?,?,?)",
        user,
        item.id,
        bucket,
        item.qty,
        pos,
      );
  await tx.run("UPDATE users SET cart_revision=? WHERE id=?", revision, user);
  await tx.run(
    "INSERT INTO cart_history (user_id,created,action,revision,snapshot) VALUES(?,?,?,?,?)",
    user,
    Date.now(),
    action,
    revision,
    JSON.stringify(snapshot),
  );
  return { revision };
}
export async function saveCart(tx, user, data) {
  requireThat(actions.includes(data.action), "Unknown cart action.");
  const before = await readCart(tx, user);
  checkRevision(before, data.revision);
  const [items, savedItems] = await priceLines(tx, [
    lines(data.items),
    lines(data.savedItems),
  ]);
  const snapshot = { items, savedItems };
  return writeCart(tx, user, before.revision + 1, snapshot, data.action);
}

export async function insertOrder(
  tx,
  id,
  user,
  created,
  order,
  imported = false,
) {
  await tx.run(
    "INSERT INTO orders (id,user_id,created,total,method,status) VALUES(?,?,?,?,?,?)",
    id,
    user,
    created,
    order.total,
    order.method,
    order.status,
  );
  const events = imported ? ["recorded"] : ["placed"];
  if (!imported && order.method === "cod") events.push("due_on_delivery");
  for (const event of events)
    await tx.run(
      "INSERT INTO order_events(order_id,created,event) VALUES(?,?,?)",
      id,
      created,
      event,
    );
  for (const [pos, p] of order.items.entries())
    await tx.run(
      "INSERT INTO order_items (order_id,product_id,title,price,qty,position_no) VALUES(?,?,?,?,?,?)",
      id,
      p.id,
      p.title,
      p.price,
      p.qty,
      pos,
    );
}
export async function orderQuote(tx, user, data) {
  const before = await readCart(tx, user);
  if (data.method === "razorpay" || data.revision !== undefined)
    checkRevision(before, data.revision);
  const order = await orderDetails(tx, data);
  if (data.method === "razorpay")
    requireThat(
      data.expectedTotal === order.total &&
        order.items.length === before.items.length &&
        order.items.every(
          ({ id, qty }, i) =>
            id === before.items[i].id && qty === before.items[i].qty,
        ),
      "Your cart changed. Review it before paying.",
      409,
    );
  return { before, order };
}

export async function checkout(tx, user, data, verifiedPaymentId) {
  const online = data.method === "razorpay";
  requireThat(!online || verifiedPaymentId, "Verify the test payment first.");
  const { before, order } = await orderQuote(tx, user, data);
  if (online) order.status = "Test payment verified";
  const id = "CV-" + (online ? verifiedPaymentId : randomUUID().toUpperCase());
  await insertOrder(tx, id, user, Date.now(), order);
  for (const p of order.items) await changeStock(tx, p.id, -p.qty, id);
  const purchased = new Map(order.items.map((p) => [p.id, p.qty]));
  const items = before.items
    .map((p) => ({ ...p, qty: p.qty - (purchased.get(p.id) || 0) }))
    .filter((p) => p.qty > 0);
  const { revision } = await writeCart(
    tx,
    user,
    before.revision + 1,
    { items, savedItems: before.savedItems, orderId: id },
    "checkout",
  );
  return { id, revision };
}
export async function orders(db, user, id) {
  const rows = await db.all(
    `SELECT o.id,o.created,o.total,o.method,o.status,i.product_id,i.title,i.price,i.qty
    FROM orders o JOIN order_items i ON i.order_id=o.id
    WHERE o.user_id=? AND (? IS NULL OR o.id=?) ORDER BY o.created DESC,o.id,i.position_no`,
    user,
    id,
    id,
  );
  const result = new Map();
  for (const {
    id,
    created,
    total,
    method,
    status,
    product_id,
    title,
    price,
    qty,
  } of rows) {
    if (!result.has(id))
      result.set(id, {
        id,
        created,
        total,
        method,
        // Normalize legacy checkout labels without rewriting order history.
        status: ["Pay on delivery (demo)", "Simulated payment"].includes(status)
          ? "Order saved"
          : status,
        items: [],
      });
    result.get(id).items.push({ id: product_id, title, price, qty });
  }
  if (id && result.has(id)) {
    result.get(id).events = await db.all(
      "SELECT event,created FROM order_events WHERE order_id=? ORDER BY id",
      id,
    );
  }
  return { orders: [...result.values()] };
}
