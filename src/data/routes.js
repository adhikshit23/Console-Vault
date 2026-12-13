import catalog from "./catalog.js";
import { samples } from "./market.js";
import { seeds } from "./rentals.js";

export const departments = {
  games: "Games",
  consoles: "Consoles",
  accessories: "Accessories",
  "pc-components": "PC components",
};
export const info = {
  about: "About us",
  faq: "Frequently asked questions",
  privacy: "Privacy policy",
  terms: "Terms of service",
  refund: "Cancellation and refunds",
  shipping: "Shipping policy",
  tradein: "Trade-in policy",
  team: "Meet the team",
  support: "Help and support",
  wallet: "ConsoleVault wallet",
};
export const pages = {
  "": "Store",
  ...departments,
  rentals: "Rentals",
  sell: "Sell",
  contact: "Contact us",
  ...info,
};
export const privatePages = {
  login: "Sign in",
  signup: "Create account",
  verify: "Verify email",
  forgot: "Forgot password",
  reset: "Reset password",
  cart: "Cart",
  account: "My account",
  orders: "My orders",
  history: "My activity",
  "order-confirmation": "Order confirmation",
  settings: "Account settings",
};
// Only built-in inventory belongs in a public sitemap. A listing may belong
// to a signed-in account or to a guest on this device.
export const itemPages = new Map([
  ...catalog.map((p) => ["product/" + p.id, { name: p.title, image: p.image }]),
  ...seeds.map((p) => [
    "rentals/" + p.id,
    { name: p.consoleName + " rental in " + p.city },
  ]),
  ...samples.map((p) => [
    "sell/" + p.id,
    { name: p.name + " · Marketplace", image: p.image },
  ]),
]);
const localItem = /^(sell|rentals)\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export function meta(path) {
  const slug = path.replace(/^\/|\/$/g, "");
  const item = itemPages.get(slug);
  if (item || localItem.test(slug) || /^sell\/listing-\d{13}$/.test(slug)) {
    const name = item?.name || "Marketplace listing";
    return {
      index: !!item,
      found: true,
      title: name + " | ConsoleVault",
      image: item?.image,
      description:
        name +
        " at ConsoleVault. View details and compare prices in the demo marketplace.",
    };
  }
  const index = Object.hasOwn(pages, slug);
  const found = index || Object.hasOwn(privatePages, slug);
  const name = index
    ? pages[slug]
    : found
      ? privatePages[slug]
      : "Page not found";
  return {
    found,
    index,
    title: slug
      ? name + " | ConsoleVault"
      : "ConsoleVault | Games, consoles and rentals",
    description: slug
      ? name +
        " at ConsoleVault. Explore the gaming marketplace, browse gear and manage your demo purchases."
      : "Browse games, pre-owned consoles, accessories and PC components, compare rental rates and list your gear at ConsoleVault.",
  };
}
