import { Link } from "react-router-dom";
import { info } from "../data/routes";
import Refund from "./Refund";

const answers = [
  [
    "How do I place an order?",
    "Add items to your cart, sign in with a verified account, enter sample delivery details and choose a simulated payment method. You can review the result under My orders.",
  ],
  [
    "Can I rent a console by the hour?",
    "Choose Rentals, filter by city or console, then enter your hours and extra controllers. The demo shows the rental total and the separate deposit before saving your request.",
  ],
  [
    "Where are my listings?",
    "Signed-in users can open My activity to see listing history, active rentals and previous rental requests. Guest listings stay in the browser where you created them.",
  ],
  [
    "Are these live prices?",
    "No. Store prices and resale estimates are examples in Indian rupees. The demo does not take payments, ship products or arrange meetings.",
  ],
  [
    "How can I reset my password?",
    "Choose Forgot password on the sign-in page. Open the newest link in the email within 30 minutes and choose a new password. This ends previous sessions.",
  ],
  [
    "Can I save an item without buying it?",
    "Use the heart on a product. Open your cart and choose Saved to move it back. Your guest cart and saved items merge into your account at sign-in.",
  ],
];
const content = {
  faq: (
    <>
      {answers.map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </>
  ),
  about: (
    <>
      <p>
        ConsoleVault is a student-built gaming marketplace at Chitkara
        University. It brings together games, pre-owned consoles, accessories
        and PC hardware in one store.
      </p>
      <h2>Try the marketplace</h2>
      <p>
        Explore the <Link to="/games">catalog</Link>, compare{" "}
        <Link to="/rentals">hourly rentals</Link> or estimate what your gear
        might sell for. Orders and listings demonstrate the shopping process
        without moving money or goods.
      </p>
    </>
  ),
  team: (
    <>
      <p>
        ConsoleVault is a Chitkara University project built by gamers interested
        in making pre-owned gear easier to discover.
      </p>
      <p>
        Found a bug or have an idea? <Link to="/contact">Contact the team</Link>
        .
      </p>
    </>
  ),
  support: (
    <>
      <p>Find help for your account and orders.</p>
      <Link to="/faq">Frequently asked questions</Link>
      <Link to="/orders">Order history</Link>
      <Link to="/forgot">Password recovery</Link>
      <Link to="/refund">Returns and cancellations</Link>
      <Link to="/contact">Send a message</Link>
    </>
  ),
  privacy: (
    <>
      <h2>Accounts and orders</h2>
      <p>
        The store keeps your display name, date of birth, email, password hash
        or Google account identifier, sessions and demo orders on its server.
        Your date of birth stays private. Email sign-in updates your display
        name and date of birth. When you sign in, it also stores your cart and
        saved items, cart changes, sale and rental listings, uploaded photos,
        listing changes and rental requests. Removing a listing keeps its
        history. Account deletion removes all of these account records. Stock
        changes remain without a link to your order. Checkout addresses and
        sample rental phone numbers stay on your device. Messages submitted
        through Contact remain in the support inbox with your name and email.
      </p>
      <h2>Cookies and storage</h2>
      <p>
        Essential cookies maintain sign-in and the optional Google sign-in flow.
        The session expires after seven days. Guests share this browser’s local
        cart, saved items, listings, photos and rental activity. Guest cart
        items and saved products move to your account at sign-in. Guest listings
        and requests remain separate on this device. Use sample details. Clear
        site data to erase it. Theme storage is optional and can be changed
        through Cookie settings below.
      </p>
      <h2>External services</h2>
      <p>
        Configured email providers process verification and recovery messages.
        Google sign-in shares verified profile information when enabled. Opening
        the optional map requests OpenStreetMap tiles and moving its pin sends
        coordinates for address lookup. External listing images contact the host
        you specify. We do not sell your data.
      </p>
      <Link to="/contact">Ask about your data</Link>
    </>
  ),
  terms: (
    <>
      <h2>Using the demo</h2>
      <p>
        Use this project to explore a gaming marketplace. The catalog, prices
        and payment results are examples. Orders and rental requests do not
        create real purchases, deliveries or bookings.
      </p>
      <h2>Accounts and submissions</h2>
      <p>
        You must be at least 13 years old to create an account. Use an email you
        control. Keep sign-in links private. Enter sample information for orders
        and listings and use only content you have permission to share. Leave
        real payment details out of every form.
      </p>
      <h2>Help</h2>
      <p>
        See the <Link to="/privacy">privacy policy</Link> for storage details or{" "}
        <Link to="/contact">contact us</Link> about an account or order.
      </p>
    </>
  ),
  refund: <Refund />,
  shipping: (
    <>
      <p>
        The sample shipping window is three to five business days nationwide.
        This demo does not dispatch goods, collect delivery fees or generate
        tracking numbers.
      </p>
      <Link to="/orders">View demo orders</Link>
    </>
  ),
  tradein: (
    <>
      <p>
        Check the estimated resale value of your gear using the{" "}
        <Link to="/sell">price guide</Link>. The estimate depends on category
        and condition. Reference prices are examples. No hardware is collected
        or credit issued in this demo.
      </p>
    </>
  ),
  wallet: (
    <>
      <p>
        The trade-in wallet is a concept for using store credit on future
        purchases. This demo holds no funds and accepts no deposits.
      </p>
      <Link to="/tradein">About trade-ins</Link>
    </>
  ),
};
export default function StaticPage({ name }) {
  return (
    <article className="reading section stack">
      <h1>{info[name]}</h1>
      <div className="glass panel stack prose">{content[name]}</div>
    </article>
  );
}
