# Turnstile frontend design instructions

Use the companion HTML as the visual and interaction reference for the Event Ticket Booking frontend. Open it directly in a browser. It includes original sample artwork and a simulated attendee session. Use **Preview as admin** in the footer to inspect management actions. Demo changes reset on refresh.

## Visual direction

| Token | Value | Use |
| --- | --- | --- |
| Ink | `#191815` | Header, footer, text and dark controls |
| Cream | `#F5EFE5` | Page background |
| Paper | `#FFFBF3` | Event cards, forms and modals |
| Orange | `#FF5A19` | Main actions, ticket stub and motion strip |
| Burnt orange | `#B6340A` | Hero heading accent on cream |
| Olive | `#D9E4B4` | Confirmed status |
| Divider | `#CFC4B5` | Card edges and section dividers |

Use a heavy display face with tight tracking for titles and a neutral sans for forms and body text. Use monospace uppercase for event codes and time labels. Keep orange controls paired with dark text. Provide visible keyboard focus and text labels for every status. Repeat dashed cuts and the ticket motif sparingly.

The desktop home hero splits oversized text and a concert image. Stack these on mobile. Use three event columns on desktop, two on tablet and one under 650 px. Put the search bar above cards, with advanced filters in a disclosure. Keep category chips wrap-safe and controls at least 44 px high. For the production catalog, use category artwork selected locally because the current event contract has no image field.

Keep the entrance animations under about one second. Use opacity and transforms for the hero reveal, ticket and cards. Give the moving category strip a pause control and stop motion under `prefers-reduced-motion`. Keep content and keyboard actions available throughout.

## Routes and backend wiring

Build in React, React Router and Tailwind using the existing `@app/contracts` package. Treat the shared schemas and current integration tests as authoritative for shapes. Use relative `/api` requests through the existing same-origin proxy.

| UI | API | Behavior |
| --- | --- | --- |
| Sign in and registration | `POST /api/auth/login`, `POST /api/auth/register` | Use shared schemas and show field errors. After registration, route to sign in. |
| Restore session and sign out | `GET /api/auth/me`, `POST /api/auth/logout` | Restore the current public user and role. Handle sign-out as 204. |
| Home and discovery | `GET /api/events`, `GET /api/events/search` | Read `{ events }`. Require a session before fetching protected data. Keep server ordering. |
| Book modal | `POST /api/events/:id/book` | Send `{ "tickets": 2 }` for two tickets. Use the server response for the confirmed price and quantity. |
| My bookings | `GET /api/bookings/me` | Read `{ bookings }` and render current event summaries with historical prices. Include cancelled, past and archived records as returned. |
| Cancel dialog | `POST /api/bookings/:id/cancel` | Confirm the action, then refresh history and event availability on success. Follow the repo's response contract. |
| Admin create and edit | `POST /api/events`, `PUT /api/events/:id` | Include capacity on creation. Edit only eventCode, name, venue, category, startsAt and ticketPriceMinor. Keep seat changes in their own action. |
| Admin add seats and archive | `POST /api/events/:id/add-seats`, `DELETE /api/events/:id` | Send `{ "seats": 5 }` to add seats. Confirm archive and handle 204. |

Use the HttpOnly session cookie through normal browser requests. Let the browser send Origin and keep deployments same-origin with the allowlist configured for mutations. Set Content-Type to application/json for JSON bodies. Clear cached user data on logout or when an authenticated route returns 401. Gate admin navigation and routes by the returned role, with the server enforcing permission. The admin preview uses the upcoming list; a full past/archived admin catalog would require a separate API decision.

## Filters, totals and states

- Use URL search params for production filters. Map name, venue and category to the matching query fields. Omit blank values. Convert the From date to local midnight and the inclusive Through date to the following local midnight. Send ISO timestamps as `from` inclusive and `to` exclusive.
- Convert rupees to integer paise for `minPriceMinor` and `maxPriceMinor`. Validate precision and integer bounds. Use exact decimal arithmetic for totals and format using INR. Read `totalPriceMinor` as a decimal string and retain exact precision.
- Disable booking when an event has started, is sold out or has a pending request. Recheck time on focus and while the screen sits open. Render the success state only after the server confirms. Disable duplicate submissions and refresh availability on a conflict. If a booking response is lost, check history before offering another attempt.
- Offer cancellation only for confirmed, upcoming bookings. Use a confirmation modal and update from the server. Map the shared `{ error: { code, message } }` format to field or general feedback. On 403, explain the access restriction. On 409, show the business rule and refresh stale data.
- Add loading, empty, error and retry states for lists. Use a labelled modal, Escape to dismiss, focus return, and live regions for results and feedback. Route unknown URLs to a focused recovery screen with an Explore link.
- Treat demo identities, sample events, local state changes and simulated feedback as prototype behavior. In production, the API owns identity, price, availability, booking status and validation.

## Suggested build order

1. Build layout, router, tokens and the typed API client. Wire session restoration, registration and login.
2. Build discovery and filter states. Test URL restoration, sold-out cards and empty results.
3. Build booking and history. Test quantity, conflict handling, exact money display and cancellation.
4. Build admin create, edit, add seats and archive. Verify role gates and mutation errors.
5. Smoke-test the full flow on desktop and mobile, including keyboard navigation and reduced motion.

## Expanded screen layouts

- Home uses three catalog treatments. **The next five** is a photo mosaic with a double-height lead card. Populate it from the first five upcoming results in server order. **Pick your scene** applies a category and jumps to the searchable catalog. **In the spotlight** rotates through a small selection of bookable events with manual previous and next buttons. All three surfaces reuse the same event collection after session restoration.
- The spotlight card uses a cream ticket body divided by a dashed perforation and cutout corners. The left panel holds the title and wide image. The right stub holds price, code, category and availability. Keep the venue and booking action on the orange tear-off strip. Stack panels on phones and keep the perforation horizontal where possible. Use the same visual language in **My bookings**, with confirmed or cancelled status and stored price. Display genuine prices and availability from the API.
- Login and sign-up are dedicated split-panel views. Route them to `/login` and `/register` in React. Put the form first in reading order and limit the art panel to decorative imagery and short copy.
- The admin dashboard summarizes upcoming event count, available seats and sold-out count from the same upcoming collection. It includes a quick client-side name/code/venue filter and per-row Edit, Add seats and Archive controls. Use a table at wide sizes and labelled stacked rows on phones. Each mutation refreshes both the results and metrics. Label these counts as upcoming until a broader inventory endpoint exists.
- The HTML provides local demo routes `#login`, `#signup` and `#admin`. Keep the role switch and sample credentials exclusive to the prototype. Production authorization comes from the current session and API.

## Event detail and map

In the prototype, select the event name in the catalog, photo mosaic or feature ticket. The same screen is available directly in `even-desin.html`, which opens on a sample theatre event. **Map view** appears in the header and catalog. The detail page links to the map with its event selected.

| Screen | React route | Backend integration |
| --- | --- | --- |
| Event details | `/events/:id` | Resolve from the authenticated upcoming list for the initial frontend. Add a protected `GET /api/events/:id` when direct lookup, richer metadata or a different visibility policy is required. Keep archived event references available through the booking history summary. |
| Map view | `/events/map` | Reuse the event list and existing search filters. Add verified latitude and longitude before placing real pins. Keep a list result visible when an event lacks coordinates. |
| Booking | Detail ticket panel | Share the existing `POST /api/events/:id/book` flow. Disable for sold-out or started events and display the actual API response. |

The detail view uses a wide event photo, overview, image gallery, venue and start time. The ticket panel stays visible on larger screens and moves above the overview at mobile widths. Thumbnail buttons open a larger image. The sample gallery shows crops of category artwork. Replace it with individual supplied images when uploads are available. Display duration, accessibility notes or other event metadata only when supplied.

The offline map is a schematic with illustrative pin positions. City, category and text filters keep the list and pins in sync. Selecting a result highlights its pin and selecting a pin highlights its result. An external OpenStreetMap venue search is available from the detail page. For the production map, use a tile provider with its required attribution and verified venue coordinates. Keep the keyboard-accessible list as a complete way to browse results, including when tiles fail to load. Store coordinates separately from the existing venue text and validate them before publishing.

## Event image storage later

For the first frontend, use bundled category art. When organizers need uploads, store the image files in S3-compatible object storage and store metadata in PostgreSQL. A small `EventMedia` model can hold `eventId`, `objectKey`, `altText` and `sortOrder`. Use an explicit cover selection if galleries need separate covers. Keep the current contracts compatible by making media optional.

Initiate uploads from an admin-only endpoint. Validate supported file types, content and size before making images visible. Generate appropriately sized thumbnails, store stable object keys and clean up abandoned uploads. Return display URLs in the read contract and fall back to category art for events without media.
