import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { marketingRoute } from "@folioma/core";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

export default defineConfig({
  define: { "import.meta.env.VITE_BUILD_YEAR": JSON.stringify(new Date().getUTCFullYear()) },
  plugins: [react(), {
    name: "static-page-preview",
    configurePreviewServer(server) {
      const directory = resolve(server.config.root, server.config.build.outDir);
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? "/", "http://localhost");
        const path = url.pathname;
        const canonical = path.replace(/(?:\/+|\.html)$/, "");
        const destination = path === "/" || path === "/index.html" ? "/fr"
          : canonical !== path && marketingRoute(canonical) ? canonical : null;
        if (destination) {
          response.writeHead(301, { Location: `${destination}${url.search}` }); response.end(); return;
        }
        if (marketingRoute(path)) { request.url = `${path}.html${url.search}`; next(); return; }
        const file = resolve(directory, `.${path}`);
        if (file.startsWith(`${directory}${sep}`) && !path.includes("/.") && path !== "/404.html" && existsSync(file) && statSync(file).isFile()) { next(); return; }
        response.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        response.end(readFileSync(resolve(directory, "404.html")));
      });
    },
  }],
});
