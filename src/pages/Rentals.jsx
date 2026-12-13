import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { MapPin, Gamepad2, Minus, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { ListingGallery, PhotoEditor } from "../components/ListingPhotos";
import { photosOf, validGuestPhotos } from "../utils/listingPhotos";
import { rupees } from "../utils/product";
import { records, write } from "../utils/storage";
import Field from "../components/Field";
import Dialog from "../components/Dialog";
import { DetailView, Facts } from "../components/DetailView";
import MarketData from "../components/MarketData";
import { request } from "../utils/api";
import NotFound from "./NotFound";

const types = ["PS5", "PS4", "Xbox", "Switch", "PC", "Other"];
const amounts = [
  ["hourlyRate", "Hourly rate (₹)", 250, 1, 100000],
  ["minHours", "Minimum hours", 2, 1, 168],
  ["includedControllers", "Included controllers", 1, 1, 12],
  ["extraControllerPrice", "Per extra controller (₹)", 100, 0, 10000],
  ["deposit", "Refundable deposit (₹)", 1000, 0, 1000000],
];
const listed = "consolevault_rental_listings",
  requested = "consolevault_rental_bookings";
const strings = (item, keys) => keys.every((k) => typeof item[k] === "string");
const validListing = (item) =>
  validGuestPhotos(item) &&
  !item.id.startsWith("RENT-SEED-") &&
  strings(item, [
    "consoleName",
    "city",
    "condition",
    "ownerName",
    "delivery",
    "type",
  ]) &&
  types.includes(item.type) &&
  amounts.every(
    ([k, , , min, max]) =>
      Number.isInteger(item[k]) && item[k] >= min && item[k] <= max,
  );
const validBooking = (item) =>
  strings(item, ["consoleName", "renterDate"]) &&
  [item.total, item.hours, item.extraControllers].every(Number.isSafeInteger);
const phone = {
  type: "tel",
  label: "Sample phone number",
  pattern: "(?:[+]91[ ]?)?[0-9]{10}",
  title: "Use ten digits with an optional +91 prefix.",
  placeholder: "0000000000",
  autoComplete: "off",
};
function Listing({ save, name }) {
  const [images, setImages] = useState([]),
    [uploading, setUploading] = useState(false);
  const [pending, busy] = useState(false),
    [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const row = Object.fromEntries(new FormData(event.currentTarget));
    for (const key in row) row[key] = row[key].trim();
    for (const [k] of amounts) row[k] = Number(row[k]);
    delete row.phone;
    row.images = images;
    if (pending || uploading) return;
    busy(true);
    try {
      await save({ ...row, id: crypto.randomUUID() });
    } catch (error) {
      setError(error.message);
    } finally {
      busy(false);
    }
  }
  return (
    <form className="glass panel stack" onSubmit={submit}>
      <h2>List your console</h2>
      <div className="pair">
        <Field name="consoleName" label="Console name" maxLength={90} />
        <Field name="type" label="Console type" options={types} />
        <Field
          name="condition"
          label="Condition"
          options={["Good", "Like New", "Excellent", "Fair"]}
        />
        <Field name="city" label="City or area" maxLength={70} />
        {amounts.map(([key, label, value, min, max]) => (
          <Field
            key={key}
            name={key}
            label={label}
            type="number"
            min={min}
            max={max}
            defaultValue={value}
          />
        ))}
        <Field
          name="delivery"
          label="Handover"
          options={["Pickup Only", "Can Deliver", "Both"]}
        />
        <Field
          name="ownerName"
          label="Display name"
          defaultValue={name}
          maxLength={70}
        />
        <Field name="phone" {...phone} />
      </div>
      <PhotoEditor
        images={images}
        onChange={setImages}
        busy={uploading}
        setBusy={setUploading}
        disabled={pending}
      />
      <Field
        name="notes"
        label="Notes (optional)"
        type="textarea"
        required={false}
        maxLength={400}
      />
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={pending || uploading}>
        {pending ? "Saving…" : "List my console"}
      </button>
    </form>
  );
}
function Stepper({ label, value, onChange, min, max }) {
  return (
    <div className="between">
      <span>{label}</span>
      <div className="row">
        <button
          type="button"
          className="icon"
          disabled={value <= min}
          aria-label={"Decrease " + label}
          onClick={() => onChange(value - 1)}
        >
          <Minus />
        </button>
        <strong>{value}</strong>
        <button
          type="button"
          className="icon"
          disabled={value >= max}
          aria-label={"Increase " + label}
          onClick={() => onChange(value + 1)}
        >
          <Plus />
        </button>
      </div>
    </div>
  );
}
function Booking({ item, close, save, name }) {
  const [pending, busy] = useState(false),
    [error, setError] = useState("");
  const [hours, h] = useState(item.minHours),
    [extra, x] = useState(0),
    [date, setDate] = useState("");
  const subtotal = hours * item.hourlyRate,
    addons = extra * item.extraControllerPrice;
  const today = new Date();
  const minDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  async function submit(e) {
    e.preventDefault();
    if (pending) return;
    busy(true);
    const renterDate = new FormData(e.currentTarget).get("date");
    try {
      await save({
        listingId: item.id,
        id: crypto.randomUUID(),
        consoleName: item.consoleName,
        hours,
        extraControllers: extra,
        total: subtotal + addons,
        renterDate,
      });
      setDate(renterDate);
    } catch (error) {
      setError(error.message);
    } finally {
      busy(false);
    }
  }
  return (
    <Dialog title={item.consoleName} close={close}>
      {date ? (
        <div className="stack" role="status">
          <h3>Demo request saved</h3>
          <p>
            {date} · {hours} h · {extra} extra controllers ·{" "}
            {rupees(subtotal + addons)} plus {rupees(item.deposit)} deposit
          </p>
          <p>No message was sent to {item.ownerName}.</p>
          <button onClick={close}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} className="stack">
          <p>
            {item.city} · {item.includedControllers} controller
            {item.includedControllers === 1 ? "" : "s"} included ·{" "}
            {item.minHours} h minimum
          </p>
          <Stepper
            label="Hours"
            value={hours}
            onChange={h}
            min={item.minHours}
            max={168}
          />
          <Stepper
            label="Extra controllers"
            value={extra}
            onChange={x}
            min={0}
            max={12}
          />
          <Field
            label="Display name"
            name="name"
            defaultValue={name}
            maxLength={70}
          />
          <Field name="phone" {...phone} />
          <Field label="Preferred date" name="date" type="date" min={minDate} />
          <small>
            {rupees(subtotal)} rental + {rupees(addons)} controllers. Separate
            deposit of {rupees(item.deposit)}.
          </small>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={pending}>
            Request rental · {rupees(subtotal + addons)}
          </button>
        </form>
      )}
    </Dialog>
  );
}
export default function Rentals() {
  return <MarketData view={RentalPage} />;
}
function RentalPage({ accountId, market }) {
  const [params, set] = useSearchParams();
  const { id } = useParams();
  const list = params.get("tab") === "list";
  const [items, setItems] = useState(
    () =>
      market?.rentals ??
      records(listed, validListing).map(({ ownerPhone, ...item }) => item),
  );
  const [bookings, setBookings] = useState(
    () =>
      market?.requests ??
      records(requested, validBooking).map(
        ({ id, consoleName, hours, extraControllers, total, renterDate }) => ({
          id,
          consoleName,
          hours,
          extraControllers,
          total,
          renterDate,
        }),
      ),
  );
  const [remove, askRemove] = useState(null),
    [removing, setRemoving] = useState(false),
    [removalError, setRemovalError] = useState("");
  const [active, select] = useState(null),
    [type, setType] = useState("All"),
    [city, setCity] = useState("");
  const { user } = useAuth(),
    { showMessage } = useUI();
  const matches = items.filter(
    (item) =>
      (type === "All" || item.type === type) &&
      item.city.toLowerCase().includes(city.trim().toLowerCase()),
  );
  function persist(key, next, change) {
    if (!accountId && !write(key, next))
      throw Error(
        "Could not save to this browser. Free some storage or sign in.",
      );
    change(next);
    showMessage(key === listed ? "Console listed" : "Demo request saved");
  }
  const booking = active && (
    <Booking
      item={active}
      name={user?.name}
      save={async (row) => {
        const { listingId, hours, extraControllers, renterDate } = row;
        const saved = accountId
          ? await request("requests", {
              accountId,
              listingId,
              hours,
              extraControllers,
              renterDate,
            })
          : row;
        persist(requested, [saved, ...bookings], setBookings);
      }}
      close={() => select(null)}
    />
  );
  if (id) {
    const item = items.find((row) => row.id === id);
    if (!item) return <NotFound />;
    return (
      <DetailView
        group="rentals"
        label="Rentals"
        title={item.consoleName}
        visual={
          photosOf(item).length ? (
            <ListingGallery item={item} key={item.id} />
          ) : (
            <div className="rentalArt">
              <Gamepad2 aria-hidden="true" />
              <strong>{item.type}</strong>
              <span className="row">
                <MapPin />
                {item.city}
              </span>
            </div>
          )
        }
      >
        <span className="eyebrow detailCategory">
          Hourly rental · {item.condition}
        </span>
        <h1>{item.consoleName}</h1>
        <p>
          Listed by {item.ownerName} in {item.city}.{" "}
          {typeof item.notes === "string" && item.notes}
        </p>
        <Facts
          rows={[
            [
              "Handover",
              item.delivery === "Both" ? "Pickup or delivery" : item.delivery,
            ],
            [
              "Minimum rental",
              item.minHours + (item.minHours === 1 ? " hour" : " hours"),
            ],
            ["Included controllers", item.includedControllers],
            ["Extra controller", rupees(item.extraControllerPrice)],
            ["Refundable deposit", rupees(item.deposit)],
          ]}
        />
        <div className="priceRow between">
          <strong className="detailPrice">{rupees(item.hourlyRate)}/h</strong>
          <small>
            From {rupees(item.hourlyRate * item.minHours)} + deposit
          </small>
        </div>
        <button className="primary" onClick={() => select(item)}>
          <Gamepad2 /> Rent this console
        </button>

        <small>
          {accountId
            ? "Demo requests are saved in your account."
            : "Guest requests stay on this device."}{" "}
          No payment is taken.
        </small>
        {booking}
      </DetailView>
    );
  }
  return (
    <div className="stack section">
      <div>
        <h1>Console rentals</h1>
        <p>
          Explore hourly rates or list your own.{" "}
          {accountId ? (
            <>
              Saved to your account.{" "}
              <Link to="/history?tab=requests">Request history</Link>
            </>
          ) : (
            <>
              Guest activity stays in this browser.{" "}
              <Link to="/login">Sign in</Link> first to save requests and
              listings to your account.
            </>
          )}{" "}
          Use sample details.
        </p>
      </div>
      <div className="row">
        <Link className={"button " + (!list ? "primary" : "")} to="/rentals">
          Browse rentals
        </Link>
        <Link className={"button " + (list ? "primary" : "")} to="?tab=list">
          List a console
        </Link>
      </div>
      {list ? (
        <Listing
          name={user?.name}
          save={async (row) => {
            const saved = accountId
              ? await request("listings", {
                  accountId,
                  kind: "rental",
                  action: "created",
                  item: row,
                })
              : row;
            persist(listed, [saved, ...items], setItems);
            setType("All");
            setCity("");
            set({});
          }}
        />
      ) : (
        <>
          <div className="between">
            <div className="row">
              {["All", ...types].map((t) => (
                <button
                  key={t}
                  aria-pressed={t === type}
                  onClick={() => setType(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="compact"
              aria-label="City or area"
              placeholder="City or area"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          <div className="tiles">
            {matches.map((item) => (
              <article className="glass panel stack listingCard" key={item.id}>
                {!!photosOf(item).length && <ListingGallery item={item} />}
                <div className="between">
                  <span className="eyebrow">
                    <MapPin />
                    {item.city}
                  </span>
                  <small>{item.condition}</small>
                </div>
                <h2>
                  <Link
                    className="cardLink"
                    to={"/rentals/" + encodeURIComponent(item.id)}
                  >
                    {item.consoleName}
                  </Link>
                </h2>
                <small>
                  {item.ownerName} ·{" "}
                  {item.delivery === "Both"
                    ? "Pickup or delivery"
                    : item.delivery}
                </small>
                <p>
                  {item.includedControllers} controller
                  {item.includedControllers === 1 ? "" : "s"} included ·{" "}
                  {rupees(item.extraControllerPrice)} per extra controller
                  <br />
                  {item.minHours} h minimum · {rupees(item.deposit)} deposit
                </p>
                {typeof item.notes === "string" && item.notes && (
                  <small>{item.notes}</small>
                )}
                <button className="primary push" onClick={() => select(item)}>
                  <Gamepad2 /> Rent · {rupees(item.hourlyRate)}/h
                </button>
              </article>
            ))}
          </div>
          {!matches.length && (
            <p role="status">
              {items.length
                ? "No matches. Try a different city or console."
                : "No rentals yet. List a console to get started."}
            </p>
          )}
        </>
      )}
      <section className="glass panel pair">
        <div className="stack">
          <h2>My listings ({items.length})</h2>
          {!items.length && <p>No consoles listed yet.</p>}
          {items.map((i) => (
            <div key={i.id} className="between">
              <Link to={"/rentals/" + encodeURIComponent(i.id)}>
                {i.consoleName}
              </Link>{" "}
              · {i.city} · {rupees(i.hourlyRate)}/h
              <button
                className="plain"
                onClick={() => {
                  setRemovalError("");
                  askRemove(i);
                }}
              >
                Remove listing
              </button>
            </div>
          ))}
          {accountId && <Link to="/history?tab=listings">Listing history</Link>}
        </div>
        <div className="stack">
          <h2>My requests ({bookings.length})</h2>
          {!bookings.length && <p>No rental requests yet.</p>}
          {bookings.map((i) => (
            <p key={i.id}>
              {i.consoleName} · {i.renterDate} · {i.hours} h ·{" "}
              {i.extraControllers} extra · {rupees(i.total)}
            </p>
          ))}
        </div>
      </section>
      {remove && (
        <Dialog title="Remove rental?" close={() => askRemove(null)}>
          <p>
            Remove {remove.consoleName} from your rentals? Previous requests
            will stay in your history.
          </p>
          {removalError && <p role="alert">{removalError}</p>}
          <button
            className="danger"
            disabled={removing}
            onClick={async () => {
              setRemoving(true);
              try {
                if (accountId)
                  await request("listings", {
                    accountId,
                    kind: "rental",
                    action: "deleted",
                    id: remove.id,
                  });
                const remaining = items.filter((i) => i.id !== remove.id);
                if (!accountId && !write(listed, remaining))
                  throw Error("Could not update this browser’s listings.");
                setItems(remaining);
                askRemove(null);
                showMessage("Rental removed.");
              } catch (error) {
                setRemovalError(error.message);
              } finally {
                setRemoving(false);
              }
            }}
          >
            Remove rental
          </button>
        </Dialog>
      )}
      {booking}
    </div>
  );
}
