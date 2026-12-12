import catalog from "../data/catalog.js";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export const rupees = (n) => money.format(n);
export const byId = new Map(catalog.map((p) => [p.id, p]));
export const productPath = ({ id }) => "/product/" + encodeURIComponent(id);
export const groups = {
  games: ["action", "adventure", "rpg"],
  consoles: ["console"],
  accessories: ["accessory"],
  "pc-components": ["pc"],
};
export const isGame = (product) => groups.games.includes(product.category);
export const groupFor = (product) =>
  Object.keys(groups).find((key) => groups[key].includes(product.category));
export const labels = {
  action: "Action",
  adventure: "Adventure",
  rpg: "RPG",
  console: "Console",
  accessory: "Accessory",
  pc: "PC component",
};
export const quantityLimit = 99;

// Older cards used different names and prices for the same catalog photograph.
export function restoreCart(value) {
  if (!Array.isArray(value)) return [];
  const rows = new Map();
  for (const row of value) {
    if (!row || !Number.isSafeInteger(row.qty) || row.qty < 1) continue;
    const oldImage =
      typeof row.image === "string" && row.image.match(/\/EA_(\d+)$/)?.[1];
    const product =
      byId.get(row.id) ||
      byId.get(oldImage) ||
      catalog.find((p) => p.title === row.name);
    if (product)
      rows.set(product.id, {
        ...product,
        qty: Math.min(
          quantityLimit,
          (rows.get(product.id)?.qty || 0) + row.qty,
        ),
      });
  }
  return Array.from(rows.values());
}
