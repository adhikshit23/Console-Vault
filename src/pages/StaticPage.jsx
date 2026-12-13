import { Link } from "react-router-dom";
import { info } from "../data/routes";
import Refund from "./Refund";

const answers = [
  [
    "How do I save an order?",
    "Add items to your cart and sign in. Choose a payment option and review the total. Complete the test payment or select Save order. You can find it later in My orders. No money is charged and no delivery is scheduled.",
  ],
  [
    "How do I calculate a rental price?",
    "Open a console listing and choose Plan rental. Set the number of hours and extra controllers to see the total. The refundable deposit appears separately. Saving the request keeps it in My requests without reserving the console.",
  ],
  [
    "Where are my listings?",
    "Signed-in users can open My activity to see listing history, active rentals and previous rental requests. Guest listings stay in the browser where you created them.",
  ],
  [
    "How does the price guide work?",
    "Choose a category and condition on the Sell page for a suggested price in rupees. You can also look up a product or brand and compare prices before setting your own.",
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
        ConsoleVault brings games, consoles, controllers and PC components
        together. Check which platform a game supports, compare prices and save
        your favourites for later.
      </p>
      <h2>Make room for your next upgrade</h2>
      <p>
        Check the <Link to="/sell">resale value of your gear</Link>, add photos
        and set an asking price. If you want to keep your console, you can also{" "}
        <Link to="/rentals?tab=list">list it for hourly rentals</Link>.
      </p>
    </>
  ),
  team: (
    <>
      <p>
        We built ConsoleVault to answer the questions we ask when upgrading our
        own setups. Will this game run on my console? What is my old controller
        worth? What would a weekend rental cost?
      </p>
      <p>
        Have feedback or a product suggestion?{" "}
        <Link to="/contact">Contact the team</Link>.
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
        or Google account identifier, sessions and saved orders on its server.
        Your date of birth stays private. Email sign-in updates your display
        name and date of birth. When you sign in, it also stores your cart and
        saved items, cart changes, sale and rental listings, uploaded photos,
        listing changes and rental requests. Removing a listing keeps its
        history. Account deletion removes all of these account records. Stock
        changes remain without a link to your order. Your checkout address stays
        on your device unless you use the map services described below. Messages
        submitted through Contact remain in the support inbox with your name and
        email.
      </p>
      <h2>Cookies and storage</h2>
      <p>
        Essential cookies maintain sign-in and the optional Google sign-in flow.
        The session expires after seven days. Guests share this browser’s local
        cart, saved items, listings, photos and rental activity. Guest cart
        items and saved products move to your account at sign-in. Guest listings
        and requests remain separate on this device. Clear site data to erase
        it. Theme storage is optional and can be changed through Cookie settings
        below.
      </p>
      <h2>External services</h2>
      <p>
        Our email provider delivers verification and password reset links. If
        you sign in with Google, we receive your name, email and Google account
        identifier. Opening the optional map requests OpenStreetMap tiles.
        Selecting a pin or allowing current location sends the coordinates to
        OpenStreetMap to find your address. ConsoleVault does not save your
        coordinates. When you choose Razorpay Test Mode, Razorpay receives the
        order amount and any details you enter in its checkout. Use test details
        only. External listing images contact the host you specify. We do not
        sell your data.
      </p>
      <Link to="/contact">Ask about your data</Link>
    </>
  ),
  terms: (
    <>
      <h2>Orders and rentals</h2>
      <p>
        ConsoleVault lets you save orders, manage listings and plan rentals.
        Saved orders and rental requests do not create a payment obligation,
        schedule a delivery or confirm a booking.
      </p>
      <h2>Accounts and submissions</h2>
      <p>
        You must be at least 13 years old to create an account. Use an email you
        control. Keep sign-in links private. Only share photos and descriptions
        you have permission to use. Keep passwords, card numbers and payment
        codes out of listings and messages.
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
        Shipping is currently unavailable. Saving an order adds it to your
        account without scheduling a delivery or charging a shipping fee.
      </p>
      <p>
        For questions about a saved order,{" "}
        <Link to="/contact">contact support</Link> with your order number.
      </p>
      <Link to="/orders">View my orders</Link>
    </>
  ),
  tradein: (
    <>
      <p>
        Check the estimated resale value of your gear using the{" "}
        <Link to="/sell">price guide</Link>. The estimate depends on category
        and condition. You choose the asking price. A price estimate does not
        arrange collection or issue store credit.
      </p>
    </>
  ),
  wallet: (
    <>
      <p>
        Store credit is currently unavailable. You can still check the resale
        value of your gear and manage your listings.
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
