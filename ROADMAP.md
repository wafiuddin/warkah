# Warkah roadmap

Warkah is a Malaysian publication where readers can follow the news in English or Bahasa Melayu. Writers draft stories in a private studio. Editors review, schedule and publish them. The first release serves one publication with multiple authors.

The [self-hosted edition](docs/self-hosting.md) is MIT licensed. [Version 1.0.0](docs/releases/v1.0.0.md) is distributed as a private GitHub release with a Docker Compose source package and a checksum. The installation target is a single host with persistent PostgreSQL and media storage. Repository visibility and public hosting remain separate owner decisions.

## Design direction

Use a Rumi and Jawi masthead, warm paper tones, clear editorial hierarchy and generous margins. Give photographs space and keep Malaysian motifs subtle. Let readers switch between Suria and Purnama. Keep text legible at phone width and under zoom. Support keyboard navigation, visible focus and reduced motion throughout the public site and studio.

Use the published `@kaikid/kencana` package, starting at 1.2.0. Prefer public components, theme tokens and icons. Record missing capabilities with a small consumer example. Keep Kencana changes in its separate repository.

## Roles

| Role          | Access                                                                   |
| ------------- | ------------------------------------------------------------------------ |
| Guest         | Read and search public articles, browse authors and share links.         |
| Reader        | Save articles, react and comment.                                        |
| Writer        | Create, edit, preview and submit their own drafts.                       |
| Editor        | Review submissions, request changes, edit, schedule and publish stories. |
| Administrator | Manage the publication, permissions, users, moderation and settings.     |

Readers inherit guest access. Staff can use reader features. Enforce roles and ownership on the server. A public URL must never reveal a draft, an unpublished revision or a future story.

## Architecture

| Area         | Direction                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Web          | Nuxt 4, Vue 3 and TypeScript. Server-render public articles and hydrate interactive controls.                    |
| Data         | Nuxt server routes, PostgreSQL and Drizzle. Version migrations and provide repeatable development fixtures.      |
| Identity     | Server-side sessions with role and ownership checks.                                                             |
| Writing      | HTML source and Tiptap visual editing. Store sanitized HTML and image references in JSONB. Add revision history. |
| Media        | Local persistent storage for development and an S3-compatible provider behind the same interface.                |
| Verification | Vitest, Playwright and GitHub Actions. Check a production build and exercise real persistence.                   |
| Operations   | Self-host with Docker Compose, persistent data and local backups. Choose public hosting separately.              |

## Version 1.0.0 milestones

The [release checklist](docs/releasing.md) explains how to repeat the verification. The [reading guide](docs/reading.md#production-budgets) records the measured resources and accessibility coverage. The browser matrix uses desktop Chromium with responsive checks and mobile WebKit with iPhone touch emulation. Storage tests use a local volume and a local S3-compatible service.

### M1 · Repository, architecture, database and branding

- [x] Create an independent private GitHub repository on `main` with a locked Nuxt toolchain, Kencana and automated checks.
- [x] Establish the Warkah masthead, bilingual copy and reading modes. Verify the initial HTML and hydrated controls on mobile and desktop.
- [x] Start PostgreSQL with Docker Compose. Document environment variables, local startup, reset and backup commands. Keep credentials out of Git.
- [x] Configure Drizzle and add the first migration for authors, articles, categories and tags. Define unique public slugs, locale, publication state and timestamps.
- [x] Seed a draft, a published article and a future scheduled article. A tested server query must return only published stories whose publication time has arrived. Repeat setup from an empty database and confirm records survive a restart.

### M2 · Public homepage and reading experience

- [x] List published stories by reading language and render direct links in the initial HTML with a byline, date, formatted text and captioned images.
- [x] Extend the responsive front page with featured photography, breaking news, trending stories, categories and tags.
- [x] Add author profiles, photo credits, reading time, progress, related articles, sharing and adjustable reading preferences to article pages.
- [x] Exercise both languages, both modes, direct links, empty sections and unavailable stories together. Check that private articles stay out of lists and related links.

### M3 · Authentication, profiles and permissions

- [x] Allow one owner to sign in to a self-hosted studio. Keep drafts and their uploaded images private. Support sign-out and expire server sessions after eight hours.
- [x] Add registration, sign-in, sign-out, recovery, profile editing and session expiry. Separate public author details from private account information.
- [x] Guard studio routes and every server operation. Test all five roles, expired sessions and attempts to edit another writer’s draft by ID.

### M4 · Writing studio and media library

- [x] Support HTML source, visual editing, sanitized previews, draft saves and local JPEG, PNG and WebP uploads with alt text and captions. Detect concurrent edits.
- [x] Extend Tiptap with controls for links, lists, tables, code blocks, linked media cards and cover images.
- [x] Add autosave, revision history, restoration and conflict resolution. Support search metadata and expose article statistics as readership data becomes available.
- [x] Add credits and image reuse from the media library. Test uploads with local and S3-compatible storage.
- [x] Recover a draft after refresh and a failed save. Preview the stored document with the same renderer used on the public site.

### M5 · Editorial workflow and scheduling

- [x] Allow the owner to publish, update and withdraw articles. A missing image must not block withdrawal.
- [x] Support submission, review, change requests, approval, publishing, unpublishing and scheduled publication. Preserve the current published revision while changes are under review.
- [x] Record who made each decision. Show the publication time zone and store unambiguous timestamps.
- [x] Exercise the writer-to-editor handoff. Test concurrent approvals, overdue jobs after a restart and repeated execution without duplicate publication.

### M6 · Discovery and reader participation

- [x] Search titles and article text, filter by category, tag, author or language, and paginate results with shareable URLs.
- [x] Add persistent bookmarks, comments, reactions and reporting. Define visible moderation states.
- [x] Verify that two accounts have independent bookmarks, repeated reactions do not inflate counts, and unpublished stories and removed comments disappear from public results.

### M7 · Administration and analytics

- [x] Manage featured and breaking stories, categories, tags, media, comments, user roles, publication settings and activity history.
- [x] Use Kencana charts and accessible tables to show readership trends and per-article statistics. Document how views and trending stories are counted.
- [x] Compare chart totals with seeded events, exercise empty periods and verify that staff see only authorized data.

### M8 · SEO, accessibility, performance and security

- [x] Add canonical URLs, translated alternates, social previews, article metadata, sitemap and RSS. Ensure every feed and preview observes publication visibility.
- [x] Test keyboard journeys, 200% equivalent width, focus, contrast and reduced motion in both languages. Set performance budgets for article pages, images and editor loading.
- [x] Review session handling, permissions, sanitization, embeds, uploads, abuse limits and logging. Add regression tests for each identified issue.

### M9 · End-to-end testing and deployment

- [x] Run the complete draft, review, schedule, publish, read and moderate flow against a real test database in CI. Cover supported desktop and mobile browsers.
- [x] Package the app and services with Docker Compose. Document configuration, health checks, migrations, storage, backups, restoration and rollback.
- [x] Start from a clean clone, restore a backup and verify that article content and media survive a redeploy.

### M10 · Production release 1.0.0

- [x] Review unresolved issues and confirm the release candidate passes the full test matrix. Write release notes and operator upgrade instructions.
- [x] Verify the local Compose installation and private release artifacts against the release checklist before tagging.
- [x] Smoke-test public reading, sign-in, editing, publication and recovery. Expose the deployed version at `/api/health` and document the [rollback procedure](docs/self-hosting.md#roll-back-or-reset).

## After 1.0

- Evaluate email verification and optional mail-based recovery for operators with a mail service.
- Revisit search indexing, shared rate limits and media pagination for larger installations.
- Extend browser and accessibility coverage to more devices and assistive technologies.
