import { useDispatch } from "react-redux";
import { cartLimit, usePricedCart } from "../context/CatalogContext";
import { Link } from "react-router-dom";
import { Heart, Minus, Plus, Trash2, ShoppingBag } from "lucide-react";
import {
  addItem,
  decrease,
  removeItem,
  restoreLastRemoved,
  saveForLater,
  toggleSaved,
  moveToCart,
  clearCart,
} from "../store/cartSlice";
import { rupees, productPath } from "../utils/product";
import { useUI } from "../context/UIContext";
export default function Cart({ saved = false }) {
  const { items, savedItems, recentlyRemoved, total, shortage } =
    usePricedCart();
  const dispatch = useDispatch(),
    { open, close } = useUI();
  const lines = saved ? savedItems : items;
  return (
    <>
      <div className="row">
        <button aria-pressed={!saved} onClick={() => open("cart")}>
          <ShoppingBag /> Cart ({items.length})
        </button>
        <button aria-pressed={saved} onClick={() => open("saved")}>
          <Heart /> Saved ({savedItems.length})
        </button>
      </div>
      {!lines.length && (
        <div className="stack">
          <p>
            {saved
              ? "Save products with the heart on each card."
              : "Your cart is empty."}
          </p>
          <Link to="/games" onClick={close}>
            Browse games
          </Link>
        </div>
      )}
      {lines.map((p) => (
        <div className="cartLine line" key={p.id}>
          <Link
            to={productPath(p)}
            onClick={close}
            tabIndex={-1}
            aria-hidden="true"
          >
            <img src={p.image} alt="" />
          </Link>
          <div className="stack">
            <Link to={productPath(p)} onClick={close}>
              {p.title}
            </Link>
            <small>
              {rupees(p.price)}
              {p.qty > 1 ? " × " + p.qty : ""}
            </small>
            {p.qty > cartLimit(p) && (
              <small role="alert">
                {p.available ? "Only " + p.available + " left" : "Out of stock"}
              </small>
            )}
            {saved ? (
              <button
                disabled={p.available === 0}
                onClick={() => dispatch(moveToCart(p.id))}
              >
                Move to cart
              </button>
            ) : (
              <>
                <div className="row">
                  <button
                    className="icon"
                    aria-label={"Decrease " + p.title}
                    onClick={() => dispatch(decrease(p.id))}
                  >
                    <Minus />
                  </button>
                  {p.qty}
                  <button
                    className="icon"
                    disabled={p.qty >= cartLimit(p)}
                    aria-label={"Increase " + p.title}
                    onClick={() => dispatch(addItem(p.id))}
                  >
                    <Plus />
                  </button>
                </div>
                <button
                  className="plain"
                  onClick={() => dispatch(saveForLater(p.id))}
                >
                  Save for later
                </button>
              </>
            )}
          </div>
          <button
            className="icon"
            aria-label={"Remove " + p.title}
            onClick={() =>
              dispatch(saved ? toggleSaved(p.id) : removeItem(p.id))
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
      {!saved && recentlyRemoved && (
        <button onClick={() => dispatch(restoreLastRemoved())}>
          Undo removal
        </button>
      )}
      {!saved && items.length > 0 && (
        <>
          <div className="between">
            <h3>Total</h3>
            <strong>{rupees(total)}</strong>
          </div>
          {shortage ? (
            <p role="alert">Adjust unavailable quantities before checkout.</p>
          ) : (
            <Link className="button primary" to="/checkout" onClick={close}>
              Proceed to checkout
            </Link>
          )}
          <button onClick={() => dispatch(clearCart())}>Clear cart</button>
        </>
      )}
    </>
  );
}
