import { configureStore } from "@reduxjs/toolkit";
import cart, { hydrateCart, CART_KEY, SAVED_CART_KEY } from "./cartSlice.js";
import { read, write } from "../utils/storage.js";
import { request } from "../utils/api.js";
import { restoreCart } from "../utils/product.js";

const keys = [
  ["items", CART_KEY],
  ["savedItems", SAVED_CART_KEY],
];
let account = null,
  revision = 0,
  epoch = 0;
let pending = Promise.resolve();
export const flushCart = () => pending;

function guestCart() {
  return Object.fromEntries(
    keys.map(([field, key]) => [field, restoreCart(read(key, []))]),
  );
}
function pack(cart) {
  return Object.fromEntries(
    keys.map(([field]) => [
      field,
      cart[field].map(({ id, qty }) => ({ id, qty })),
    ]),
  );
}
function warn(message) {
  window.dispatchEvent(new CustomEvent("cart-sync-error", { detail: message }));
}
function load(accountId) {
  return request("cart?accountId=" + encodeURIComponent(accountId));
}

// Ordered saves keep quick successive clicks from replacing a newer snapshot.
const persist =
  ({ getState, dispatch }) =>
  (next) =>
  (action) => {
    const before = getState().cart;
    const result = next(action);
    const after = getState().cart;
    if (after === before || hydrateCart.match(action)) return result;
    if (!account) {
      for (const [field, key] of keys)
        if (before[field] !== after[field] && !write(key, after[field]))
          window.dispatchEvent(new Event("storage-unavailable"));
    } else {
      const owner = account,
        version = epoch;
      pending = pending.then(async () => {
        if (epoch !== version) return;
        try {
          const saved = await request("cart", {
            ...pack(after),
            accountId: owner,
            revision,
            action: action.type.split("/")[1],
          });
          if (version === epoch) revision = saved.revision;
        } catch (error) {
          if (version !== epoch) return;
          warn("Cart sync failed. " + error.message);
          try {
            const latest = await load(owner);
            if (version !== epoch) return;
            epoch++;
            revision = latest.revision;
            dispatch(hydrateCart(latest));
          } catch {
            warn(
              "Changes are not saved. Reconnect and refresh before checkout.",
            );
          }
        }
      });
    }
    return result;
  };
export const store = configureStore({
  reducer: { cart },
  middleware: (getDefault) => getDefault().concat(persist),
});

export async function switchCart(userId) {
  const owner = userId || null;
  if (owner === account) return;
  const version = ++epoch;
  const guest = account ? guestCart() : store.getState().cart;
  account = owner;
  revision = 0;
  if (!owner) {
    store.dispatch(hydrateCart(guestCart()));
    return;
  }
  try {
    const server = await load(owner);
    if (version !== epoch) return;
    revision = server.revision;
    if (guest.items.length || guest.savedItems.length) {
      server.items = restoreCart([...server.items, ...guest.items]);
      server.savedItems = restoreCart([
        ...server.savedItems,
        ...guest.savedItems,
      ]);
      const merged = await request("cart", {
        ...pack(server),
        accountId: owner,
        revision,
        action: "merge",
      });
      if (version !== epoch) return;
      revision = merged.revision;
      for (const [, key] of keys) write(key, []);
    }
    store.dispatch(hydrateCart(server));
  } catch (error) {
    if (version === epoch) {
      account = null;
      store.dispatch(hydrateCart(guestCart()));
    }
    throw error;
  }
}
export async function placeOrder(accountId, order, pay) {
  await flushCart();
  const current = store.getState().cart;
  if (
    accountId !== account ||
    JSON.stringify(pack(current).items) !== JSON.stringify(order.items)
  )
    throw Error("Cart changed. Please review your items before ordering.");
  const data = { ...order, revision, accountId };
  if (order.method === "razorpay") {
    const quote = await request("razorpay", data);
    data.payment = await pay(quote);
    await flushCart();
    if (
      accountId !== account ||
      revision !== data.revision ||
      current !== store.getState().cart
    )
      throw Error("Your cart changed. Review it and try again.");
  }
  const response = await request("orders", data);
  if (accountId === account) {
    revision = response.revision;
    store.dispatch(hydrateCart({ items: [], savedItems: current.savedItems }));
  }
  return response;
}
