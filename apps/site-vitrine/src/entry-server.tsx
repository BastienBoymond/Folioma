import { PassThrough } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import { SiteRoot } from "./SiteRoot";
export { pageHead, pageMetadata } from "./metadata";

export function render(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const body = new PassThrough();
    let html = "";
    let failed = false;
    body.setEncoding("utf8");
    body.on("data", (chunk: string) => { html += chunk; });
    body.on("end", () => { if (!failed) resolve(html); });
    body.on("error", reject);
    const stream = renderToPipeableStream(<SiteRoot path={path} />, {
      onAllReady() { if (!failed) stream.pipe(body); },
      onError(error) { failed = true; reject(error); },
    });
  });
}
