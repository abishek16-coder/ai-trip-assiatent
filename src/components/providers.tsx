"use client";

import type { ReactNode } from "react";
import type { ClientFirebaseConfig, RuntimeStatus } from "@/lib/env";
import { AuthProvider } from "@/context/auth-context";

export function Providers({
  children,
  mockAuth,
  firebaseConfig,
  status,
}: {
  children: ReactNode;
  mockAuth: boolean;
  firebaseConfig: ClientFirebaseConfig | null;
  status: RuntimeStatus;
}) {
  return (
    <AuthProvider mockAuth={mockAuth} firebaseConfig={firebaseConfig} status={status}>
      {children}
    </AuthProvider>
  );
}
