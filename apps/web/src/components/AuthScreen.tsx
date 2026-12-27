"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { GOOGLE_CLIENT_ID, GoogleLoginButton } from "./GoogleLoginButton";
import "./AuthScreen.css";

interface Props {
  mode: "login" | "register";
  redirect?: string;
  email: string;
  password: string;
  error: string;
  loading: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onGoogleToken: (token: string) => void;
}

export function AuthScreen({ mode, redirect = "/dashboard", email, password, error, loading, onEmailChange, onPasswordChange, onSubmit, onGoogleToken }: Props) {
  const registering = mode === "register";
  const premiumIntent = redirect === "/pricing";
  const switchHref = `${registering ? "/login" : "/register"}${redirect === "/dashboard" ? "" : `?redirect=${encodeURIComponent(redirect)}`}`;
  const [showPassword, setShowPassword] = useState(false);

  return <main className="standalone-page auth-page">
    <div className="auth-container">
      <div className="auth-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-icon.png" width={30} height={30} alt="" />
        <span>Folioma</span>
      </div>
      <section className="auth-card" aria-labelledby="auth-title">
        <header className="auth-heading">
          <p className="auth-eyebrow">{premiumIntent ? "Découvrez Folioma Premium" : registering ? "Vos investissements, au même endroit" : "Votre espace personnel"}</p>
          <h1 id="auth-title">{registering ? "Créez votre compte" : "Heureux de vous retrouver"}</h1>
          <p>{premiumIntent ? `${registering ? "Créez votre compte gratuit" : "Connectez-vous"} pour retrouver l’offre Premium à 4,99 €/mois. Vous choisirez ensuite si vous souhaitez vous abonner.` : registering ? "Gratuit, sans carte bancaire. Actions, ETF et crypto : commencez à suivre votre portefeuille." : "Connectez-vous pour retrouver votre portefeuille."}</p>
        </header>

        {GOOGLE_CLIENT_ID && <>
          <GoogleLoginButton onIdToken={onGoogleToken} />
          <div className="auth-divider"><span>ou avec votre email</span></div>
        </>}

        <form onSubmit={onSubmit} aria-busy={loading} className="auth-form">
          <div>
            <label htmlFor="auth-email">Email</label>
            <input id="auth-email" name="email" type="email" inputMode="email" autoComplete="email"
              autoCapitalize="none" spellCheck={false} required value={email}
              onChange={event => onEmailChange(event.target.value)} placeholder="vous@exemple.com" />
          </div>
          <div>
            <label htmlFor="auth-password">Mot de passe</label>
            <div className="auth-password">
              <input id="auth-password" name="password" type={showPassword ? "text" : "password"}
                autoComplete={registering ? "new-password" : "current-password"}
                required minLength={registering ? 8 : undefined} value={password}
                aria-describedby={registering ? "auth-password-hint" : undefined}
                onChange={event => onPasswordChange(event.target.value)} placeholder="Votre mot de passe" />
              <button type="button" aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {registering && <p id="auth-password-hint" className="auth-hint">8 caractères minimum.</p>}
          </div>
          {error && <p role="alert" className="auth-error">{error}</p>}
          <button type="submit" disabled={loading} className="auth-submit">
            {loading ? registering ? "Inscription…" : "Connexion…" : registering ? "S'inscrire" : "Se connecter"}
            {!loading && <ArrowRight size={18} aria-hidden="true" />}
          </button>
        </form>

        <p className="auth-switch">{registering ? "Déjà un compte ?" : "Pas encore de compte ?"}
          <Link href={switchHref}>{registering ? "Se connecter" : "S'inscrire"}</Link>
        </p>
      </section>
      {registering && <p className="auth-next">{premiumIntent ? "L’inscription ne déclenche aucun paiement. Vous pourrez aussi continuer gratuitement." : "Ensuite, ajoutez votre premier actif ou importez votre portefeuille."}</p>}
    </div>
  </main>;
}
