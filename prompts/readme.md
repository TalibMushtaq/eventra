# AI Conversation History

This directory contains the AI-assisted development conversations for the Event Ticket Booking assessment.

## Tools and Models

- **AI coding harness:** OpenCode
- **Primary model:** DeepSeek V4.1 Flash 1017
- **Additional tool:** ChatGPT and Claude used for architectural planning, technical decisions, implementation guidance and progress reviews.

## Transcript Naming

OpenCode generates session exports with system-generated filenames. The earlier
sessions (`01`–`04`) were renamed to descriptive Markdown files; the later
sessions (`05`–`08`) are raw OpenCode JSON exports, renamed for navigation but
otherwise unmodified. Renaming is for organization only and does not alter the
conversation content.

## Session History

| File | Scope |
| --- | --- |
| `01-scaffold.md` | Initial project scaffolding, workspace setup and technology selection. |
| `02-backend-foundation-and-authentication.md` | Backend foundation, database setup, authentication, authorization, security, TDD and test directory refactoring. |
| `03-booking-engine-and-backend-verification.md` | Admin seed race fix, event management and search, booking engine, history, cancellation, concurrency verification and the final backend audit. |
| `04-booking-history-and-admin-management.md` | Frontend booking history and cancellation, the admin dashboard with event create/edit, add seats and archive, browser verification against the live API, and the Phase 15 documentation and commits. |
| `05-minio-event-image-uploads.json` | S3-compatible media uploads, MinIO, upload security, admin controls, cleanup, Playwright verification, Phase 16.1 documentation and the final submission audit. |
| `06-prevent-duplicate-bookings.json` | Failing regression test and unknown-outcome handling that stops retrying a booking whose response was lost. |
| `07-design-files-and-commit.json` | Moving and committing the design prototype references and updating the transcript index. |
| `08-github-publishing.json` | Final repository audit, submission-readiness checks, GitHub publishing and the one-command local setup review. |

## Preservation Policy

- Preserve original AI conversations, including prompts, responses and tool execution history where supported.
- Export sessions at major development milestones.
- Use descriptive, sequential filenames.
- Do not summarize, rewrite or fabricate conversation history.
- Include the actual AI co-author trailer in AI-assisted commits.
- Update this index whenever a new transcript is added.

The transcripts provide a chronological record of how AI was used throughout the assessment, including implementation decisions, genuine TDD iterations, debugging, refactoring and verification.
