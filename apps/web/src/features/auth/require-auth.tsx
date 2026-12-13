import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Container, StatePanel, buttonClasses } from "../../components/ui";
import { useAuth } from "./auth-context";

function AuthLoading() {
  return (
    <Container className="py-20">
      <StatePanel
        tone="loading"
        title="Restoring your session"
        description="Checking whether you are already signed in."
      />
    </Container>
  );
}

function AccessDenied() {
  return (
    <Container className="py-20">
      <div className="grid max-w-2xl gap-6">
        <h1 className="font-display text-[clamp(2.45rem,6vw,4rem)] leading-[0.95] uppercase tracking-[-0.06em]">
          Admins only
        </h1>
        <StatePanel
          tone="error"
          title="You do not have access to this page"
          description="This area is limited to administrator accounts. Sign in with an admin account, or head back to the catalogue."
          action={
            <Link to="/" className={buttonClasses({ variant: "outline" })}>
              Explore home
            </Link>
          }
        />
      </div>
    </Container>
  );
}

/**
 * Gate for routes that need any signed-in user. The loading branch prevents a
 * flash of the login page while `/auth/me` is still restoring the cookie.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthLoading />;
  }

  if (status !== "authenticated") {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <>{children}</>;
}

/** Signed-in users only, and only the current ADMIN role. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthLoading />;
  }

  if (status !== "authenticated" || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (user.role !== "ADMIN") {
    return <AccessDenied />;
  }

  return <>{children}</>;
}
