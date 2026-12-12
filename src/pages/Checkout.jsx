import { lazy, Suspense, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { MapPin } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  selectCartItems,
  selectCartTotal,
  clearCart,
} from "../store/cartSlice";
import { rupees, productPath } from "../utils/product";
import { request } from "../utils/api";
import Field from "../components/Field";
import Dialog from "../components/Dialog";
const AddressMap = lazy(() => import("../components/AddressMap"));
const options = {
  upi: "UPI",
  card: "Credit or debit card",
  netbanking: "Net banking",
  cod: "Cash on delivery",
};
export default function Checkout() {
  const { user } = useAuth(),
    navigate = useNavigate(),
    dispatch = useDispatch();
  const items = useSelector(selectCartItems),
    total = useSelector(selectCartTotal);
  const [method, choose] = useState("upi"),
    [address, setAddress] = useState(""),
    [map, toggle] = useState(false);
  const [dialog, show] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  async function place() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const { id } = await request("orders", {
        items: items.map(({ id, qty }) => ({ id, qty })),
        method,
      });
      navigate("/order-confirmation?id=" + id, { replace: true });
      dispatch(clearCart());
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }
  function submit(event) {
    event.preventDefault();
    setError("");
    const data = new FormData(event.currentTarget);
    if (address.trim().length < 10 || data.get("name").trim() === "")
      return setError(
        "Enter a name and a sample address of at least ten characters.",
      );
    if (method === "cod") place();
    else show(true);
  }
  if (!items.length)
    return (
      <div className="glass panel narrow stack">
        <h1>Your cart is empty</h1>
        <Link to="/">Browse the store</Link>
      </div>
    );
  return (
    <section className="section stack">
      <h1>Checkout</h1>
      <div className="pair alignStart">
        <form onSubmit={submit} className="glass panel stack">
          <h2>Delivery details</h2>
          <small>Use a sample address. These fields stay on this device.</small>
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
            type="textarea"
            autoComplete="off"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            minLength={10}
            maxLength={500}
          />
          <button type="button" onClick={() => toggle(!map)}>
            <MapPin />
            {map ? "Close map" : "Select on map"}
          </button>
          <small>
            Optional map tiles and pin coordinates are sent to OpenStreetMap
            when used.
          </small>
          {map && (
            <Suspense fallback={<p>Loading map…</p>}>
              <AddressMap
                onAddressSelect={(value) => {
                  setAddress(value);
                  toggle(false);
                }}
              />
            </Suspense>
          )}
          <fieldset className="stack">
            <legend>Payment method</legend>
            {Object.entries(options).map(([id, label]) => (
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
          <button className="primary" disabled={pending}>
            {pending
              ? "Placing order…"
              : method === "cod"
                ? "Place demo order"
                : "Continue to payment"}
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
          <p>Demo only. No money changes hands and no shipment will be made.</p>
        </aside>
      </div>
      {dialog && (
        <Dialog
          title="Demo payment"
          close={() => {
            if (!pending) {
              show(false);
              setError("");
            }
          }}
        >
          <h3>
            {options[method]} · {rupees(total)}
          </h3>
          <p>Simulate the outcome without entering payment details.</p>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={pending} onClick={place}>
            {pending ? "Saving…" : "Simulate successful payment"}
          </button>
          <button
            disabled={pending}
            onClick={() =>
              setError(
                "Demo payment failed. Your cart is unchanged. Try again or close this window.",
              )
            }
          >
            Simulate failed payment
          </button>
        </Dialog>
      )}
    </section>
  );
}
