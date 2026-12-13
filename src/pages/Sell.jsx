import { useState, useEffect } from "react";
import { Link, useLocation, useParams, useNavigate } from "react-router-dom";
import { DetailView, Facts } from "../components/DetailView";
import MarketData from "../components/MarketData";
import { request } from "../utils/api";
import NotFound from "./NotFound";
import { Gamepad2 } from "lucide-react";
import {
  getSuggestedPrice,
  categories,
  references,
  samples,
} from "../data/market";
import { rupees } from "../utils/product";
import { records, write } from "../utils/storage";
import { useUI } from "../context/UIContext";
import Dialog from "../components/Dialog";
import Field from "../components/Field";

const key = "consolevault_sell_listings";
const conditions = ["New", "Like New", "Good", "Fair"];
const initial = {
  name: "",
  category: "Games",
  condition: "Good",
  image: "",
  description: "",
  price: "",
};
function valid(row) {
  if (!["Active", "Sold"].includes(row.status)) return false;
  if (
    !Object.keys(initial).every(
      (k) => k === "price" || typeof row[k] === "string",
    )
  )
    return false;
  if (
    !row.name.trim() ||
    !row.description.trim() ||
    !categories.includes(row.category) ||
    !conditions.includes(row.condition)
  )
    return false;
  if (!Number.isSafeInteger(row.price) || row.price < 1 || row.price > 10000000)
    return false;
  try {
    if (!row.image) return true;
    const url = new URL(row.image);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
function Photo({ item }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="photo">
      {item.image && !failed ? (
        <img
          src={item.image}
          alt={item.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <Gamepad2 size={64} />
      )}
    </div>
  );
}
export default function Sell() {
  return <MarketData view={SellPage} />;
}
function SellPage({ accountId, market }) {
  const [pending, setPending] = useState(false);
  const { id } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!id && ["#market", "#listing"].includes(hash))
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, id]);
  const [items, setItems] = useState(
    () => market?.sales ?? records(key, valid),
  );
  const [form, setForm] = useState(initial),
    [check, showCheck] = useState(false),
    [deleting, ask] = useState(null);
  const [query, search] = useState(""),
    [category, filter] = useState("All categories"),
    [error, setError] = useState("");
  const { showMessage } = useUI();
  const term = form.name.trim().toLowerCase();
  const matches = term
    ? references.filter((i) =>
        [i.name, i.brand].some((t) => t.toLowerCase().includes(term)),
      )
    : [];
  const inventory = [...items, ...samples];
  const results = inventory.filter(
    (i) =>
      (i.category === category || category === "All categories") &&
      (i.name + " " + i.category)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function save(action, item) {
    if (pending) return false;
    setPending(true);
    setError("");
    try {
      const saved = accountId
        ? await request("listings", {
            accountId,
            kind: "sale",
            action,
            id: item.id,
            item,
          })
        : item;
      const next = items.filter((row) => row.id !== item.id);
      if (action !== "deleted") next.unshift(saved);
      setItems(next);
      if (!accountId && !write(key, next))
        showMessage(
          "Storage unavailable. This change lasts until you leave.",
          "error",
        );
      else showMessage("Marketplace updated");
      return true;
    } catch (error) {
      setError(error.message);
      showMessage(error.message, "error");
      return false;
    } finally {
      setPending(false);
    }
  }
  function edit(item = initial) {
    setForm(item);
    showCheck(false);
    setError("");
  }
  function control(name) {
    return {
      name,
      value: form[name],
      onChange: (e) => {
        setForm({ ...form, [name]: e.target.value });
        if (name === "name") showCheck(false);
        setError("");
      },
    };
  }
  async function submit(e) {
    e.preventDefault();
    const row = {
      ...form,
      id: form.id || crypto.randomUUID(),
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      status: "Active",
    };
    if (!valid(row))
      return setError(
        "Include a name, a description and a valid price. Image links must use HTTPS without credentials.",
      );
    if (!(await save(form.id ? "updated" : "created", row))) return;
    edit();
    search("");
    filter("All categories");
    document.getElementById("market").scrollIntoView();
  }
  if (id) {
    const item = inventory.find((row) => row.id === id);
    if (!item) return <NotFound />;
    return (
      <DetailView
        group="sell"
        label="Marketplace"
        returnTo="/sell#market"
        title={item.name}
        visual={<Photo item={item} key={item.image} />}
      >
        <span className="eyebrow detailCategory">{item.status}</span>
        <h1>{item.name}</h1>
        <p>{item.description}</p>
        <Facts
          rows={[
            ["Category", item.category],
            ["Condition", item.condition],
            ["Status", item.status],
          ]}
        />
        <div className="priceRow between">
          <strong className="detailPrice">{rupees(item.price)}</strong>
          <small>Asking price</small>
        </div>
        {!item.demo && item.status !== "Sold" ? (
          <button
            className="primary"
            onClick={() => {
              edit(item);
              navigate("/sell#listing");
            }}
          >
            Edit listing
          </button>
        ) : (
          <Link className="button primary" to="/sell#market">
            Browse marketplace
          </Link>
        )}
        <small>
          {item.demo
            ? "Example resale listing. Sales are simulated."
            : accountId
              ? "Saved in your account."
              : "This guest listing is saved only in this browser."}
        </small>
      </DetailView>
    );
  }
  return (
    <div className="stack section">
      <div>
        <h1>Sell your gear</h1>
        <p>
          {accountId ? (
            <>
              Your listings are saved to your account.{" "}
              <Link to="/history?tab=listings">Listing history</Link>
            </>
          ) : (
            <>
              Guest listings stay in this browser.{" "}
              <Link to="/login">Sign in</Link> before listing to save activity
              to your account.
            </>
          )}{" "}
          Sales are simulated.
        </p>
      </div>
      <div className="pair alignStart">
        <form onSubmit={submit} className="glass panel stack" id="listing">
          <h2>{form.id ? "Edit listing" : "List a product"}</h2>
          <Field
            label="Product name"
            maxLength={100}
            placeholder="PlayStation 5 Slim"
            {...control("name")}
          />
          <div className="pair">
            <Field
              label="Category"
              options={categories}
              {...control("category")}
            />
            <Field
              label="Condition"
              options={conditions}
              {...control("condition")}
            />
          </div>
          <Field
            type="number"
            label="Asking price (₹)"
            min="1"
            max="10000000"
            {...control("price")}
          />
          <Field
            label="Image URL (optional)"
            type="url"
            maxLength={1500}
            required={false}
            placeholder="https://"
            {...control("image")}
          />
          <Field
            label="Description"
            type="textarea"
            maxLength={1000}
            {...control("description")}
          />
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={pending}>
            {pending ? "Saving…" : form.id ? "Save changes" : "Publish listing"}
          </button>
          {form.id && (
            <button type="button" onClick={() => edit()}>
              Cancel
            </button>
          )}
        </form>
        <aside className="glass panel stack">
          <h2>Price guide</h2>
          <p>
            Sample prices for this demo. Check a product or brand to compare new
            prices.
          </p>
          <button
            onClick={() =>
              setForm({
                ...form,
                price: getSuggestedPrice(form.category, form.condition),
              })
            }
          >
            Use estimate ·{" "}
            {rupees(getSuggestedPrice(form.category, form.condition))}
          </button>
          <button onClick={() => showCheck(true)}>Check market price</button>
          {check && (
            <div className="stack" role="status">
              {!matches.length && (
                <p>
                  {term
                    ? "No match. Try Sony or Apple."
                    : "Enter a product name first."}
                </p>
              )}
              {matches.map((m) => (
                <button
                  key={m.name}
                  onClick={() => setForm({ ...form, price: m.price })}
                >
                  {m.name} · Use {rupees(m.price)}
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
      <section id="market" className="stack">
        <div className="between">
          <h2>Marketplace</h2>
          <small>{items.length} of your listings</small>
        </div>
        <div className="pair">
          <input
            type="search"
            aria-label="Search marketplace"
            placeholder="Search marketplace"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Filter category"
            value={category}
            onChange={(e) => filter(e.target.value)}
          >
            {["All categories", ...categories].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        {!results.length && <p role="status">No matching listings.</p>}
        <div className="tiles">
          {results.map((item) => (
            <article className="glass panel stack listingCard" key={item.id}>
              <Photo item={item} key={item.image} />
              <small>
                {item.category} · {item.condition} · {item.status}
              </small>
              <h3>
                <Link
                  className="cardLink"
                  to={"/sell/" + encodeURIComponent(item.id)}
                >
                  {item.name}
                </Link>
              </h3>
              <strong>{rupees(item.price)}</strong>
              <p>{item.description}</p>
              {!item.demo && (
                <div className="row push">
                  {item.status !== "Sold" && (
                    <>
                      <button
                        onClick={() => {
                          edit(item);
                          document.getElementById("listing").scrollIntoView();
                        }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => {
                          if (form.id === item.id) edit();
                          save("sold", { ...item, status: "Sold" });
                        }}
                      >
                        Mark sold
                      </button>
                    </>
                  )}
                  <button className="danger" onClick={() => ask(item)}>
                    Delete
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
      {deleting && (
        <Dialog title="Delete listing?" close={() => ask(null)}>
          <p>
            {deleting.name} will be removed from your listings.
            {accountId && " Its history will remain in your account."}
          </p>
          {error && <p role="alert">{error}</p>}
          <button
            className="danger"
            disabled={pending}
            onClick={async () => {
              if (!(await save("deleted", deleting))) return;
              if (form.id === deleting.id) edit();
              ask(null);
            }}
          >
            Delete listing
          </button>
        </Dialog>
      )}
    </div>
  );
}
