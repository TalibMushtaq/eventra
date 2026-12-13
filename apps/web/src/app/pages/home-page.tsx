import { Link } from "react-router-dom";
import { Container, buttonClasses } from "../../components/ui";

/**
 * Editorial hero borrowed from the reference layout: oversized type on the
 * left, a photographic panel with an orange ticket stub on the right. The art
 * panel is decorative, so it is hidden from assistive technology and carries
 * no invented event data.
 */
export function HomePage() {
  return (
    <div>
      <section className="border-b border-ink md:grid md:grid-cols-[1fr_1.04fr]">
        <div className="flex items-center py-12 md:py-20">
          <Container className="flex flex-col items-start gap-6">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
              <span aria-hidden="true" className="size-[9px] rounded-full bg-orange" />
              Eventra
            </p>

            <h1 className="max-w-[13ch] font-display text-[clamp(2.75rem,9vw,5rem)] leading-[0.86] uppercase tracking-[-0.06em]">
              Find your next{" "}
              <span className="block text-burnt">night out.</span>
            </h1>

            <p className="max-w-sm text-[17px] leading-relaxed text-muted">
              From late-night sets to opening nights — find something worth
              showing up for.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link to="/events" className={buttonClasses({ variant: "primary" })}>
                Discover events
                <span aria-hidden="true" className="ml-2">
                  ↘
                </span>
              </Link>
              <Link to="/bookings" className={buttonClasses({ variant: "ghost" })}>
                Your bookings
              </Link>
            </div>
          </Container>
        </div>

        <div
          aria-hidden="true"
          className="relative isolate min-h-[300px] overflow-hidden bg-[#672609] sm:min-h-[380px] md:min-h-[560px]"
        >
          <img
            src="/images/catalog/live-concert.webp"
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#1c1209]/75" />
          <div className="pointer-events-none absolute inset-4 border border-white/35" />

          <div className="absolute inset-x-6 bottom-8 flex items-end md:inset-x-8">
            <div className="w-[min(335px,100%)] -rotate-[5deg] rounded-stub bg-orange p-4 text-ink shadow-[0_12px_34px_rgba(0,0,0,0.45)]">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
                Eventra / Admit one
              </p>
              <p className="mt-2 font-display text-3xl leading-none uppercase tracking-[-0.07em]">
                Eventra
              </p>
              <p className="mt-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
                Admit one
              </p>
              <div className="mt-3 h-[22px] w-full bg-[repeating-linear-gradient(90deg,#23170c_0_2px,transparent_2px_5px,#23170c_5px_9px,transparent_9px_11px,#23170c_11px_12px,transparent_12px_16px)] opacity-80" />
            </div>
          </div>
        </div>
      </section>

      {/* Static category strip: no motion, no autoplay and no fabricated
          listings, just the scenes the catalogue will cover. */}
      <div className="border-b border-ink bg-orange">
        <Container>
          <p className="py-3 text-center font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-ink sm:text-[12px]">
            Live music · Theatre · Art &amp; culture · Sport
          </p>
        </Container>
      </div>
    </div>
  );
}
