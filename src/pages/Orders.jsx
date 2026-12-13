import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../utils/api";
import { rupees, productPath, byId } from "../utils/product";
import { paymentMethods } from "../data/paymentMethods";
const activity = {
  recorded: "Order added to history",
  placed: "Order saved",
  due_on_delivery: "Cash on delivery selected",
  simulated_payment: "Payment preference saved",
};
export default function Orders({ confirmation = false }) {
  const [params] = useSearchParams(),
    id = confirmation ? params.get("id") : null;
  const [orders, setOrders] = useState(null),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (confirmation && !id) {
      setOrders([]);
      return;
    }
    const controller = new AbortController();
    setError("");
    setOrders(null);
    request(
      "orders" + (id ? "?id=" + encodeURIComponent(id) : ""),
      null,
      controller.signal,
    )
      .then((result) => setOrders(result.orders))
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [attempt, confirmation, id]);
  return (
    <section className="section stack reading">
      <h1>{confirmation ? "Order details" : "My orders"}</h1>
      {error ? (
        <div role="alert">
          {error} <button onClick={() => retry(attempt + 1)}>Retry</button>
        </div>
      ) : !orders ? (
        <p role="status">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p>
          {confirmation
            ? "Order not found in this account."
            : "Your saved orders will appear here."}
        </p>
      ) : (
        orders.map((order) => (
          <article className="glass panel stack" key={order.id}>
            <div className="between">
              <h2>{order.id}</h2>
              <small>{new Date(order.created).toLocaleDateString()}</small>
            </div>
            <p>
              {order.status} · {paymentMethods[order.method] ?? order.method}
            </p>
            {order.items.map((item) => (
              <div className="between line" key={item.id}>
                <span>
                  {item.qty} ×{" "}
                  {byId.has(item.id) ? (
                    <Link to={productPath(item)}>{item.title}</Link>
                  ) : (
                    item.title
                  )}
                </span>
                <strong>{rupees(item.price * item.qty)}</strong>
              </div>
            ))}
            <div className="between">
              <strong>Total</strong>
              <strong>{rupees(order.total)}</strong>
            </div>
            {confirmation ? (
              <>
                {!!order.events?.length && (
                  <section className="stack">
                    <h3>Order activity</h3>
                    {order.events.map(({ event, created }) => (
                      <div className="between line" key={event}>
                        <span>{activity[event]}</span>
                        <small>
                          {new Date(created).toLocaleString("en-IN")}
                        </small>
                      </div>
                    ))}
                  </section>
                )}
                <p>
                  {order.method === "razorpay"
                    ? "Razorpay verified this test payment. No money was charged."
                    : "No payment was collected."}{" "}
                  No delivery is scheduled.
                </p>
              </>
            ) : (
              <Link to={"/order-confirmation?id=" + order.id}>
                View details
              </Link>
            )}
          </article>
        ))
      )}
      <div className="row">
        {confirmation && (
          <Link className="button" to="/orders">
            My orders
          </Link>
        )}
        <Link className="button primary" to="/">
          Continue shopping
        </Link>
      </div>
    </section>
  );
}
