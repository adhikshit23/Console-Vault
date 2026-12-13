import { memo, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { Heart, Plus, Check, ShoppingBag } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { addItem, toggleSaved } from "../store/cartSlice";
import { useUI } from "../context/UIContext";
import { cartLimit } from "../context/CatalogContext";
import { rupees, isGame, labels, productPath } from "../utils/product";

export function Add({ product, full = false }) {
  const { showMessage } = useUI(),
    dispatch = useDispatch();
  const qty = useSelector(
    (s) => s.cart.items.find((i) => i.id === product.id)?.qty || 0,
  );
  const unavailable =
    product.available === 0
      ? "Out of stock"
      : qty >= cartLimit(product)
        ? "Cart limit reached"
        : "";
  return (
    <button
      className={full ? "primary" : "icon add"}
      aria-label={
        full
          ? "Add to cart, " + product.title
          : "Add " + product.title + " to cart"
      }
      disabled={!!unavailable}
      title={unavailable || "Add to cart"}
      onClick={() => {
        dispatch(addItem(product.id));
        showMessage(product.title + " added to cart");
      }}
    >
      {full ? (
        <>
          <ShoppingBag />
          {unavailable || "Add to cart"}
        </>
      ) : qty ? (
        <Check />
      ) : (
        <Plus />
      )}
    </button>
  );
}
export function Save({ product, full = false }) {
  const { showMessage } = useUI(),
    dispatch = useDispatch();
  const saved = useSelector((s) =>
    s.cart.savedItems.some((i) => i.id === product.id),
  );
  return (
    <button
      aria-label={(saved ? "Unsave " : "Save ") + product.title}
      aria-pressed={saved}
      className={full ? "saveProduct" : "icon heart"}
      onClick={() => {
        dispatch(toggleSaved(product.id));
        showMessage(saved ? "Removed from saved items" : "Saved for later");
      }}
    >
      <Heart fill={saved ? "currentColor" : "none"} />
      {full && (saved ? "Saved" : "Save")}
    </button>
  );
}
function ProductCard({ product, highlight }) {
  const ref = useRef(null);
  useEffect(() => {
    if (highlight) {
      ref.current.scrollIntoView({ block: "center", inline: "nearest" });
      ref.current.focus({ preventScroll: true });
    }
  }, [highlight]);
  return (
    <article
      ref={ref}
      tabIndex={highlight ? -1 : undefined}
      className={"product glass" + (highlight ? " highlighted" : "")}
    >
      <div className={isGame(product) ? "boxart" : "photo"}>
        <img
          loading="lazy"
          decoding="async"
          width="360"
          height="480"
          src={product.image}
          alt={product.title}
        />
        <Save product={product} />
      </div>
      <div className="productInfo">
        <small>
          {product.available === 0 ? "Out of stock" : labels[product.category]}
        </small>
        <h3>
          <Link className="cardLink" to={productPath(product)}>
            {product.title}
          </Link>
        </h3>
        <div className="between">
          <strong>{rupees(product.price)}</strong>
          <Add product={product} />
        </div>
      </div>
    </article>
  );
}
export default memo(ProductCard);
