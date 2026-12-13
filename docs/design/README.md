# Design reference exports

Source material from the frontend design phase, kept for provenance. Nothing
here is imported by the workspace, bundled, linted or served, so it must not be
treated as production code or as current product copy.

| File | Contents |
| --- | --- |
| `frontend-desing.html` | Turnstile prototype opening on the home view (`Find your next event`). Self-contained HTML, CSS and script with embedded artwork and a simulated attendee session. |
| `even-desin.html` | The same prototype with the default route on the event detail view (`Event details and map`). |
| `inst.md` | Written design and wiring instructions: Eventra tokens, layout rules, and the UI-to-API mapping used to build the frontend. |

The demo was first generated with Claude, then fully customized with ChatGPT
6.2 Sol; `inst.md` is the written brief that came out of that pass.

The two HTML files are near-identical exports that differ only in title and
default route. The filenames preserve the originals, including their spelling.

The implemented frontend lives in `apps/web`; `inst.md` records the intent
behind it rather than describing it live.
