import { useState, useEffect } from "react";
import { Link, useLocation, useParams, useNavigate } from "react-router-dom";
import { DetailView, Facts } from "../components/DetailView";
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
  const { id } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!id && ["#market", "#listing"].includes(hash))
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, id]);
  const [items, setItems] = useState(() => records(key, valid));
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
  function save(next) {
    setItems(next);
    if (write(key, next)) showMessage("Marketplace updated");
    else
      showMessage(
        "Storage unavailable. This change lasts until you leave.",
        "error",
      );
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
  function submit(e) {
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
    save([row, ...items.filter((i) => i.id !== row.id)]);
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
            : "This listing is saved only in this browser."}
        </small>
      </DetailView>
    );
  }
  return (
    <div className="stack section">
      <div>
        <h1>Sell your gear</h1>
        <p>
          Try a listing for free. Only people using this browser can see it.
          Sales and payments are simulated.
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
          <button className="primary">
            {form.id ? "Save changes" : "Publish listing"}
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
                          save(
                            items.map((i) =>
                              i.id === item.id ? { ...i, status: "Sold" } : i,
                            ),
                          );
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
          <p>{deleting.name} will be removed from this browser.</p>
          <button
            className="danger"
            onClick={() => {
              if (form.id === deleting.id) edit();
              save(items.filter((i) => i.id !== deleting.id));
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
