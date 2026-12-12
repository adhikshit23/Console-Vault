import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import "../styles/detail.css";

export function DetailView({
  group,
  label,
  title,
  visual,
  children,
  returnTo,
}) {
  return (
    <section className="detailPage">
      <nav aria-label="Breadcrumb" className="trail row">
        <Link to="/">Home</Link>
        <ChevronRight />
        <Link to={returnTo || "/" + group}>{label}</Link>
        <ChevronRight />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="detailGrid">
        <div className="detailStage glass">{visual}</div>
        <div className="detailInfo glass panel stack">{children}</div>
      </div>
    </section>
  );
}

export function Facts({ rows }) {
  return (
    <dl className="facts">
      {rows.map(([label, value]) => (
        <div className="between" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
