import { useT, useLocale, localePath } from "../i18n/context";
import { useNavigate } from "../navigation";
import "./pages.css";

export function PrivacyPage() {
  const t = useT();
  const { locale } = useLocale();
  const navigate = useNavigate();
  const home = localePath(locale, "home");

  return (
    <div className="page">
      <div className="container">
        <article className="prose">
          <a
            href={home}
            className="prose__back"
            onClick={(event) => {
              event.preventDefault();
              navigate(home);
            }}
          >
            {t.privacy.back}
          </a>
          <h1>{t.privacy.title}</h1>
          <p className="prose__updated">{t.privacy.updated}</p>
          <div dangerouslySetInnerHTML={{ __html: t.privacy.content }} />
        </article>
      </div>
    </div>
  );
}
