"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Cookie, LoaderCircle } from "lucide-react";
import {
  analyticsConsent,
  setAnalyticsConsent,
  hasPendingConsent,
} from "./analytics-browser";
import styles from "./AnalyticsConsent.module.css";

export function AnalyticsConsentPanel({
  enabled,
  marketingEnabled = false,
  locale = "fr",
  triggerVariant = "floating",
}: {
  enabled: boolean;
  marketingEnabled?: boolean;
  locale?: "fr" | "en";
  triggerVariant?: "floating" | "inline" | "hidden";
}) {
  const [open, setOpen] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const id = useId();
  const en = locale === "en";
  const label = en ? "Privacy choices" : "Préférences de confidentialité";

  const show = () => {
    const current = analyticsConsent();
    setAnalytics(current?.analytics ?? false);
    setMarketing(current?.marketing ?? false);
    setCustomizing(true);
    setError("");
    moveFocus.current = true;
    setOpen(true);
  };

  useEffect(() => {
    if (enabled && (!analyticsConsent() || hasPendingConsent())) setOpen(true);
  }, [enabled]);

  useEffect(() => {
    if (!moveFocus.current) return;
    (open ? panel.current : trigger.current)?.focus({ preventScroll: true });
    moveFocus.current = false;
  }, [open]);

  if (!enabled) return null;

  async function save(a: boolean, m: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await setAnalyticsConsent(a, marketingEnabled && m);
      moveFocus.current = true;
      setOpen(false);
    } catch {
      setError(
        en
          ? "Could not save your choice. Detailed tracking is paused. Please retry."
          : "Votre choix n’a pas pu être enregistré. Le suivi détaillé est suspendu. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return triggerVariant === "hidden" ? null : (
      <button
        ref={trigger}
        type="button"
        onClick={show}
        className={`${styles.trigger} ${triggerVariant === "inline" ? styles.inlineTrigger : ""}`}
        aria-label={label}
        aria-haspopup="dialog"
      >
        {en ? "Privacy" : "Confidentialité"}
      </button>
    );

  return (
    <section
      ref={panel}
      role="dialog"
      aria-label={label}
      aria-describedby={`${id}-description`}
      tabIndex={-1}
      className={styles.panel}
    >
      <div className={styles.overview}>
        <div className={styles.intro}>
          <span className={styles.icon} aria-hidden="true">
            <Cookie size={22} />
          </span>
          <div className={styles.copy}>
            <h2 className={styles.title}>
              {en ? "Help us improve Folioma" : "Aidez-nous à améliorer Folioma"}
            </h2>
            <p id={`${id}-description`} className={styles.description}>
              {en
                ? "Page views are counted without cookies. "
                : "Les pages vues sont comptées sans cookies. "}
              {marketingEnabled
                ? en
                  ? "With your permission, cookies help us analyze navigation and measure our advertising."
                  : "Avec votre accord, nos cookies analysent les parcours et l’efficacité de nos publicités."
                : en
                  ? "With your permission, cookies help us analyze navigation to improve Folioma."
                  : "Avec votre accord, nos cookies analysent les parcours pour améliorer Folioma."}
              {" "}
              {en
                ? "Your portfolio data is excluded."
                : "Les données de votre portefeuille sont exclues."}
            </p>
          </div>
        </div>
        <div className={styles.actions}>
          <div className={styles.quickChoices}>
            <button
              type="button"
              className={`${styles.button} ${styles.accept}`}
              disabled={busy}
              onClick={() => void save(true, true)}
            >
              {en ? "Accept all" : "Tout accepter"}
            </button>
            <button
              type="button"
              className={`${styles.button} ${styles.reject}`}
              disabled={busy}
              onClick={() => void save(false, false)}
            >
              {en ? "Reject all" : "Tout refuser"}
            </button>
          </div>
          <div className={styles.links}>
            <button
              type="button"
              className={styles.customize}
              disabled={busy}
              aria-expanded={customizing}
              aria-controls={`${id}-preferences`}
              onClick={() => setCustomizing((value) => !value)}
            >
              {customizing
                ? en
                  ? "Hide choices"
                  : "Masquer les réglages"
                : en
                  ? "Customize"
                  : "Personnaliser"}
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            <a
              className={styles.policy}
              href={`https://folioma.com/${en ? "en/privacy" : "fr/confidentialite"}`}
              target="_blank"
              rel="noreferrer"
            >
              {en ? "Privacy policy" : "Politique de confidentialité"}
            </a>
          </div>
        </div>
      </div>

      {customizing && (
        <div id={`${id}-preferences`} className={styles.preferences}>
          <fieldset className={styles.options} disabled={busy}>
            <legend className={styles.legend}>
              {en ? "Your preferences" : "Vos préférences"}
            </legend>
            <label className={styles.option}>
              <span>
                <span id={`${id}-audience-label`} className={styles.optionTitle}>
                  {en ? "Audience measurement" : "Mesure d’audience"}
                </span>
                <span id={`${id}-audience-detail`} className={styles.optionDetail}>
                  {en
                    ? "Connect your visits and navigation to improve Folioma."
                    : "Relier vos visites et parcours pour améliorer Folioma."}
                </span>
              </span>
              <input
                type="checkbox"
                aria-labelledby={`${id}-audience-label`}
                aria-describedby={`${id}-audience-detail`}
                checked={analytics}
                onChange={(event) => setAnalytics(event.target.checked)}
              />
            </label>
            {marketingEnabled && (
              <label className={styles.option}>
                <span>
                  <span id={`${id}-marketing-label`} className={styles.optionTitle}>
                    {en ? "Meta advertising measurement" : "Mesure publicitaire Meta"}
                  </span>
                  <span id={`${id}-marketing-detail`} className={styles.optionDetail}>
                    {en
                      ? "Measure the effectiveness of our advertising with Meta."
                      : "Mesurer l’efficacité de nos publicités avec Meta."}
                  </span>
                </span>
                <input
                  type="checkbox"
                  aria-labelledby={`${id}-marketing-label`}
                  aria-describedby={`${id}-marketing-detail`}
                  checked={marketing}
                  onChange={(event) => setMarketing(event.target.checked)}
                />
              </label>
            )}
          </fieldset>
          <div className={styles.preferencesFooter}>
            <p>
              {en
                ? "You can change your choice at any time."
                : "Votre choix reste modifiable à tout moment."}
            </p>
            <button
              type="button"
              className={`${styles.button} ${styles.reject}`}
              disabled={busy}
              onClick={() => void save(analytics, marketing)}
            >
              {en ? "Save choices" : "Enregistrer mes choix"}
            </button>
          </div>
        </div>
      )}
      {busy && (
        <p role="status" className={styles.status}>
          <LoaderCircle size={16} className={styles.spinner} aria-hidden="true" />
          {en ? "Saving your choice…" : "Enregistrement de votre choix…"}
        </p>
      )}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </section>
  );
}
