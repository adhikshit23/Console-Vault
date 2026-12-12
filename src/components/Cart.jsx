import { useSelector, useDispatch } from "react-redux";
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
  selectCartTotal,
} from "../store/cartSlice";
import { rupees, quantityLimit, productPath } from "../utils/product";
import { useUI } from "../context/UIContext";
export default function Cart({ saved = false }) {
  const { items, savedItems, recentlyRemoved } = useSelector((s) => s.cart),
    total = useSelector(selectCartTotal);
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
            {saved ? (
              <button onClick={() => dispatch(moveToCart(p.id))}>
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
                    disabled={p.qty >= quantityLimit}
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
          <Link className="button primary" to="/checkout" onClick={close}>
            Proceed to checkout
          </Link>
          <button onClick={() => dispatch(clearCart())}>Clear cart</button>
        </>
      )}
    </>
  );
}
