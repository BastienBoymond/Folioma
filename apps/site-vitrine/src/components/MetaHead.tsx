import { useEffect } from "react";
import { pageHead, pageMetadata } from "../metadata";

export function MetaHead({ path }: { path: string }) {
  useEffect(() => {
    const template = document.createElement("template");
    template.innerHTML = pageHead(path);
    document.head.querySelectorAll('title, meta[name="description"], meta[name="robots"], link[rel="canonical"], link[hreflang], meta[property^="og:"], meta[name^="twitter:"], #page-schema').forEach((el) => el.remove());
    document.head.append(template.content);
    document.documentElement.lang = pageMetadata(path).locale;
  }, [path]);
  return null;
}
