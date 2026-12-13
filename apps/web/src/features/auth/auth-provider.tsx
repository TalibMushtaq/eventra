import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { LoginInput, RegisterInput } from "@app/contracts";
import { api } from "../../lib/api";
import {
  AuthContext,
  type AuthContextValue,
  type AuthState,
} from "./auth-context";

const ANONYMOUS: AuthState = { status: "anonymous", user: null };

/**
 * Owns the session cookie's client-side reflection.
 *
 * The cookie itself is HttpOnly and always sent by the API client, so this
 * provider only tracks the public user and status. On mount it restores the
 * session with `/auth/me`; any failure is treated as anonymous rather than
 * blocking the UI, because protected routes will redirect on their own.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: "loading",
    user: null,
  });

  useEffect(() => {
    let active = true;

    api.auth
      .me()
      .then(({ user }) => {
        if (active) {
          setState({ status: "authenticated", user });
        }
      })
      .catch(() => {
        if (active) {
          setState(ANONYMOUS);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const { user } = await api.auth.login(input);
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    // Registration does not sign the visitor in; the login page explains why.
    const { user } = await api.auth.register(input);
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } finally {
      // Clear local state even if revoking the server session failed; the
      // cookie is HttpOnly, so the next /auth/me decides the real state.
      setState(ANONYMOUS);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout }),
    [state, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

