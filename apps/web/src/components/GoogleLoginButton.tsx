"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            element: HTMLElement,
            config: {
              theme?: string;
              size?: string;
              width?: number;
              text?: string;
              shape?: string;
              locale?: string;
            },
          ) => void;
        };
      };
    };
  }
}

// Google sign-in is offered only when the instance is built with its own OAuth client ID.
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

interface Props {
  onIdToken: (idToken: string) => void;
}

export function GoogleLoginButton({ onIdToken }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const callback = useRef(onIdToken);
  callback.current = onIdToken;

  useEffect(() => {
    let renderedWidth = 0;
    function tryInit() {
      if (!window.google || !ref.current) return;
      if (!initialized.current) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => callback.current(response.credential),
        });
        initialized.current = true;
      }
      const width = Math.min(320, Math.floor(ref.current.clientWidth));
      if (!width || width === renderedWidth) return;
      renderedWidth = width;
      ref.current.replaceChildren();

      window.google.accounts.id.renderButton(ref.current, {
        theme: "outline",
        size: "large",
        width,
        text: "continue_with",
        shape: "rectangular",
        locale: "fr",
      });
      setStatus("ready");
    }

    tryInit();
    let resizeFrame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(tryInit);
    });
    if (ref.current) observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(resizeFrame);
    };
  }, [scriptReady]);

  return (
    <div className="relative flex justify-center min-h-11">
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive"
        onReady={() => setScriptReady(true)} onError={() => { if (!window.google) setStatus("unavailable"); }} />
      {status !== "ready" && <p role="status" className="text-center text-xs text-text-muted leading-relaxed my-auto">
        {status === "loading" ? "Chargement de Google…" : "Connexion Google indisponible. Continuez avec votre email."}
      </p>}
      <div ref={ref} className={`w-full max-w-80 min-w-0 ${status === "ready" ? "min-h-11" : "absolute inset-x-0 mx-auto"}`} />
    </div>
  );
}
