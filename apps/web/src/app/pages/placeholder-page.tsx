import { Link } from "react-router-dom";
import {
  Container,
  SectionHeading,
  StatePanel,
  buttonClasses,
} from "../../components/ui";

/**
 * Honest stand-in for a route whose feature has not landed yet. It explains
 * itself instead of pretending to load data, and always offers a way home.
 */
export function PlaceholderPage({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <Container className="py-14 md:py-24">
      <div className="grid max-w-3xl gap-10">
        <header className="grid gap-3">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            <span aria-hidden="true" className="size-[9px] rounded-full bg-orange" />
            Eventra · Placeholder
          </p>
          <h1 className="font-display text-[clamp(2.45rem,6vw,4.25rem)] leading-[0.95] uppercase tracking-[-0.06em]">
            {title}
          </h1>
        </header>

        <section aria-labelledby="placeholder-status" className="grid gap-4">
          <SectionHeading id="placeholder-status" title="Coming in a later phase" />
          <StatePanel
            tone="empty"
            title="There is nothing to show yet"
            description={description}
            action={
              <Link to="/" className={buttonClasses({ variant: "outline" })}>
                Explore home
              </Link>
            }
          />
        </section>
      </div>
    </Container>
  );
}
