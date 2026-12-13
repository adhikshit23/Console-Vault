import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import localProducts from "../data/catalog";
import { request } from "../utils/api";
import { quantityLimit } from "../utils/product";

const Catalog = createContext(null);
export const useCatalog = () => useContext(Catalog);

export function CatalogProvider({ children }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const active = useRef(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    try {
      const { products } = await request("catalog", null, controller.signal);
      if (!controller.signal.aborted) {
        setRows(new Map(products.map((p) => [p.id, p])));
        setError("");
      }
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Stock and prices couldn’t be verified. Please reconnect and retry.",
        );
    }
  }, []);

  const { pathname } = useLocation();
  // Recheck before a purchase and when returning from another tab.
  const page =
    pathname.startsWith("/product/") || pathname === "/checkout"
      ? pathname
      : "";
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      active.current?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [refresh, page]);

  const value = useMemo(() => {
    // Keep artwork, routes and shelf order in the build. A missing database row
    // must not make a discontinued item purchasable at its fallback price.
    const catalog = localProducts.map((p) => ({
      ...p,
      ...(rows?.get(p.id) ?? { available: rows ? 0 : undefined }),
    }));
    return {
      catalog,
      byId: new Map(catalog.map((p) => [p.id, p])),
      ready: !!rows && !error,
      error,
      refresh,
    };
  }, [rows, error, refresh]);
  return <Catalog.Provider value={value}>{children}</Catalog.Provider>;
}

export function cartLimit(p) {
  return Math.min(quantityLimit, p.available ?? quantityLimit);
}

export function usePricedCart() {
  const cart = useSelector((s) => s.cart);
  const { byId } = useCatalog();
  return useMemo(() => {
    const price = (p) => ({ ...p, ...byId.get(p.id) });
    const items = cart.items.map(price);
    return {
      items,
      savedItems: cart.savedItems.map(price),
      recentlyRemoved: cart.recentlyRemoved,
      total: items.reduce((sum, p) => sum + p.price * p.qty, 0),
      shortage: items.find((p) => p.qty > cartLimit(p)),
    };
  }, [cart, byId]);
}
