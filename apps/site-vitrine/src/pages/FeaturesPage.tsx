import { GuideLinks } from "../components/ui/GuideLinks";
import { m } from "motion/react";
import { BarChart3, Briefcase, CalendarDays, Coins, FileUp, LayoutGrid, LineChart, Monitor, PieChart, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { useT } from "../i18n/context";
import { PageCta } from "../components/ui/PageCta";
import { Reveal } from "../components/motion/Reveal";
import { item, stagger, viewportOnce, useRevealInitial } from "../components/motion/variants";
import "./pages.css";

export function FeaturesPage() {
  const t = useT();
  const initial = useRevealInitial();
  const s = t.featuresSection;
  const p = t.featuresPage;
  const features: { icon: LucideIcon; title: string; description: string }[] = [
    { icon: LayoutGrid, title: s.treemap, description: p.treemapLong },
    { icon: LineChart, title: s.historique, description: p.historiqueLong },
    { icon: CalendarDays, title: s.dividendes, description: p.dividendesLong },
    { icon: PieChart, title: s.repartition, description: p.repartitionLong },
    { icon: Wallet, title: s.patrimoine, description: p.patrimoineLong },
    { icon: BarChart3, title: s.simulation, description: p.simulationLong },
    { icon: FileUp, title: s.importPartage, description: p.importPartageLong },
    { icon: Coins, title: s.actionsCrypto, description: p.actionsCryptoLong },
    { icon: TrendingUp, title: s.rendementCrypto, description: p.rendementCryptoLong },
    { icon: Briefcase, title: s.multiPortfolio, description: p.multiPortfolioLong },
    { icon: Monitor, title: s.multiPlatform, description: p.multiPlatformLong },
  ];

  return (
    <div className="page">
      <div className="container">
        <Reveal className="page__header">
          <h1>{p.title}</h1>
          <p>{p.subtitle}</p>
        </Reveal>
        <m.div className="features-grid" variants={stagger} initial={initial} whileInView="show" viewport={viewportOnce}>
          {features.map((feature) => (
            <m.article key={feature.title} className="feature card" variants={item}>
              <span className="feature__icon">
                <feature.icon size={22} aria-hidden="true" />
              </span>
              <h2>{feature.title}</h2>
              <p>{feature.description}</p>
            </m.article>
          ))}
        </m.div>
        <GuideLinks />
        <PageCta title={p.ctaTitle} subtitle={p.ctaSubtitle} cta={p.cta} />
      </div>
    </div>
  );
}
