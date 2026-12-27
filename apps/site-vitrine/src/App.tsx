import { marketingRoute, type MarketingPage } from "@folioma/core";
import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Analytics } from "./components/Analytics";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { MetaHead } from "./components/MetaHead";
import { HomePage } from "./pages/HomePage";
import { LocaleProvider, getLocaleFromPath } from "./i18n/context";
import { NavigationProvider } from "./navigation";

const AcquisitionPage = lazy(() => import("./pages/AcquisitionPage").then((module) => ({ default: module.AcquisitionPage })));

const FeaturesPage = lazy(() => import("./pages/FeaturesPage").then((module) => ({ default: module.FeaturesPage })));
const FaqPage = lazy(() => import("./pages/FaqPage").then((module) => ({ default: module.FaqPage })));
const GuidePage = lazy(() => import("./pages/GuidePage").then((module) => ({ default: module.GuidePage })));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage").then((module) => ({ default: module.PrivacyPage })));
const OgPage = lazy(() => import("./pages/OgPage").then((module) => ({ default: module.OgPage })));

type Page = MarketingPage | "og" | "notFound";

function getPage(path: string): Page {
  if (import.meta.env.DEV && /^\/(fr|en)\/og$/.test(path)) return "og";
  return marketingRoute(path)?.page ?? "notFound";
}

function scrollToHash(hash: string) {
  const target = hash ? document.getElementById(hash.slice(1)) : null;
  if (target) target.scrollIntoView();
  else window.scrollTo({ top: 0, behavior: "instant" });
}

function usePath(initialPath: string) {
  const [path, setPath] = useState(initialPath);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    setPending(window.location.hash || null);
    const onPopState = () => { setPath(window.location.pathname); setPending(window.location.hash || ""); };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (pending === null) return;
    const frame = requestAnimationFrame(() => scrollToHash(pending));
    setPending(null);
    return () => cancelAnimationFrame(frame);
  }, [pending, path]);

  const navigate = useCallback((to: string) => {
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setPath(url.pathname);
    setPending(url.hash);
  }, []);

  return { path, navigate };
}

function PageContent({ page, menuOpen }: { page: Page; menuOpen: boolean }) {
  const fallback = <div style={{ minHeight: "60vh" }} aria-busy="true" />;

  switch (page) {
    case "privacy":
      return (
        <Suspense fallback={fallback}>
          <PrivacyPage />
        </Suspense>
      );
    case "features":
      return (
        <Suspense fallback={fallback}>
          <FeaturesPage />
        </Suspense>
      );
    case "faq":
      return (
        <Suspense fallback={fallback}>
          <FaqPage />
        </Suspense>
      );
    case "guide":
      return (
        <Suspense fallback={fallback}>
          <GuidePage />
        </Suspense>
      );
    case "og":
      return (
        <Suspense fallback={fallback}>
          <OgPage />
        </Suspense>
      );
    case "pea":
    case "import":
    case "assistants":
      return <Suspense fallback={fallback}><AcquisitionPage guideId={page} /></Suspense>;
    case "notFound":
      return <div className="page"><div className="container page__header"><h1>Page introuvable</h1><p>Cette adresse n’existe pas. Retrouvez Folioma et ses guides.</p><a className="btn btn--primary" href="/fr">Retour à l’accueil</a></div></div>;
    default:
      return (
        <>
          <HomePage menuOpen={menuOpen} />
        </>
      );
  }
}

export function App({ initialPath }: { initialPath: string }) {
  const { path, navigate } = usePath(initialPath);
  const [menuOpen, setMenuOpen] = useState(false);
  const locale = getLocaleFromPath(path);
  const page = getPage(path);
  const isHome = page === "home";

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  if (page === "og") {
    return (
      <LocaleProvider locale={locale} path={path}>
        <PageContent page={page} menuOpen={false} />
      </LocaleProvider>
    );
  }

  return (
    <LocaleProvider locale={locale} path={path}>
      <NavigationProvider navigate={navigate}>
      <div className="app">
        <MetaHead path={path} />
        <Navbar navigate={navigate} isHome={isHome} menuOpen={menuOpen} onMenuToggle={setMenuOpen} />
        <main id="main">
          <PageContent page={page} menuOpen={menuOpen} />
        </main>
        <Footer navigate={navigate} isHome={isHome}>
          <Analytics path={path} locale={locale} triggerVariant="inline" />
        </Footer>
      </div>
      </NavigationProvider>
    </LocaleProvider>
  );
}
