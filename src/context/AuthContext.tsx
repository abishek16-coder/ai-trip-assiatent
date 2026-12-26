"use client";

import { createContext, useContext, type ReactNode } from "react";
import { signIn, signOut, useSession } from "next-auth/react";

export interface AuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const sessionUser = session?.user;
  const user = sessionUser
    ? {
        uid: sessionUser.id,
        displayName: sessionUser.name ?? null,
        email: sessionUser.email ?? null,
        photoURL: sessionUser.image ?? null,
      }
    : null;

  async function signInWithGoogle() {
    await signIn("google");
  }

  async function logOut() {
    await signOut();
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: status === "loading",
        signInWithGoogle,
        signOut: logOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
