import { configureStore } from "@reduxjs/toolkit";
import cart, { CART_KEY, SAVED_CART_KEY } from "./cartSlice.js";
import { write } from "../utils/storage.js";
export const store = configureStore({ reducer: { cart } });
let previous = store.getState().cart;
store.subscribe(() => {
  const current = store.getState().cart;
  for (const [field, key] of [
    ["items", CART_KEY],
    ["savedItems", SAVED_CART_KEY],
  ]) {
    if (previous[field] !== current[field] && !write(key, current[field]))
      window.dispatchEvent(new Event("storage-unavailable"));
  }
  previous = current;
});
