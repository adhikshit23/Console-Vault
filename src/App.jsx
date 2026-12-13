import { Component, lazy } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router-dom";
import { departments, info } from "./data/routes";
import Layout from "./components/Layout";
import RequireAuth from "./components/RequireAuth";
import Home from "./pages/Home";
import ProductList from "./pages/ProductList";
import Account from "./pages/Account";
import NotFound from "./pages/NotFound";
const Contact = lazy(() => import("./pages/Contact"));
const Product = lazy(() => import("./pages/Product"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Orders = lazy(() => import("./pages/Orders"));
const History = lazy(() => import("./pages/History"));
const Login = lazy(() => import("./pages/Login"));
const Settings = lazy(() => import("./pages/Settings"));
const Rentals = lazy(() => import("./pages/Rentals"));
const Sell = lazy(() => import("./pages/Sell"));
const StaticPage = lazy(() => import("./pages/StaticPage"));
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="narrow glass panel stack" role="alert">
          <h1>We couldn’t open this page</h1>
          <p>Reload the page to try again or return to the store.</p>
          <button onClick={() => location.reload()}>Reload</button>
          <a href="/">Back to store</a>
        </main>
      );
    return this.props.children;
  }
}
export default function App() {
  const { search } = useLocation();
  return (
    <Boundary>
      <Routes>
        <Route element={<Layout account />}>
          {["login", "signup", "forgot", "reset", "verify"].map((name) => (
            <Route key={name} path={name} element={<Login />} />
          ))}
        </Route>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route
            path="cart"
            element={<Navigate to="/" replace state={{ cart: true }} />}
          />
          {Object.keys(departments).map((name) => (
            <Route
              key={name}
              path={name}
              element={<ProductList group={name} />}
            />
          ))}
          {Object.keys(info).map((name) => (
            <Route
              key={name}
              path={name}
              element={<StaticPage key={name} name={name} />}
            />
          ))}
          <Route path="product/:id" element={<Product />} />
          <Route path="rentals/:id?" element={<Rentals />} />
          <Route path="sell/:id?" element={<Sell />} />
          <Route path="contact" element={<Contact />} />
          <Route
            path="history"
            element={
              <RequireAuth>
                <History />
              </RequireAuth>
            }
          />
          <Route
            path="checkout"
            element={
              <RequireAuth>
                <Checkout />
              </RequireAuth>
            }
          />
          <Route
            path="orders"
            element={
              <RequireAuth>
                <Orders />
              </RequireAuth>
            }
          />
          <Route
            path="order-confirmation"
            element={
              <RequireAuth>
                <Orders key={search} confirmation />
              </RequireAuth>
            }
          />
          <Route
            path="account"
            element={
              <RequireAuth>
                <Account />
              </RequireAuth>
            }
          />
          <Route
            path="settings"
            element={
              <RequireAuth>
                <Settings />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Boundary>
  );
}
