import { lazy, Suspense, useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCatalog, usePricedCart } from "../context/CatalogContext";
import { useUI } from "../context/UIContext";
import { placeOrder } from "../store";
import { MapPin } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { rupees, productPath } from "../utils/product";
import Field from "../components/Field";
import Dialog from "../components/Dialog";
import { paymentMethods } from "../data/paymentMethods";
const AddressMap = lazy(() => import("../components/AddressMap"));
export default function Checkout() {
  const { user } = useAuth(),
    navigate = useNavigate();
  const { items, total, shortage } = usePricedCart();
  const { ready, error: stockError, refresh } = useCatalog();
  const { open } = useUI();
  const blocked = !!shortage || !ready;
  const [method, choose] = useState("upi"),
    [address, setAddress] = useState(""),
    [map, toggle] = useState(false);
  const [dialog, show] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const [fromMap, setFromMap] = useState(false);
  const applyAddress = useCallback((value) => {
    setAddress(value);
    setFromMap(true);
    toggle(false);
  }, []);
  async function place() {
    if (pending || blocked) return;
    setPending(true);
    setError("");
    try {
      const { id } = await placeOrder(user.id, {
        items: items.map(({ id, qty }) => ({ id, qty })),
        method,
        expectedTotal: total,
      });
      navigate("/order-confirmation?id=" + id, { replace: true });
    } catch (err) {
      if (err.status === 409) await refresh();
      setError(err.message);
      setPending(false);
    }
  }
  function submit(event) {
    event.preventDefault();
    if (blocked || pending) return;
    setError("");
    const data = new FormData(event.currentTarget);
    if (!data.get("name").trim()) return setError("Enter your name.");
    if (address && address.trim().length < 10)
      return setError(
        "Enter at least 10 characters for the address or leave it blank.",
      );
    show(true);
  }
  if (!items.length)
    return (
      <div className="glass panel narrow stack">
        <h1>Your cart is empty</h1>
        <Link to="/">Browse the store</Link>
      </div>
    );
  const warning = stockError ? (
    <p role="alert">
      {stockError}{" "}
      <button type="button" onClick={refresh}>
        Retry
      </button>
    </p>
  ) : shortage ? (
    <p role="alert">
      {shortage.title} has {shortage.available} left.{" "}
      {dialog ? (
        "Close this window to adjust your cart."
      ) : (
        <button type="button" onClick={() => open("cart")}>
          Review cart
        </button>
      )}
    </p>
  ) : null;
  return (
    <section className="section stack">
      <h1>Checkout</h1>
      <div className="pair alignStart">
        <form onSubmit={submit} className="glass panel stack">
          <h2>Order details</h2>
          <Field
            label="Name"
            name="name"
            defaultValue={user.name}
            maxLength={80}
          />
          <Field
            label="Email address"
            name="email"
            type="email"
            defaultValue={user.email}
            maxLength={254}
          />
          <Field
            label="Address"
            name="address"
            required={false}
            hint="Optional. Your address stays on this device."
            type="textarea"
            autoComplete="off"
            value={address}
            onChange={(e) => {
              toggle(false);
              setFromMap(false);
              setAddress(e.target.value);
            }}
            minLength={10}
            maxLength={500}
          />
          <button type="button" onClick={() => toggle(!map)}>
            <MapPin />
            {map ? "Close map" : "Select on map"}
          </button>
          <small role="status">
            {fromMap && !map
              ? "Address filled. Check the details and add your house or flat number if needed."
              : "OpenStreetMap uses your selected pin or current location to find the address."}
          </small>
          {map && (
            <Suspense fallback={<p>Loading map…</p>}>
              <AddressMap onAddressSelect={applyAddress} />
            </Suspense>
          )}
          <fieldset className="stack">
            <legend>Preferred payment method</legend>
            {Object.entries(paymentMethods).map(([id, label]) => (
              <label className="choice row" key={id}>
                <input
                  type="radio"
                  name="method"
                  checked={method === id}
                  onChange={() => choose(id)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          {error && !dialog && <p role="alert">{error}</p>}
          {!dialog && warning}
          <button className="primary" disabled={pending || blocked}>
            {pending ? "Saving…" : "Review order"}
          </button>
        </form>
        <aside className="glass panel stack">
          <h2>Order summary</h2>
          {items.map((p) => (
            <div key={p.id} className="between line">
              <span>
                <Link to={productPath(p)}>{p.title}</Link> × {p.qty}
              </span>
              <strong>{rupees(p.price * p.qty)}</strong>
            </div>
          ))}
          <div className="between">
            <h3>Total</h3>
            <h3>{rupees(total)}</h3>
          </div>
          <p>You can review your order before saving it.</p>
        </aside>
      </div>
      {dialog && (
        <Dialog
          title="Review your order"
          close={() => {
            if (!pending) {
              show(false);
              setError("");
            }
          }}
        >
          {items.map((item) => (
            <div className="between line" key={item.id}>
              <span>
                {item.title} × {item.qty}
              </span>
              <strong>{rupees(item.price * item.qty)}</strong>
            </div>
          ))}
          <div className="between">
            <h3>Total</h3>
            <h3>{rupees(total)}</h3>
          </div>
          <p>Payment preference · {paymentMethods[method]}</p>
          <small>
            Saving moves these items from your cart to My orders. You won’t be
            charged and no delivery will be scheduled.
          </small>
          {error && <p role="alert">{error}</p>}
          {warning}
          <button
            className="primary"
            disabled={pending || blocked}
            onClick={place}
          >
            {pending ? "Saving…" : "Save order"}
          </button>
          <button
            disabled={pending}
            onClick={() => {
              show(false);
              setError("");
            }}
          >
            Back to checkout
          </button>
        </Dialog>
      )}
    </section>
  );
}
