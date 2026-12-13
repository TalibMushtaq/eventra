import { createContext, useContext } from "react";
import type { LoginInput, PublicUser, RegisterInput } from "@app/contracts";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

export interface AuthState {
  status: AuthStatus;
  user: PublicUser | null;
}

export interface AuthContextValue extends AuthState {
  login: (input: LoginInput) => Promise<PublicUser>;
  register: (input: RegisterInput) => Promise<PublicUser>;
  logout: () => Promise<void>;
}

// Kept separate from the provider component so Fast Refresh sees a
// context-and-hook module next to a component-only module.
export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return value;
}
