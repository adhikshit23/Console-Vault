import { Link } from "react-router-dom";
export default function NotFound() {
  return (
    <div className="narrow glass panel stack">
      <span className="eyebrow">404</span>
      <h1>Page not found</h1>
      <p>This link doesn’t lead to a page in the store.</p>
      <Link className="button primary" to="/">
        Return home
      </Link>
    </div>
  );
}
