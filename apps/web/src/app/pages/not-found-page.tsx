import { Link } from "react-router-dom";
import { Container, StatePanel, buttonClasses } from "../../components/ui";

/**
 * Recovery screen for any unknown URL: a real page title, a focused error
 * panel and one obvious way back into the catalogue.
 */
export function NotFoundPage() {
  return (
    <Container className="py-16 md:py-28">
      <div className="mx-auto grid max-w-xl gap-6">
        <div className="grid gap-3">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            <span aria-hidden="true" className="size-[9px] rounded-full bg-burnt" />
            404 · Eventra
          </p>
          <h1 className="font-display text-[clamp(2.75rem,8vw,4.5rem)] leading-[0.9] uppercase tracking-[-0.06em]">
            Page not found
          </h1>
        </div>

        <StatePanel
          tone="error"
          title="That page has left the building"
          description="The link may be outdated, or the event has moved on. Head back to the start and look for something else worth showing up for."
          action={
            <Link to="/" className={buttonClasses({ variant: "primary" })}>
              Explore home
            </Link>
          }
        />
      </div>
    </Container>
  );
}
