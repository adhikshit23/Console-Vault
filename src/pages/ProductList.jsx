import { useSearchParams } from "react-router-dom";
import { useCatalog } from "../context/CatalogContext";
import { groups, labels } from "../utils/product";
import { departments } from "../data/routes";
import ProductCard from "../components/ProductCard";
import { focusPageStart } from "../components/PageScroll";
export function sortItems(list, order) {
  if (order === "low") return [...list].sort((a, b) => a.price - b.price);
  if (order === "high") return [...list].sort((a, b) => b.price - a.price);
  return list;
}
export function Sort({ order, change }) {
  return (
    <select
      className="compact"
      aria-label="Sort by price"
      value={order}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">Featured</option>
      <option value="low">Price low to high</option>
      <option value="high">Price high to low</option>
    </select>
  );
}
const size = 10;
export default function ProductList({ group }) {
  const { catalog } = useCatalog();
  const [params, set] = useSearchParams();
  const hardware =
    group === "consoles" && params.get("include") === "accessories";
  const categories = hardware ? ["console", "accessory"] : groups[group];
  const active = categories.includes(params.get("category"))
    ? params.get("category")
    : "all";
  const order = ["low", "high"].includes(params.get("sort"))
    ? params.get("sort")
    : "";
  const query = params.get("q") || "",
    highlight = params.get("highlight");
  const matches = sortItems(
    catalog.filter(
      (p) =>
        categories.includes(p.category) &&
        (active === "all" || p.category === active) &&
        p.title.toLowerCase().includes(query.toLowerCase().trim()),
    ),
    order,
  );
  const pages = Math.ceil(matches.length / size);
  const target = matches.findIndex((p) => p.title === highlight);
  const page =
    target >= 0
      ? Math.floor(target / size) + 1
      : Math.max(
          1,
          Math.min(pages, Number.parseInt(params.get("page"), 10) || 1),
        );
  function update(key, value) {
    const next = new URLSearchParams(params);
    next.delete("highlight");
    next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    set(next, { replace: key === "q" });
    if (key === "page") focusPageStart();
  }
  return (
    <section className="section stack">
      <div className="between">
        <h1>{hardware ? "Consoles and accessories" : departments[group]}</h1>
        <small role="status">{matches.length} products</small>
      </div>
      <div className="between">
        {categories.length > 1 && (
          <div className="row">
            {["all", ...categories].map((c) => (
              <button
                key={c}
                aria-pressed={c === active}
                onClick={() => update("category", c === "all" ? "" : c)}
              >
                {labels[c] || (hardware ? "All gear" : "All games")}
              </button>
            ))}
          </div>
        )}
        <div className="row">
          <input
            className="compact"
            type="search"
            value={query}
            placeholder="Search this collection"
            aria-label="Search this collection"
            onChange={(e) => update("q", e.target.value)}
          />
          <Sort order={order} change={(v) => update("sort", v)} />
        </div>
      </div>
      {matches.length ? (
        <div className="products">
          {matches.slice((page - 1) * size, page * size).map((p) => (
            <ProductCard
              product={p}
              key={p.id}
              highlight={p.title === highlight}
            />
          ))}
        </div>
      ) : (
        <div className="glass panel stack">
          <h2>No matching products</h2>
          <button
            onClick={() => set(hardware ? { include: "accessories" } : {})}
          >
            Clear filters
          </button>
        </div>
      )}
      {pages > 1 && (
        <nav className="row pager" aria-label="Pages">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              aria-current={i + 1 === page ? "page" : undefined}
              onClick={() => update("page", i + 1)}
            >
              {i + 1}
            </button>
          ))}
        </nav>
      )}
    </section>
  );
}
