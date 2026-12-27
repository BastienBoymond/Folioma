"use client";

import { useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { AuthScreen } from "@/components/AuthScreen";
import { authRedirect } from "@/lib/auth-redirect";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = authRedirect(searchParams.get("redirect"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.login(email, password);
      router.push(redirect);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Connexion échouée");
    } finally {
      setLoading(false);
    }
  }

  const handleGoogleToken = useCallback(
    async (idToken: string) => {
      setError("");
      setLoading(true);
      try {
        await api.googleLogin(idToken);
        router.push(redirect);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Connexion Google échouée");
      } finally {
        setLoading(false);
      }
    },
    [router, redirect],
  );

  return <AuthScreen mode="login" redirect={redirect} email={email} password={password} error={error} loading={loading}
    onEmailChange={setEmail} onPasswordChange={setPassword} onSubmit={handleSubmit} onGoogleToken={handleGoogleToken} />;
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
