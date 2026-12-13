import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { store } from "./store";
import { AuthProvider } from "./context/AuthContext";
import { UIProvider } from "./context/UIContext";
import { CatalogProvider } from "./context/CatalogContext";
import App from "./App";
import "./styles/system.css";
import "./styles/store.css";
import "./styles/motion.css";

// Preserve old bookmarks without treating arbitrary hashes as redirect URLs.
if (location.pathname === "/" && /^#\/[\w-]*(\?[^#]*)?$/.test(location.hash)) {
  history.replaceState(null, "", location.hash.slice(1));
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <BrowserRouter>
      <AuthProvider>
        <UIProvider>
          <CatalogProvider>
            <App />
          </CatalogProvider>
        </UIProvider>
      </AuthProvider>
    </BrowserRouter>
  </Provider>,
);
