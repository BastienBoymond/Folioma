"use client";

import { AuthProvider } from "@/lib/auth-context";
import { DialogProvider } from "@/components/DialogModal";
import { AuthGuard } from "@/components/AuthGuard";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <AuthProvider>
        <DialogProvider>{children}</DialogProvider>
      </AuthProvider>
    </AuthGuard>
  );
}
