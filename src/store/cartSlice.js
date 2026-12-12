import { createSlice } from "@reduxjs/toolkit";
import { restoreCart, quantityLimit, byId } from "../utils/product.js";
import { read } from "../utils/storage.js";

export const CART_KEY = "consolevault_cart",
  SAVED_CART_KEY = "consolevault_saved_cart";
function put(items, row) {
  if (!row) return;
  const match = items.find((item) => item.id === row.id);
  if (match) match.qty = Math.min(quantityLimit, match.qty + (row.qty || 1));
  else items.push({ ...row, qty: row.qty || 1 });
}
function take(items, id) {
  const index = items.findIndex((item) => item.id === id);
  if (index >= 0) return items.splice(index, 1)[0];
}
const slice = createSlice({
  name: "cart",
  initialState: {
    items: restoreCart(read(CART_KEY, [])),
    savedItems: restoreCart(read(SAVED_CART_KEY, [])),
    recentlyRemoved: null,
  },
  reducers: {
    addItem(state, { payload }) {
      put(state.items, byId.get(payload));
    },
    decrease(state, { payload }) {
      const row = state.items.find((item) => item.id === payload);
      if (row?.qty === 1) state.recentlyRemoved = take(state.items, payload);
      else if (row) row.qty--;
    },
    removeItem(state, { payload }) {
      state.recentlyRemoved = take(state.items, payload);
    },
    restoreLastRemoved(state) {
      put(state.items, state.recentlyRemoved);
      state.recentlyRemoved = null;
    },
    saveForLater(state, { payload }) {
      const item = take(state.items, payload);
      take(state.savedItems, payload);
      put(state.savedItems, item);
    },
    toggleSaved(state, { payload }) {
      if (!take(state.savedItems, payload))
        put(state.savedItems, byId.get(payload));
    },
    moveToCart(state, { payload }) {
      put(state.items, take(state.savedItems, payload));
    },
    clearCart(state) {
      state.items = [];
      state.recentlyRemoved = null;
    },
  },
});
export const {
  addItem,
  decrease,
  removeItem,
  restoreLastRemoved,
  saveForLater,
  toggleSaved,
  moveToCart,
  clearCart,
} = slice.actions;
export const selectCartItems = (s) => s.cart.items;
export const selectCartCount = (s) =>
  s.cart.items.reduce((n, p) => n + p.qty, 0);
export const selectCartTotal = (s) =>
  s.cart.items.reduce((n, p) => n + p.price * p.qty, 0);
export default slice.reducer;
