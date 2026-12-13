import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Timer,
  Tag,
} from "lucide-react";
import { rupees, productPath } from "../utils/product";
import { useCatalog } from "../context/CatalogContext";
import ProductCard, { Add } from "../components/ProductCard";
import { Sort, sortItems } from "./ProductList";

const features = [
  {
    id: "976",
    title: "PlayStation 5",
    tag: "Featured console",
    description:
      "Standard Edition with 825 GB of storage and a DualSense wireless controller.",
    path: "/consoles",
    more: "All consoles",
  },
  {
    id: "1086",
    title: "DualSense",
    tag: "Featured accessory",
    description:
      "Feel every moment with haptic feedback and adaptive triggers on PlayStation 5.",
    path: "/accessories",
    more: "Accessories",
  },
  {
    id: "1716",
    title: "Nintendo Switch",
    tag: "Featured handheld",
    description:
      "Take your games anywhere with the OLED model and a pair of white Joy-Con controllers.",
    path: "/consoles",
    more: "All consoles",
  },
];
function Hero() {
  const { byId } = useCatalog();
  const [index, select] = useState(0);
  const slide = features[index],
    product = byId.get(slide.id);
  return (
    <section
      className={"hero glass slide" + index}
      aria-label="Featured products"
      aria-roledescription="carousel"
    >
      {index === 0 ? (
        <img
          className="heroArt"
          key={slide.id}
          alt="PlayStation 5 and DualSense controller"
          src="/cover.webp"
          fetchPriority="high"
        />
      ) : (
        <img
          key={slide.id}
          className="heroProduct"
          src={product.image}
          alt={product.title}
        />
      )}
      <div className="heroCopy" aria-live="polite" key={index}>
        <span className="flag">
          <i />
          {slide.tag}
        </span>
        <h1>
          <Link className="cardLink" to={productPath(product)}>
            {slide.title}
          </Link>
        </h1>
        <p>{slide.description}</p>
        <div className="heroPrice">{rupees(product.price)}</div>
        <div className="row">
          <Add full product={product} />
          <Link className="button" to={slide.path}>
            {slide.more}
            <ArrowUpRight />
          </Link>
        </div>
      </div>
      <div className="between heroControls">
        <div className="dots">
          {features.map((feature, i) => (
            <button
              aria-label={"Show " + feature.title}
              key={i}
              aria-current={index === i ? "true" : undefined}
              onClick={() => select(i)}
            />
          ))}
        </div>
        <div className="row">
          <button
            className="icon"
            aria-label="Previous feature"
            onClick={() =>
              select((index + features.length - 1) % features.length)
            }
          >
            <ChevronLeft />
          </button>
          <button
            className="icon"
            aria-label="Next feature"
            onClick={() => select((index + 1) % features.length)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
    </section>
  );
}
const featured = [
  "s1817070",
  "s1245620",
  "s1091500",
  "s1174180",
  "s620",
  "2787",
  "s814380",
  "s292030",
  "s1086940",
  "3963",
  "4169",
];
function Shelf({ title, items, path, games = false }) {
  const track = useRef(null);
  const [order, sort] = useState("");
  function move(dir) {
    const el = track.current;
    const step = el.children[1].offsetLeft - el.children[0].offsetLeft;
    const last = el.scrollWidth - el.clientWidth;
    el.scrollTo({
      left:
        dir > 0 && el.scrollLeft >= last - 2
          ? 0
          : dir < 0 && el.scrollLeft < 2
            ? last
            : el.scrollLeft + dir * step * 2,
    });
  }
  return (
    <section className="shelf reveal" aria-label={title}>
      <div className="between">
        <h2>{title}</h2>
        <div className="row">
          {games && (
            <Sort
              order={order}
              change={(v) => {
                sort(v);
                track.current.scrollTo({ left: 0 });
              }}
            />
          )}
          <Link to={path} className="more">
            View all <ArrowRight />
          </Link>
          <div className="row arrows">
            <button
              className="icon"
              aria-label={"Previous " + title}
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon"
              aria-label={"Next " + title}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
      <div ref={track} className="rail">
        {sortItems(items, order).map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
export default function Home() {
  const { catalog, byId } = useCatalog();
  const hardware = catalog.filter(
    (p) => p.category === "console" || p.category === "accessory",
  );
  const pc = catalog.filter((p) => p.category === "pc");
  return (
    <div className="home">
      <Hero />
      <Shelf
        title="Featured games"
        games
        path="/games"
        items={featured.map((id) => byId.get(id))}
      />
      <section className="pair promos reveal">
        <article className="glass panel stack">
          <Timer />
          <h2>Rent a console</h2>
          <p>
            Find a PS5, Xbox or Switch by the hour. Check your city, pick a time
            and add controllers.
          </p>
          <div className="row">
            <Link className="button primary" to="/rentals">
              Browse rentals
            </Link>
            <Link className="button" to="/rentals?tab=list">
              List a console
            </Link>
          </div>
        </article>
        <article className="glass panel stack">
          <Tag />
          <h2>Sell your gear</h2>
          <p>
            Compare sample prices, get an estimate for your gear and manage your
            listings.
          </p>
          <Link className="button" to="/sell">
            Get an estimate <ArrowRight />
          </Link>
        </article>
      </section>
      <Shelf
        title="Consoles and accessories"
        items={hardware}
        path="/consoles?include=accessories"
      />
      <Shelf title="PC components" items={pc} path="/pc-components" />
    </div>
  );
}
