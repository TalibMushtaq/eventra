import { Link, useParams } from "react-router-dom";
import { Container, StatePanel, buttonClasses } from "../../components/ui";

/**
 * Direct links from cards land here until Phase 13 builds the full detail
 * screen. It deliberately fetches nothing: the single-event endpoint stays
 * unused until that page exists.
 */
export function EventDetailPlaceholder() {
  const { id } = useParams();

  return (
    <Container className="py-14 md:py-24">
      <div className="grid max-w-2xl gap-6">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
          <span aria-hidden="true" className="size-[9px] rounded-full bg-orange" />
          Eventra · Event
        </p>
        <h1 className="font-display text-[clamp(2.45rem,6vw,4rem)] leading-[0.95] uppercase tracking-[-0.06em]">
          Event details
        </h1>
        <StatePanel
          tone="empty"
          title="The full event page is next"
          description="Cover story, gallery, venue and booking arrive in Phase 13. The catalogue link is already stable, so nothing you saved will break."
          action={
            <Link to="/events" className={buttonClasses({ variant: "outline" })}>
              Back to discovery
            </Link>
          }
        />
        <p className="font-mono text-[11px] text-muted">Event {id}</p>
      </div>
    </Container>
  );
}
