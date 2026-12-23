# Warkah

Warkah is a self-hosted Malaysian publication with a bilingual reading room and a private writing studio. Publish in English or Bahasa Melayu, edit HTML, upload photographs and preview the result before it goes live. Readers can switch between Suria and Purnama.

**Early release for one editor.** The studio uses one owner password and a single web process. Multi-user roles, scheduled publishing and revision history are still on the [roadmap](ROADMAP.md).

## Run your own copy

From a checkout of this repository, use Docker with Compose v2 or later, a POSIX shell and OpenSSL. The containers include Node 24 and PostgreSQL 17.

```sh
sh scripts/setup.sh
docker compose up --build -d --wait
```

Open [the front page](http://127.0.0.1:3000/) or [the studio](http://127.0.0.1:3000/studio). Use the generated `WARKAH_STUDIO_PASSWORD` in your local `.env`. Keep that file private. Setup leaves existing settings alone. You can also copy `.env.example` and fill in both passwords manually.

A fresh site shows the editors’ letter and has no database articles. Compose runs migrations before starting the web server. The database and uploads live in separate named volumes. The default ports listen on loopback.

Read [Self-hosting](docs/self-hosting.md) for configuration, HTTPS, upgrades, backups, restoration and troubleshooting.

## Write and publish

1. Sign in and select **New article**. Enter a title and choose the language. You can edit the suggested URL slug.
2. Write HTML or use the visual editor for basic formatting. The visual editor pastes plain text and reformats HTML when you edit. Keep advanced markup such as tables in HTML source. **Insert image** accepts JPEG, PNG and WebP up to 5 MiB and 25 megapixels. Describe the image and optionally add a caption.
3. Use **Preview** to check the result. The server removes scripts, event handlers, inline styles and unsafe links. External HTTPS images load from their original hosts. Uploaded images are converted to WebP.
4. **Save draft** stores a private story. **Publish** makes it visible in its language and at `/articles/<slug>`. **Update publication** changes the live story immediately. **Unpublish** moves the saved version back to drafts. Save any unsaved changes separately.

Saving is manual. Keep a copy of unsaved text before refreshing. A stale tab cannot overwrite a newer version. Uploaded images are public only while referenced by a visible article. Unused files stay in storage. The homepage lists the 20 most recent stories per language. Older published stories remain accessible by direct link.

## Develop locally

Use Node 24 and npm. Run `nvm use` first if you use nvm. Stop the Compose web service before using its port for the dev server.

```sh
npm ci
sh scripts/setup.sh
docker compose up -d --wait db
npm run db:migrate
npm run dev
```

The editors’ letter also runs without a database or `.env`. Local development stores uploads in the ignored `uploads/` directory. Use a separate database for development if your Compose site contains real stories.

For an optional demo, run `npm run db:seed` on a development database. It inserts a published English story, a Malay draft and a future scheduled story. Existing slugs are skipped. Public queries require `published` and a publication time at or before the server clock. Scheduled stories remain private until explicitly published.

After editing `server/db/schema.ts`, run `npm run db:generate -- --name=describe_change`. Review the generated SQL, run `npm run db:migrate` and commit the migration with its metadata. Keep database clients and queries on the server.

## Verify changes

```sh
npm run check
npm run test:db
npx --no-install playwright install chromium
npm run test:studio
```

`check` checks formatting and types, runs Vitest and builds the production server. The two integration commands create and drop disposable databases on the configured PostgreSQL server. Use the local Compose user, which has database creation rights. The studio tests run the production build on loopback port 4377 with a separate password and temporary uploads. They include the reader tests. Rebuild after changes. For a database-free reader check, use `npm run test:e2e`.

Start with [the roadmap](ROADMAP.md) for planned work. Keep each change reviewable, add relevant tests and update the documentation. Use focused Conventional Commits with a `Changelog` trailer and no Jira prefix. Use your GitHub noreply identity. Keep credentials and uploaded media out of Git.

Use Kencana from npm independently of its source checkout. Register only the controls used after the app mounts. The installed package includes a consumer guide at `node_modules/@kaikid/kencana/docs/usage.md`.

## License and credits

Warkah is available under the [MIT license](LICENSE). The npm package is marked private to prevent accidental registry publication. Production builds serve bundled client and font notices at `/third-party-notices.txt`.

The interface uses the published [Kencana](https://github.com/wafiuddin/kencana) package. The Rumi and Jawi masthead follows the [Dewan Bahasa dan Pustaka spelling](https://prpm.dbp.gov.my/Cari1?d=10456&keyword=warkah). The illustration in `public/river.svg` is original to Warkah.
