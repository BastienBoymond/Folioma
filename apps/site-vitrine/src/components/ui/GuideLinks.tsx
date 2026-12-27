import { ArrowUpRight } from "lucide-react";
import { useLocale, localePath } from "../../i18n/context";
import { useNavigate } from "../../navigation";
import { acquisitionGuides, ACQUISITION_GUIDE_IDS, type AcquisitionGuideId } from "../../data/acquisition-guides";
import "../../pages/pages.css";

export function GuideLinks({ current }: { current?: AcquisitionGuideId }) {
  const { locale } = useLocale();
  const navigate = useNavigate();
  return (
    <section className="guide-links" aria-label={locale === "fr" ? "Guides pratiques" : "Practical guides"}>
      <h2>{locale === "fr" ? "Passez à la pratique" : "Put it into practice"}</h2>
      <div className="guide-links__grid">
        {ACQUISITION_GUIDE_IDS.filter((id) => id !== current).map((id) => {
          const guide = acquisitionGuides[locale][id];
          const href = localePath(locale, id);
          return (
            <a className="card guide-links__card" key={id} href={href} onClick={(event) => {
              if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault(); navigate(href);
            }}>
              <span>{guide.title}</span><ArrowUpRight size={20} aria-hidden="true" />
              <p>{guide.description}</p>
            </a>
          );
        })}
      </div>
    </section>
  );
}
