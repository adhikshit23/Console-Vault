import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { ArrowUpRight, Maximize2, ShoppingBag } from "lucide-react";
import { groupFor, isGame, labels, rupees } from "../utils/product";
import { departments } from "../data/routes";
import { useCatalog } from "../context/CatalogContext";
import { details } from "../data/details";
import { useUI } from "../context/UIContext";
import ProductCard, { Add, Save } from "../components/ProductCard";
import Dialog from "../components/Dialog";
import { DetailView, Facts } from "../components/DetailView";
import NotFound from "./NotFound";

function Artwork({ product }) {
  const [zoom, setZoom] = useState(false);
  return (
    <>
      <button
        className={"showcase " + (isGame(product) ? "gameArt" : "gearArt")}
        aria-label={"Enlarge image of " + product.title}
        onClick={() => setZoom(true)}
      >
        <img className="artGlow" src={product.image} alt="" />
        <img
          className="mainArt"
          src={product.image}
          alt={product.title}
          fetchPriority="high"
        />
        <span className="expandArt">
          <Maximize2 />
        </span>
      </button>
      {zoom && (
        <Dialog title={product.title} close={() => setZoom(false)}>
          <img className="zoomArt" src={product.image} alt={product.title} />
        </Dialog>
      )}
    </>
  );
}

export default function Product() {
  const { id } = useParams();
  const { catalog, byId, error, refresh } = useCatalog();
  const { open } = useUI();
  const inCart = useSelector(
    (s) => s.cart.items.find((item) => item.id === id)?.qty,
  );
  const product = byId.get(id);
  if (!product) return <NotFound />;
  const group = groupFor(product);
  const [description, ...rows] = details[id] || [
    "",
    ["Category", departments[group]],
  ];
  const related = catalog
    .filter((p) => p.id !== id && groupFor(p) === group)
    .sort(
      (a, b) =>
        Number(b.category === product.category) -
        Number(a.category === product.category),
    )
    .slice(0, 4);
  return (
    <div key={id} className="catalogDetail">
      <DetailView
        group={group}
        label={departments[group]}
        title={product.title}
        visual={<Artwork product={product} />}
      >
        <span className="detailCategory eyebrow">
          {labels[product.category]}
        </span>
        <h1>{product.title}</h1>
        <p>{description}</p>
        <Facts rows={rows} />
        <div className="between priceRow">
          <strong className="detailPrice">{rupees(product.price)}</strong>
          {inCart && (
            <button className="plain" onClick={() => open("cart")}>
              <ShoppingBag /> View cart ({inCart})
            </button>
          )}
        </div>
        {error ? (
          <p role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        ) : (
          <small role="status">
            {product.available === undefined
              ? "Checking stock…"
              : product.available
                ? product.available + " in stock"
                : "Out of stock"}
          </small>
        )}
        <div className="detailButtons">
          <Add full product={product} />
          <Save full product={product} />
        </div>
        <small>
          Demo store · <Link to="/shipping">Shipping</Link> and{" "}
          <Link to="/refund">returns</Link>
        </small>
      </DetailView>
      <section className="related stack reveal" aria-label="Related products">
        <div className="between">
          <h2>
            More{" "}
            {group === "pc-components"
              ? departments[group]
              : departments[group].toLowerCase()}
          </h2>
          <Link className="more" to={"/" + group}>
            View all <ArrowUpRight />
          </Link>
        </div>
        <div className="products">
          {related.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
