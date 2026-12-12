import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Gamepad2,
  MapPin,
  Mail,
  Phone,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  Truck,
} from "lucide-react";
import { ThemeButton } from "./Layout";
import { useUI } from "../context/UIContext";
import wordmark from "../../artwork/logo.png";
import consoleLoop from "../../artwork/sign-in.webp";
import "../styles/access.css";

const features = [
  [
    Repeat2,
    "Trade in",
    "Estimate the value of a game or console, then set your asking price.",
    "/sell",
  ],
  [
    Truck,
    "Free shipping",
    "See how delivery and cash on delivery work in the demo checkout.",
    "/shipping",
  ],
  [
    RotateCcw,
    "Easy returns",
    "Read the sample return policy for pre-owned games and gear.",
    "/refund",
  ],
  [
    Gamepad2,
    "Rent & earn",
    "Compare hourly rates nearby or list a console of your own.",
    "/rentals",
  ],
];
const questions = [
  [
    "What is the difference between new and pre-owned games?",
    "A new game is a sealed copy. A pre-owned copy has had a previous owner. Check the edition, platform and condition before choosing a game.",
  ],
  [
    "How does selling work?",
    "Choose Sell, enter a few details about your gear and compare the price guide. Your listing stays in this browser. You can edit it or mark it sold.",
  ],
  [
    "When will my order arrive?",
    "The example shipping window is three to five business days. This university project simulates checkout, so no money or goods change hands.",
  ],
];

function AccessInfo() {
  const { choose } = useUI();
  return (
    <>
      <section className="accessInfo reveal" aria-labelledby="marketplaceTitle">
        <p className="eyebrow">More than a store</p>
        <h2 id="marketplaceTitle">Everything for your next game night.</h2>
        <p>
          Buy new and pre-owned games, sell your gear or rent a console by the
          hour. Try it all in our student marketplace demo.
        </p>
        <div className="accessFeatures">
          {features.map(([Icon, title, copy, path]) => (
            <Link key={path} className="glass stack" to={path}>
              <div className="between">
                <Icon />
                <ArrowUpRight />
              </div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="accessFaq reveal" aria-labelledby="accessFaqTitle">
        <h2 id="accessFaqTitle">Frequently asked questions</h2>
        <div className="prose stack">
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="accessFooter glass">
        <div className="footerGrid">
          <div className="stack">
            <h2>Buy. Sell. Play On.</h2>
            <p>
              ConsoleVault is a gaming marketplace built by students at Chitkara
              University.
            </p>
            <button className="plain" onClick={() => choose(null)}>
              Cookie settings
            </button>
          </div>
          <div>
            <h2>Legal & privacy</h2>
            <Link to="/terms">Terms and conditions</Link>
            <Link to="/refund">Cancellation & refund</Link>
            <Link to="/shipping">Shipping policy</Link>
            <Link to="/privacy">Privacy policy</Link>
          </div>
          <div>
            <h2>Need help?</h2>
            <Link to="/">Browse the store</Link>
            <Link to="/account">My account</Link>
            <Link to="/team">Our team</Link>
            <Link to="/contact">Contact support</Link>
          </div>
          <div>
            <h2>Contact us</h2>
            <a href="mailto:consolevault@gmail.com">
              <Mail />
              consolevault@gmail.com
            </a>
            <a href="tel:+918065912775">
              <Phone />
              +91 80659 12775
            </a>
            <a
              href="https://www.google.com/maps/search/?api=1&query=Chitkara+University"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MapPin />
              Chitkara University
            </a>
          </div>
        </div>
        <div className="fine">
          <small>© 2026 ConsoleVault. All rights reserved.</small>
        </div>
      </footer>
    </>
  );
}

const motionQuery = "(prefers-reduced-motion: reduce)";
export default function AccessFrame({ children }) {
  const [playing, setPlaying] = useState(
    () => !window.matchMedia(motionQuery).matches,
  );
  const { pathname } = useLocation();
  useEffect(() => {
    const preference = window.matchMedia(motionQuery);
    function sync() {
      setPlaying(!preference.matches);
    }
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  function getStarted() {
    const form = document.getElementById("authSection");
    form.scrollIntoView({
      block: "center",
      behavior: window.matchMedia(motionQuery).matches ? "instant" : "smooth",
    });
    (form.querySelector("input") || form).focus({ preventScroll: true });
  }
  return (
    <div className="accessPage wrap">
      <div className="accessBackdrop" aria-hidden="true">
        {playing && <img src={consoleLoop} alt="" />}
      </div>
      <header className="accessBar between">
        <Link className="accessLogo" to="/" aria-label="ConsoleVault home">
          <img src={wordmark} alt="ConsoleVault" />
        </Link>
        <div className="row">
          <button
            className="icon"
            aria-label={
              playing
                ? "Stop background animation"
                : "Play background animation"
            }
            onClick={() => setPlaying(!playing)}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <ThemeButton />
          <Link to="/" className="button" aria-label="Back to store">
            <ArrowLeft />
            <span>Back to store</span>
          </Link>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="accessHero">
        <div className="accessIntro">
          <p className="accessHeadline">
            Buy. Sell. Rent.
            <br />
            <span>Game On.</span>
          </p>
          <p>
            Explore consoles, games, PC gear and accessories, or rent a console
            from gamers near you.
          </p>
          {["/login", "/signup"].includes(pathname) && (
            <button className="button" onClick={getStarted}>
              Get Started <ArrowDown />
            </button>
          )}
        </div>
        {children}
      </main>
      <AccessInfo />
    </div>
  );
}
