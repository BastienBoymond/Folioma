"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Loader2 } from "lucide-react";

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    api.isLoggedIn().then((logged) => {
      if (!logged) {
        router.replace("/login");
      } else {
        setChecked(true);
      }
    });
  }, [router]);

  if (!checked) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-text-muted" />
      </div>
    );
  }

  return <>{children}</>;
}
