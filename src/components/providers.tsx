"use client";

import type { ReactNode } from "react";
import type { RuntimeStatus } from "@/lib/env";
import { AuthProvider } from "@/context/auth-context";

export function Providers({
  children,
  mockAuth,
  status,
}: {
  children: ReactNode;
  mockAuth: boolean;
  status: RuntimeStatus;
}) {
  return (
    <AuthProvider mockAuth={mockAuth} status={status}>
      {children}
    </AuthProvider>
  );
}
