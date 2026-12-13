import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Button, Container, Logo, SkipLink } from "../components/ui";

const NAV_ITEMS = [
  { to: "/events", label: "Discover" },
  { to: "/bookings", label: "Bookings" },
  { to: "/admin", label: "Admin" },
] as const;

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
function MobileMenu() {
  const [open, setOpen] = useState(false);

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
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} className={MOBILE_LINK_CLASSES}>
                {item.label}
              </NavLink>
            ))}
            <Button
              variant="accent"
              disabled
              className="mt-2 w-full"
              title="Sign in arrives with authentication in a later phase"
            >
              Sign in
            </Button>
          </nav>
        </Container>
      </div>
    </>
  );
}

export function RootLayout() {
  const location = useLocation();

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
              <img
                src="/brand/eventra-logo-light.svg"
                alt=""
                className="h-6 w-auto"
              />
            </Link>

            <div className="flex items-center gap-3">
              <nav
                aria-label="Main navigation"
                className="hidden items-center gap-1 md:flex"
              >
                {NAV_ITEMS.map((item) => (
                  <NavLink key={item.to} to={item.to} className={DESKTOP_LINK_CLASSES}>
                    {item.label}
                  </NavLink>
                ))}
              </nav>

              <div className="hidden md:block">
                {/* Authentication belongs to a later phase. A disabled control
                    is more honest than a button that pretends to sign in. */}
                <Button
                  variant="accent"
                  disabled
                  title="Sign in arrives with authentication in a later phase"
                >
                  Sign in
                </Button>
              </div>

              <MobileMenu key={location.pathname} />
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
              <Logo compact />
            </Link>
            <p className="text-sm font-bold">Live music, theatre, art and sport.</p>
            <small className="text-cream/75">
              Prototype interface · No accounts or payments yet
            </small>
          </div>
        </Container>
      </footer>
    </div>
  );
}
