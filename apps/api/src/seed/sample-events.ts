import type { CreateEventData } from "../modules/events/events.repository.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

/**
 * Development-only catalogue for the Eventra design.
 *
 * Image paths are frontend-relative public assets, which is exactly the form
 * the shared contract accepts today; no upload provider is involved. The
 * assets ship with the frontend work, so a clean API-only checkout will show
 * broken images until they are committed.
 */
export const sampleEvents: CreateEventData[] = [
  {
    eventCode: "EVENTRA-LIVE-01",
    name: "Neon Nights Live",
    venue: "Phoenix Arena, Whitefield",
    category: "Concert",
    startsAt: inDays(21),
    ticketPriceMinor: 149_900,
    capacity: 240,
    seatsAvailable: 240,
    description:
      "A late-night set of synth-driven indie rock with two support acts, a full light rig and standing floor access.",
    coverImageUrl: "/catalog/live-concert.webp",
    galleryImageUrls: [
      "/catalog/live-concert.webp",
      "/catalog/contemporary-gallery.webp",
      "/catalog/night-market.webp",
    ],
    latitude: 12.9959,
    longitude: 77.6974,
  },
  {
    eventCode: "EVENTRA-JAZZ-02",
    name: "Blue Hour Jazz",
    venue: "The Listening Room, Indiranagar",
    category: "Concert",
    startsAt: inDays(35),
    ticketPriceMinor: 89_900,
    capacity: 80,
    seatsAvailable: 80,
    description:
      "An intimate acoustic quartet session. Doors open thirty minutes before the first set; seating is unreserved.",
    coverImageUrl: "/catalog/jazz-club.webp",
    galleryImageUrls: [
      "/catalog/jazz-club.webp",
      "/catalog/sculpture-gallery.webp",
    ],
    latitude: 12.9719,
    longitude: 77.6412,
  },
  {
    eventCode: "EVENTRA-STAGE-03",
    name: "The Curtain Call",
    venue: "Museum Theatre, Egmore",
    category: "Theatre",
    startsAt: inDays(49),
    ticketPriceMinor: 129_900,
    capacity: 160,
    seatsAvailable: 160,
    description:
      "A three-act drama staged in the round, followed by a short conversation with the cast. Contains haze and sudden sound.",
    coverImageUrl: "/theatre-gallery/cover-wide-stage.webp",
    galleryImageUrls: [
      "/theatre-gallery/cover-wide-stage.webp",
      "/theatre-gallery/gallery-backstage.webp",
      "/theatre-gallery/gallery-curtain-call.webp",
      "/theatre-gallery/gallery-performer.webp",
    ],
    latitude: 13.0785,
    longitude: 80.2583,
  },
  {
    eventCode: "EVENTRA-MARKET-04",
    name: "Midnight Makers Market",
    venue: "Riverside Lawns",
    category: "Market",
    startsAt: inDays(63),
    ticketPriceMinor: 49_900,
    capacity: 500,
    seatsAvailable: 500,
    description:
      "An open-air market of independent studios, street food and a small stage. Free entry for children under ten.",
    coverImageUrl: "/catalog/night-market.webp",
    galleryImageUrls: [
      "/catalog/night-market.webp",
      "/catalog/night-basketball.webp",
    ],
    latitude: 12.9141,
    longitude: 74.856,
  },
];
