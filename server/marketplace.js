import { randomUUID } from "node:crypto";
import { categories } from "../src/data/market.js";
import { withPhotos, savePhotos } from "./photos.js";
import { imageLink, photosOf } from "../src/utils/listingPhotos.js";
import { clean, requireThat } from "./security.js";

const sales =
  "SELECT id,created,updated,name,category,item_condition AS `condition`,image,description,price,status FROM sale_listings";
const rentals = `SELECT id,created,updated,console_name AS consoleName,console_type AS type,item_condition AS \`condition\`,
  city,hourly_rate AS hourlyRate,min_hours AS minHours,included_controllers AS includedControllers,
  extra_controller_price AS extraControllerPrice,deposit,delivery,owner_name AS ownerName,notes,status FROM rental_listings`;
const requests = `SELECT id,listing_id AS listingId,created,console_name AS consoleName,renter_date AS renterDate,
 hours,extra_controllers AS extraControllers,total,deposit,status FROM rental_requests`;
const allowed = (value, options) => {
  requireThat(options.includes(value), "Select a valid listing option.");
  return value;
};
function integer(value, min, max) {
  requireThat(
    Number.isSafeInteger(value) && value >= min && value <= max,
    "Choose a number between " + min + " and " + max + ".",
  );
  return value;
}
function saleFields(p) {
  const first = photosOf(p)?.[0];
  const image = imageLink(first) ? first : "";
  return [
    clean(p.name, "product name", 100),
    allowed(p.category, categories),
    allowed(p.condition, ["New", "Like New", "Good", "Fair"]),
    image,
    clean(p.description, "description", 1000),
    integer(p.price, 1, 10000000),
  ];
}
function rentalFields(p) {
  return [
    clean(p.consoleName, "console name", 90),
    allowed(p.type, ["PS5", "PS4", "Xbox", "Switch", "PC", "Other"]),
    allowed(p.condition, ["Good", "Like New", "Excellent", "Fair"]),
    clean(p.city, "city", 70),
    integer(p.hourlyRate, 1, 100000),
    integer(p.minHours, 1, 168),
    integer(p.includedControllers, 1, 12),
    integer(p.extraControllerPrice, 0, 10000),
    integer(p.deposit, 0, 1000000),
    allowed(p.delivery, ["Pickup Only", "Can Deliver", "Both"]),
    clean(p.ownerName, "display name", 70),
    clean(p.notes ?? "", "notes", 400, 0),
  ];
}
export async function market(db, user) {
  const [saleItems, rentalItems, bookings] = await Promise.all([
    db.all(
      sales + " WHERE user_id=? AND status<>'Deleted' ORDER BY updated DESC",
      user,
    ),
    db.all(
      rentals + " WHERE user_id=? AND status='Active' ORDER BY updated DESC",
      user,
    ),
    db.all(requests + " WHERE user_id=? ORDER BY created DESC", user),
  ]);
  await withPhotos(db, user, [...saleItems, ...rentalItems]);
  return { sales: saleItems, rentals: rentalItems, requests: bookings };
}
export async function changeListing(tx, user, data) {
  const kind = allowed(data.kind, ["sale", "rental"]);
  const action = allowed(
    data.action,
    kind === "sale"
      ? ["created", "updated", "sold", "deleted"]
      : ["created", "deleted"],
  );
  const select = kind === "sale" ? sales : rentals;
  const now = Date.now();
  const id =
    action === "created" ? randomUUID() : clean(data.id, "listing", 36, 36);
  const find = () =>
    tx.one(select + " WHERE user_id=? AND id=? FOR UPDATE", user, id);
  const item = data.item ?? {};
  if (action === "created") {
    if (kind === "sale")
      await tx.run(
        "INSERT INTO sale_listings (id,user_id,created,updated,name,category,item_condition,image,description,price,status) VALUES(?,?,?,?,?,?,?,?,?,?,'Active')",
        id,
        user,
        now,
        now,
        ...saleFields(item),
      );
    else
      await tx.run(
        "INSERT INTO rental_listings (id,user_id,created,updated,console_name,console_type,item_condition,city,hourly_rate,min_hours,included_controllers,extra_controller_price,deposit,delivery,owner_name,notes,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'Active')",
        id,
        user,
        now,
        now,
        ...rentalFields(item),
      );
  } else {
    const previous = await find();
    requireThat(
      previous && previous.status !== "Deleted",
      "Listing unavailable.",
      404,
    );
    requireThat(
      previous.status === "Active" || action === "deleted",
      "This listing has already sold.",
      409,
    );
    if (action === "updated")
      await tx.run(
        "UPDATE sale_listings SET updated=?,name=?,category=?,item_condition=?,image=?,description=?,price=? WHERE user_id=? AND id=?",
        now,
        ...saleFields(item),
        user,
        id,
      );
    else {
      const table = kind === "sale" ? "sale_listings" : "rental_listings";
      await tx.run(
        "UPDATE " + table + " SET updated=?, status=? WHERE user_id=? AND id=?",
        now,
        action === "sold" ? "Sold" : "Deleted",
        user,
        id,
      );
    }
  }
  const saved = await find();
  const images = await savePhotos(tx, user, id, action, item);
  saved.images = images.length ? images : photosOf(saved);
  await tx.run(
    "INSERT INTO listing_history (user_id,listing_id,kind,created,action,snapshot) VALUES(?,?,?,?,?,?)",
    user,
    id,
    kind,
    now,
    action,
    JSON.stringify(saved),
  );
  return saved;
}
export async function book(tx, user, data) {
  const id = clean(data.listingId, "rental", 48);
  const item = await tx.one(
    rentals + " WHERE id=? AND user_id=? AND status='Active' FOR UPDATE",
    id,
    user,
  );
  requireThat(item, "This rental is no longer available.", 404);
  const hours = integer(data.hours, item.minHours, 168);
  const extra = integer(data.extraControllers, 0, 12);
  const date = clean(data.renterDate, "rental date", 10, 10);
  const parsed = new Date(date + "T00:00:00.000Z");
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  requireThat(
    Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === date &&
      date >= today,
    "Choose a current or future rental date.",
  );
  const total = item.hourlyRate * hours + item.extraControllerPrice * extra;
  const requestId = randomUUID();
  await tx.run(
    "INSERT INTO rental_requests (id,user_id,listing_id,created,console_name,renter_date,hours,extra_controllers,total,deposit) VALUES(?,?,?,?,?,?,?,?,?,?)",
    requestId,
    user,
    id,
    Date.now(),
    item.consoleName,
    date,
    hours,
    extra,
    total,
    item.deposit,
  );
  return tx.one(requests + " WHERE user_id=? AND id=?", user, requestId);
}

// Page by immutable event id so newly added entries never move older pages.
export async function history(db, user, params) {
  const kind = allowed(params.get("kind"), ["cart", "listings"]);
  const before = Number(params.get("before") ?? Number.MAX_SAFE_INTEGER);
  requireThat(
    Number.isSafeInteger(before) && before > 0,
    "Invalid history cursor.",
  );
  const select =
    kind === "cart"
      ? "SELECT id,created,action,snapshot FROM cart_history"
      : "SELECT id,created,kind,action,snapshot FROM listing_history";
  const rows = await db.all(
    select + " WHERE user_id=? AND id<? ORDER BY id DESC LIMIT 21",
    user,
    before,
  );
  return { events: rows.slice(0, 20), more: rows.length > 20 };
}
