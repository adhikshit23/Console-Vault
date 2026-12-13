import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ShoppingBag,
  History as Clock,
  Gamepad2,
  Tags,
  CalendarClock,
} from "lucide-react";
import { request } from "../utils/api";
import { rupees, byId, productPath } from "../utils/product";
import { useAuth } from "../context/AuthContext";
import { flushCart } from "../store";
import "../styles/history.css";

const tabs = [
  ["cart", "Cart history", ShoppingBag],
  ["listings", "Listing history", Tags],
  ["rentals", "Listed rentals", Gamepad2],
  ["requests", "My requests", CalendarClock],
];
const titles = {
  merge: "Guest cart merged",
  addItem: "Item added",
  decrease: "Quantity reduced",
  removeItem: "Item removed",
  restoreLastRemoved: "Removal undone",
  saveForLater: "Saved for later",
  toggleSaved: "Saved items changed",
  moveToCart: "Moved to cart",
  clearCart: "Cart cleared",
  checkout: "Order placed",
};
const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});
function CartEvent({ row }) {
  const { items, savedItems, orderId } = row.snapshot;
  return (
    <>
      <div className="between">
        <h3>{titles[row.action] || "Cart updated"}</h3>
        <strong>
          {rupees(items.reduce((n, p) => n + p.price * p.qty, 0))}
        </strong>
      </div>
      {!items.length && <p>Cart empty</p>}
      {items.map((p) => (
        <div className="between" key={p.id}>
          {byId.has(p.id) ? (
            <Link to={productPath(p)}>{p.title}</Link>
          ) : (
            p.title
          )}
          <small>
            {p.qty} × {rupees(p.price)}
          </small>
        </div>
      ))}
      {savedItems.length > 0 && (
        <small>Saved · {savedItems.map((p) => p.title).join(", ")}</small>
      )}
      {orderId && (
        <Link to={"/order-confirmation?id=" + orderId}>View order</Link>
      )}
    </>
  );
}
function ListingEvent({ row }) {
  const item = row.snapshot,
    rental = row.kind === "rental";
  return (
    <>
      <div className="between">
        <h3>{rental ? item.consoleName : item.name}</h3>
        <strong>
          {rental ? rupees(item.hourlyRate) + "/h" : rupees(item.price)}
        </strong>
      </div>
      <p>
        {rental ? "Rental" : "Resale"} listing {row.action} · {item.condition} ·{" "}
        {rental ? item.city : item.category}
      </p>
      {(item.description || item.notes) && (
        <small>{item.description || item.notes}</small>
      )}
    </>
  );
}
function Activity({ tab }) {
  const { user } = useAuth();
  const [rows, setRows] = useState([]),
    [more, setMore] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [cursor, setCursor] = useState(null),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      const events = tab === "cart" || tab === "listings";
      if (tab === "cart") await flushCart();
      const path = events
        ? "history?kind=" + tab + (cursor ? "&before=" + cursor : "")
        : "market?";
      const result = await request(
        path + (events ? "&" : "") + "accountId=" + user.id,
        null,
        ac.signal,
      );
      if (ac.signal.aborted) return;
      const page = events ? result.events : result[tab];
      setRows((prev) => (cursor ? [...prev, ...page] : page));
      setMore(Boolean(result.more));
    }
    load()
      .catch((e) => {
        if (!ac.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [tab, user.id, cursor, attempt]);
  const target = {
    cart: "/games",
    listings: "/sell",
    rentals: "/rentals?tab=list",
    requests: "/rentals",
  }[tab];
  return (
    <div className="stack activity">
      {rows.map((row) => (
        <article className="glass stack" key={row.id}>
          <small>
            <Clock aria-hidden="true" />
            {date.format(row.created)}
          </small>
          {tab === "cart" ? (
            <CartEvent row={row} />
          ) : tab === "listings" ? (
            <ListingEvent row={row} />
          ) : tab === "rentals" ? (
            <>
              <div className="between">
                <h3>
                  <Link to={"/rentals/" + row.id}>{row.consoleName}</Link>
                </h3>
                <strong>{rupees(row.hourlyRate)}/h</strong>
              </div>
              <p>
                {row.city} · {row.condition} · {row.minHours} h minimum
              </p>
            </>
          ) : (
            <>
              <div className="between">
                <h3>{row.consoleName}</h3>
                <strong>{rupees(row.total)}</strong>
              </div>
              <p>
                {row.status} for {row.renterDate} · {row.hours} h ·{" "}
                {row.extraControllers} extra controllers
              </p>
              <small>Separate deposit of {rupees(row.deposit)}</small>
            </>
          )}
        </article>
      ))}
      {loading && <p role="status">Loading activity…</p>}
      {!loading && !error && !rows.length && (
        <div className="glass panel stack">
          <h2>No activity yet</h2>
          <p>
            Your {tabs.find((t) => t[0] === tab)[1].toLowerCase()} will appear
            here.
          </p>
          <Link to={target}>
            {
              {
                cart: "Shop games",
                listings: "List a product",
                rentals: "List a console",
                requests: "Browse rentals",
              }[tab]
            }
          </Link>
        </div>
      )}
      {error ? (
        <div role="alert" className="stack">
          {error}
          <button onClick={() => retry(attempt + 1)}>Retry</button>
        </div>
      ) : (
        more &&
        !loading && (
          <button onClick={() => setCursor(rows.at(-1).id)}>
            Load older activity
          </button>
        )
      )}
    </div>
  );
}
export default function History() {
  const [params] = useSearchParams();
  const tab = tabs.find((t) => t[0] === params.get("tab"))?.[0] || "cart";
  return (
    <section className="reading section stack">
      <Link to="/account">← My account</Link>
      <div className="between">
        <h1>My activity</h1>
        <Link className="button" to="/orders">
          Order history
        </Link>
      </div>
      <nav aria-label="Activity" className="historyTabs">
        {tabs.map(([key, label, Icon]) => (
          <Link
            key={key}
            to={"?tab=" + key}
            className={"button" + (tab === key ? " primary" : "")}
            aria-current={key === tab ? "page" : undefined}
          >
            <Icon />
            {label}
          </Link>
        ))}
      </nav>
      <Activity tab={tab} key={tab} />
    </section>
  );
}
