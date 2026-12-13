import { useEffect, useLayoutEffect, useState, useRef, Suspense } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useMatch,
  useNavigate,
} from "react-router-dom";
import { useSelector } from "react-redux";
import {
  Search,
  Heart,
  ShoppingBag,
  User,
  Menu,
  Moon,
  Sun,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { selectCartCount } from "../store/cartSlice";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { useCatalog } from "../context/CatalogContext";
import { byId, groupFor, productPath, rupees } from "../utils/product";
import { meta, departments } from "../data/routes";
import { Logout } from "../pages/Account";
import Cart from "./Cart";
import Dialog from "./Dialog";
import PageScroll, { focusPageStart } from "./PageScroll";

const links = { "": "Home", ...departments, rentals: "Rentals", sell: "Sell" };
function Brand() {
  return (
    <Link className="brand" to="/" aria-label="ConsoleVault home">
      <img src="/vault.svg" width="38" height="38" alt="" />
      <span>
        Console<span>Vault</span>
      </span>
    </Link>
  );
}
function GameLinks({ current }) {
  const [expanded, setExpanded] = useState(false);
  const root = useRef(null),
    toggle = useRef(null);
  useEffect(() => {
    if (!expanded) return;
    function dismiss(e) {
      if (!root.current?.contains(e.target)) setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);
  return (
    <div
      className="gameLinks"
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget && !root.current.contains(event.relatedTarget))
          setExpanded(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setExpanded(false);
          toggle.current.focus();
        }
      }}
    >
      <NavLink
        to="/games"
        className={current ? "active" : undefined}
        onClick={() => setExpanded(false)}
      >
        Games
      </NavLink>
      <button
        ref={toggle}
        aria-expanded={expanded}
        aria-label="Game genres"
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronDown />
      </button>
      {expanded && (
        <div className="glass genres">
          {["Action", "Adventure", "RPG"].map((genre) => (
            <Link
              key={genre}
              onClick={() => setExpanded(false)}
              to={"/games?category=" + genre.toLowerCase()}
            >
              {genre}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
function Navigation({ mobile }) {
  const { close } = useUI();
  const match = useMatch("/product/:id");
  const product = byId.get(match?.params.id);
  const current = product && groupFor(product);
  return (
    <nav
      aria-label={mobile ? "Mobile" : "Main"}
      className={mobile ? "stack mobileNav" : "desktopNav"}
    >
      {Object.entries(links).map(([slug, name]) =>
        slug === "games" && !mobile ? (
          <GameLinks key={slug} current={current === slug} />
        ) : (
          <NavLink
            key={slug}
            onClick={close}
            to={"/" + slug}
            className={current === slug ? "active" : undefined}
          >
            {slug === "pc-components" ? "PC Gear" : name}
            {mobile && <ChevronRight />}
          </NavLink>
        ),
      )}
      {mobile && (
        <NavLink onClick={close} to="/contact">
          Contact us <ChevronRight />
        </NavLink>
      )}
    </nav>
  );
}
export function ThemeButton() {
  const { theme, setTheme } = useUI();
  return (
    <button
      className="icon theme"
      aria-label={
        "Switch to " + (theme === "dark" ? "light" : "dark") + " mode"
      }
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}
function Header() {
  const { user } = useAuth(),
    { open } = useUI();
  const count = useSelector(selectCartCount);
  return (
    <header className="header wrap glass">
      <div className="navInner">
        <Brand />
        <Navigation />
        <div className="actions">
          <ThemeButton />
          <button
            className="icon"
            aria-label="Search catalog"
            onClick={() => open("search")}
          >
            <Search />
          </button>
          <button
            className="icon saved"
            aria-label="Saved items"
            onClick={() => open("saved")}
          >
            <Heart />
          </button>
          <button
            className="icon basket"
            aria-label={"Shopping cart, " + count + " items"}
            onClick={() => open("cart")}
          >
            <ShoppingBag />
            {count > 0 && <b key={count}>{count}</b>}
          </button>
          {user ? (
            <button
              className="account"
              aria-label={"Account options for " + user.name}
              title={user.name}
              onClick={() => open("account")}
            >
              <User />
              <span dir="auto">{user.name}</span>
            </button>
          ) : (
            <Link className="button account" to="/login" aria-label="Sign in">
              <User />
              <span>Sign in</span>
            </Link>
          )}
          <button
            className="icon hamburger"
            aria-label="Open menu"
            onClick={() => open("menu")}
          >
            <Menu />
          </button>
        </div>
      </div>
    </header>
  );
}
function SearchPanel() {
  const { catalog } = useCatalog();
  const [query, set] = useState("");
  const { close } = useUI();
  const matches = catalog.filter((p) =>
    p.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <>
      <input
        type="search"
        id="searchBox"
        aria-label="Search products"
        placeholder="Search games, consoles and gear"
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      <small role="status">
        {matches.length
          ? matches.length + " results"
          : "No matches. Try another title or brand."}
      </small>
      <div className="searchResults">
        {matches.map((product) => (
          <Link
            key={product.id}
            className="cartLine line"
            onClick={close}
            to={productPath(product)}
          >
            <img loading="lazy" src={product.image} alt="" />
            <strong>{product.title}</strong>
            <small>{rupees(product.price)}</small>
          </Link>
        ))}
      </div>
    </>
  );
}
function Panels() {
  const { overlay, close, open } = useUI(),
    { user } = useAuth();
  const labels = {
    search: "Search the store",
    cart: "Your cart",
    saved: "Saved items",
    account: "Your account",
    menu: "Menu",
  };
  if (!overlay) return null;
  return (
    <Dialog title={labels[overlay]} close={close} side={overlay !== "search"}>
      {overlay === "search" && <SearchPanel />}
      {["cart", "saved"].includes(overlay) && (
        <Cart saved={overlay === "saved"} />
      )}
      {overlay === "account" && (
        <>
          {user ? (
            <>
              <p>
                {user.name} · {user.email}
              </p>
              <Link onClick={close} to="/account">
                My account
              </Link>
              <Link onClick={close} to="/orders">
                My orders
              </Link>
              <Link onClick={close} to="/history">
                My activity
              </Link>
              <Link onClick={close} to="/settings">
                Profile and security
              </Link>
              <Logout />
            </>
          ) : (
            <Link to="/login">Sign in</Link>
          )}
          <Link to="/support">Help and support</Link>
        </>
      )}
      {overlay === "menu" && (
        <>
          <Navigation mobile />
          <div className="between">
            Appearance <ThemeButton />
          </div>
          <button onClick={() => open("saved")}>Saved items</button>
        </>
      )}
    </Dialog>
  );
}
function Preferences() {
  const { consent, choose } = useUI();
  if (consent) return null;
  return (
    <aside aria-label="Cookie preferences" className="glass cookies">
      <p>
        We use essential cookies for sign-in. May we save your theme on this
        device? <Link to="/privacy">Privacy</Link>
      </p>
      <div className="row">
        <button onClick={() => choose("essential")}>Essential only</button>
        <button className="primary" onClick={() => choose("allow")}>
          Allow preferences
        </button>
      </div>
    </aside>
  );
}
function Footer() {
  const { choose } = useUI();
  return (
    <footer className="wrap glass">
      <div className="footerGrid">
        <div className="stack">
          <Brand />
          <p>
            Gaming marketplace demo
            <br />
            Chitkara University
          </p>
          <div className="row">
            <ThemeButton />
            <button className="plain" onClick={() => choose(null)}>
              Cookie settings
            </button>
          </div>
        </div>
        <div>
          <h2>Marketplace</h2>
          <Link to="/games">Games</Link>
          <Link to="/rentals">Rentals</Link>
          <Link to="/sell">Sell gear</Link>
          <Link to="/tradein">Trade-in</Link>
          <Link to="/wallet">Wallet</Link>
        </div>
        <div>
          <h2>Help</h2>
          <Link to="/support">Support</Link>
          <Link to="/faq">FAQ</Link>
          <Link to="/contact">Contact us</Link>
          <Link to="/account">Account</Link>
          <Link to="/orders">My orders</Link>
        </div>
        <div>
          <h2>ConsoleVault</h2>
          <Link to="/about">About us</Link>
          <Link to="/team">Our team</Link>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms of service</Link>
          <Link to="/shipping">Shipping</Link>
          <Link to="/refund">Refunds</Link>
        </div>
      </div>
      <div className="between fine">
        <small>© 2026 ConsoleVault</small>
        <small>India · INR (₹)</small>
      </div>
    </footer>
  );
}
export function Loading() {
  return (
    <div className="skeleton" role="status" aria-label="Loading">
      <i />
      <i />
      <i />
    </div>
  );
}
export default function Layout({ account = false }) {
  const { pathname } = useLocation(),
    navigate = useNavigate(),
    { open, close } = useUI();
  useLayoutEffect(() => {
    const metaData = meta(pathname);
    document.title = metaData.title;
    document.querySelector("[property='og:image']").content =
      location.origin + (metaData.image || "/cover.webp");
    for (const [selector, key] of [
      ["[name=description]", "description"],
      ["[property='og:title']", "title"],
      ["[property='og:description']", "description"],
    ]) {
      document.querySelector(selector)?.setAttribute("content", metaData[key]);
    }
    document.querySelector("[name=robots]").content = metaData.index
      ? "index,follow"
      : "noindex,nofollow";
    close();
    // Highlighted products and Sell anchors position themselves after rendering.
    const anchor =
      pathname === "/sell" && ["#market", "#listing"].includes(location.hash);
    if (!anchor && !new URLSearchParams(location.search).has("highlight"))
      focusPageStart();
  }, [pathname, close]);
  const { state } = useLocation();
  useEffect(() => {
    if (state?.cart) {
      open("cart");
      navigate("/", { replace: true, state: null });
    }
  }, [state, open, navigate]);
  useEffect(() => {
    if (account) return;
    const onKey = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        open("search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, account]);
  return (
    <>
      <a
        className="skip"
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          focusPageStart();
        }}
      >
        Skip to content
      </a>
      {account ? (
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      ) : (
        <>
          <Header />
          <main tabIndex="-1" id="content" className="wrap">
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </main>
          <Footer />
          <Panels />
        </>
      )}
      <Preferences />
      <PageScroll />
    </>
  );
}
