# Warkah roadmap

Warkah is a Malaysian publication where readers can follow the news in English or Bahasa Melayu. Writers draft stories in a private studio. Editors review, schedule and publish them. The first release serves one publication with multiple authors.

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

| Area         | Direction                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Web          | Nuxt 4, Vue 3 and TypeScript. Server-render public articles and hydrate interactive controls.               |
| Data         | Nuxt server routes, PostgreSQL and Drizzle. Version migrations and provide repeatable development fixtures. |
| Identity     | Server-side sessions with role and ownership checks.                                                        |
| Writing      | Tiptap with structured document storage, versioned revisions and safe rendering.                            |
| Media        | Local persistent storage for development and an S3-compatible provider behind the same interface.           |
| Verification | Vitest, Playwright and GitHub Actions. Check a production build and exercise real persistence.              |
| Operations   | Docker Compose for local services and a deployable production build. Choose public hosting separately.      |

## Milestones

Work in order. Keep each change reviewable and commit it with the tests and documentation needed to reproduce it. Mark a milestone complete only after the listed checks pass.

### M1 · Repository, architecture, database and branding

- [x] Create an independent private GitHub repository on `main` with a locked Nuxt toolchain, Kencana and automated checks.
- [x] Establish the Warkah masthead, bilingual copy and reading modes. Verify the initial HTML and hydrated controls on mobile and desktop.
- [ ] Start PostgreSQL with Docker Compose. Document environment variables, local startup, reset and backup commands. Keep credentials out of Git.
- [ ] Configure Drizzle and add the first migration for authors, articles, categories and tags. Define unique public slugs, locale, publication state and timestamps.
- [ ] Seed a draft, a published article and a future scheduled article. A tested server query must return only published stories whose publication time has arrived. Repeat setup from an empty database and confirm records survive a restart.

### M2 · Public homepage and reading experience

- [ ] Build the responsive front page with featured photography, breaking news, latest and trending stories, categories and tags.
- [ ] Add article pages with publication date, author profile, image captions and credits, reading time, progress, related articles, sharing and adjustable reading preferences.
- [ ] Render article text in the initial HTML. Test both languages, both modes, direct links, empty sections and unavailable stories. Check that private articles stay out of lists and related links.

### M3 · Authentication, profiles and permissions

- [ ] Add registration, sign-in, sign-out, recovery, profile editing and session expiry. Separate public author details from private account information.
- [ ] Guard studio routes and every server operation. Test all five roles, expired sessions and attempts to edit another writer’s draft by ID.

### M4 · Writing studio and media library

- [ ] Build a Tiptap editor with headings, links, lists, quotes, tables, code blocks, embeds, cover images and previews.
- [ ] Add autosave, explicit saves, revision history, restoration and conflict handling. Support search metadata and expose article statistics as readership data becomes available.
- [ ] Support uploads, image descriptions, captions, credits and reuse from the media library. Validate file types and sizes on the server. Test local and S3-compatible storage.
- [ ] Recover a draft after refresh and a failed save. Preview the stored document with the same renderer used on the public site.

### M5 · Editorial workflow and scheduling

- [ ] Support submission, review, change requests, approval, publishing, unpublishing and scheduled publication. Preserve the current published revision while changes are under review.
- [ ] Record who made each decision. Show the publication time zone and store unambiguous timestamps.
- [ ] Exercise the writer-to-editor handoff. Test concurrent approvals, overdue jobs after a restart and repeated execution without duplicate publication.

### M6 · Discovery and reader participation

- [ ] Search titles and article text, filter by category, tag, author or language, and paginate results with shareable URLs.
- [ ] Add persistent bookmarks, comments, reactions and reporting. Define visible moderation states.
- [ ] Verify that two accounts have independent bookmarks, repeated reactions do not inflate counts, and unpublished stories and removed comments disappear from public results.

### M7 · Administration and analytics

- [ ] Manage featured and breaking stories, categories, tags, media, comments, user roles, publication settings and activity history.
- [ ] Use Kencana charts and accessible tables to show readership trends and per-article statistics. Document how views and trending stories are counted.
- [ ] Compare chart totals with seeded events, exercise empty periods and verify that staff see only authorized data.

### M8 · SEO, accessibility, performance and security

- [ ] Add canonical URLs, translated alternates, social previews, article metadata, sitemap and RSS. Ensure every feed and preview observes publication visibility.
- [ ] Test keyboard journeys, zoom, focus, contrast and reduced motion in both languages. Set performance budgets for article pages, images and editor loading.
- [ ] Review session handling, permissions, sanitization, embeds, uploads, abuse limits and logging. Add regression tests for each identified issue.

### M9 · End-to-end testing and deployment

- [ ] Run the complete draft, review, schedule, publish, read and moderate flow against a real test database in CI. Cover supported desktop and mobile browsers.
- [ ] Package the app and services with Docker Compose. Document configuration, health checks, migrations, storage, backups, restoration and rollback.
- [ ] Start from a clean clone, restore a backup and verify that article content and media survive a redeploy.

### M10 · Production release 1.0.0

- [ ] Review unresolved issues and confirm the release candidate passes the full test matrix. Write release notes and operator upgrade instructions.
- [ ] Verify the chosen production environment and run the release checklist before tagging. Public deployment needs a confirmed hosting target.
- [ ] Smoke-test public reading, sign-in, editing, publication and recovery. Record the deployed version and rollback procedure.
