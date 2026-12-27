import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/ui.css";
import { createRoot, hydrateRoot } from "react-dom/client";
import { SiteRoot } from "./SiteRoot";

if (window.location.pathname === "/") window.location.replace(`/fr${window.location.search}${window.location.hash}`);
else {
  const root = document.getElementById("root")!;
  const app = <SiteRoot path={root.dataset.renderPath ?? window.location.pathname} />;
  if (root.dataset.prerendered === "true") hydrateRoot(root, app);
  else createRoot(root).render(app);
}
