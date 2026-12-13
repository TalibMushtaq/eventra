import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Button, Container, Logo, SkipLink, buttonClasses } from "../components/ui";
import { useAuth } from "../features/auth/auth-context";

interface NavItem {
  to: string;
  label: string;
}

const BASE_NAV: NavItem[] = [
  { to: "/events", label: "Discover" },
  { to: "/bookings", label: "Bookings" },
];

function navItemsFor(role: string | undefined): NavItem[] {
  // Admin navigation follows the server-returned role; the server still
  // enforces access, so hiding the link is convenience, not security.
  return role === "ADMIN"
    ? [...BASE_NAV, { to: "/admin", label: "Admin" }]
    : BASE_NAV;
}

const DESKTOP_LINK_CLASSES = [
  "inline-flex min-h-11 items-center px-2 text-sm font-bold text-cream/85 no-underline transition-colors",
  "hover:text-cream hover:underline hover:underline-offset-8",
  // NavLink sets aria-current="page", so the active style is bound to the
  // accessibility state instead of a second, manually maintained flag.
  "aria-[current=page]:text-cream aria-[current=page]:underline aria-[current=page]:decoration-orange aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8",
].join(" ");

const MOBILE_LINK_CLASSES = [
  "inline-flex min-h-11 w-full items-center rounded-lg px-3 text-base font-bold text-cream/85 no-underline",
  "hover:bg-cream/10 hover:text-cream",
  "aria-[current=page]:bg-cream aria-[current=page]:text-ink",
].join(" ");

/**
 * Small-screen disclosure. The layout remounts it with the current pathname as
 * the key, so any navigation — link, back button or programmatic — resets the
 * panel without an effect that writes state on every route change.
 */
function MobileMenu({
  items,
  onSignOut,
  signingOut,
}: {
  items: NavItem[];
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { status, user } = useAuth();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-cream/35 text-cream md:hidden"
        aria-expanded={open}
        aria-controls="mobile-navigation"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((current) => !current)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>

      {/* Always mounted so aria-controls always resolves, but the native
          `hidden` attribute keeps it out of the accessibility tree while
          closed. CSS limits it to the small-screen breakpoint. */}
      <div
        id="mobile-navigation"
        hidden={!open}
        className="absolute inset-x-0 top-full z-40 border-t border-cream/15 bg-ink md:hidden"
      >
        <Container>
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1 py-3">
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} className={MOBILE_LINK_CLASSES}>
                {item.label}
              </NavLink>
            ))}

            <div className="mt-2 border-t border-cream/15 pt-3">
              {status === "loading" ? (
                <p className="px-3 py-2 text-sm text-cream/70">
                  Restoring your session…
                </p>
              ) : user ? (
                <div className="grid gap-2 px-3">
                  <p className="truncate text-sm text-cream/75">
                    Signed in as <strong className="text-cream">{user.name}</strong>
                  </p>
                  <Button
                    type="button"
                    variant="inverse"
                    disabled={signingOut}
                    onClick={onSignOut}
                  >
                    {signingOut ? "Signing out…" : "Sign out"}
                  </Button>
                </div>
              ) : (
                <div className="grid gap-2 px-3">
                  <Link
                    to="/login"
                    className={buttonClasses({ variant: "accent" })}
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    className={buttonClasses({ variant: "inverse" })}
                  >
                    Create account
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </Container>
      </div>
    </>
  );
}

export function RootLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { status, user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const items = navItemsFor(user?.role);

  async function handleSignOut() {
    if (signingOut) return;

    setSigningOut(true);

    try {
      await logout();
    } finally {
      setSigningOut(false);
      navigate("/", { replace: true });
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SkipLink />

      <header className="relative bg-ink text-cream">
        <Container>
          <div className="flex min-h-[72px] items-center justify-between gap-4">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center no-underline"
              aria-label="Eventra home"
            >
              {/* The supplied light wordmark is the brand asset for dark
                  surfaces; the inline Logo stays the reusable primitive for
                  cream contexts. */}
              {/* The supplied wordmark is read at navigation distance, so it
                  is deliberately larger than the compact footer mark. */}
              <img
                src="/brand/eventra-logo-light.svg"
                alt=""
                className="h-9 w-auto"
              />
            </Link>

            <div className="flex items-center gap-3">
              <nav
                aria-label="Main navigation"
                className="hidden items-center gap-1 md:flex"
              >
                {items.map((item) => (
                  <NavLink key={item.to} to={item.to} className={DESKTOP_LINK_CLASSES}>
                    {item.label}
                  </NavLink>
                ))}
              </nav>

              <div className="hidden items-center gap-2 md:flex">
                {status === "loading" ? (
                  <span className="text-[12px] text-cream/60">Restoring…</span>
                ) : user ? (
                  <>
                    <span className="hidden max-w-[14ch] truncate text-sm font-bold lg:inline">
                      {user.name}
                    </span>
                    <Button
                      type="button"
                      variant="inverse"
                      size="sm"
                      disabled={signingOut}
                      onClick={handleSignOut}
                    >
                      {signingOut ? "Signing out…" : "Sign out"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Link
                      to="/register"
                      className={buttonClasses({ variant: "inverse", size: "sm" })}
                    >
                      Create account
                    </Link>
                    <Link
                      to="/login"
                      className={buttonClasses({ variant: "accent", size: "sm" })}
                    >
                      Sign in
                    </Link>
                  </>
                )}
              </div>

              <MobileMenu
                key={location.pathname}
                items={items}
                onSignOut={handleSignOut}
                signingOut={signingOut}
              />
            </div>
          </div>
        </Container>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="bg-ink text-cream">
        <Container>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center no-underline"
              aria-label="Eventra home"
            >
              <Logo className="text-cream" compact />
            </Link>
            <p className="text-sm font-bold">Live music, theatre, art and sport.</p>
            <small className="text-cream/75">
              Prototype interface · No payments yet
            </small>
          </div>
        </Container>
      </footer>
    </div>
  );
}
