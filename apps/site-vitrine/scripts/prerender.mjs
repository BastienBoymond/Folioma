import { build } from "vite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MARKETING_ROUTES } from "@folioma/core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, "dist");
const serverOutput = resolve(root, "../../.context/vitrine-ssr");
await build({ root });
await build({ root, publicDir: false, build: {
  ssr: "src/entry-server.tsx", outDir: serverOutput, emptyOutDir: true,
  rollupOptions: { output: { entryFileNames: "entry-server.mjs", chunkFileNames: "[name]-[hash].mjs" } },
} });
const { render, pageHead, pageMetadata } = await import(pathToFileURL(resolve(serverOutput, "entry-server.mjs")).href);
const template = await readFile(resolve(output, "index.html"), "utf8");
if (!template.includes("<!--page-head-->") || !template.includes("<!--page-html-->")) throw new Error("Missing prerender placeholders");
const paths = MARKETING_ROUTES.flatMap(({ fr, en }) => [fr, en]);
for (const path of [...paths, "/404"]) {
  const body = await render(path);
  if (!body.includes("<h1")) throw new Error(`Missing page content: ${path}`);
  const html = template.replace('<html lang="fr">', `<html lang="${pageMetadata(path).locale}">`)
    .replace("<!--page-head-->", () => pageHead(path))
    .replace('<div id="root">', `<div id="root" data-prerendered="true" data-render-path="${path}">`)
    .replace("<!--page-html-->", () => body);
  const destination = resolve(output, `${path.slice(1)}.html`);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, html);
}
// Apache redirects the root; this also provides usable content on static previews.
await writeFile(resolve(output, "index.html"), await readFile(resolve(output, "fr.html")));
const urls = MARKETING_ROUTES.flatMap((route) => ["fr", "en"].map((locale) => `<url><loc>https://folioma.com${route[locale]}</loc>${["fr", "en", "x-default"].map((language) => `<xhtml:link rel="alternate" hreflang="${language}" href="https://folioma.com${route[language === "x-default" ? "fr" : language]}"/>`).join("")}</url>`));
await writeFile(resolve(output, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);
const rules = paths.map((path) => path.slice(1));
const apache = await readFile(resolve(root, "public/.htaccess"), "utf8");
await writeFile(resolve(output, ".htaccess"), apache.replace("# GENERATED_ROUTES", [
  `RewriteRule ^(${rules.join("|")})(?:/|\\.html)$ /$1 [R=301,END]`,
  ...rules.map((path) => `RewriteRule ^${path}$ ${path}.html [END]`),
].join("\n")));
console.log(`Prerendered ${paths.length} public routes and the 404 page.`);
