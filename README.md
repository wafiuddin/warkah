# Warkah

Warkah is a self-hosted publishing platform for English and Bahasa Melayu. Write HTML or use a visual editor, upload photographs, review revisions with your team and schedule stories. Readers can switch between Suria and Purnama, search both editions, save articles and join discussions.

[User manual (PDF)](public/manual/warkah-user-manual.pdf) · [What's new in 1.0.0](docs/releases/v1.0.0.md) · [Self-hosting](docs/self-hosting.md) · [Writing guide](docs/editorial.md) · [Administration](docs/administration.md)

![Warkah front page with an illustrated lead article, language switcher and the latest stories](docs/front-page.png)

## Run your own copy

Use Docker with Compose v2, a POSIX shell and OpenSSL. The containers include Node 24 and PostgreSQL 17. The first build needs network access to download images and dependencies.

Download `warkah-1.0.0.tar.gz` and its `.sha256` file from the [GitHub release](https://github.com/wafiuddin/warkah/releases/tag/v1.0.0). This repository and its release downloads currently require access. Anyone with the MIT-licensed source can run an independent installation. If you already have a checkout, skip extraction.

```sh
shasum -a 256 -c warkah-1.0.0.tar.gz.sha256
tar -xzf warkah-1.0.0.tar.gz
cd warkah-1.0.0
```

On Linux you can use `sha256sum -c warkah-1.0.0.tar.gz.sha256`. Stop if the checksum fails. Run the following in the source directory.

```sh
sh scripts/setup.sh
docker compose up --build -d --wait
docker compose ps -a
```

Open [the front page](http://127.0.0.1:3000/). A fresh site displays the editors’ letter. [Health](http://127.0.0.1:3000/api/health) should report version `1.0.0` and database `ready`. The migration container exits successfully. PostgreSQL and uploaded files use persistent volumes. Both host ports listen on loopback.

**Upgrading an existing site?** [Back up and follow the upgrade steps](docs/self-hosting.md#upgrade-from-010) first. Keep the same Compose project name to reuse your volumes.

## Publish your first article

For an illustrated walkthrough, open **User manual** in the site footer or visit [the manual on your local site](http://127.0.0.1:3000/manual.html). The [printable edition](public/manual/warkah-user-manual.pdf) covers reading, accounts, editing, review, administration and troubleshooting. Both editions use English with selected Bahasa Melayu labels.

1. Open [Writing studio](http://127.0.0.1:3000/studio) and enter the generated `WARKAH_STUDIO_PASSWORD` from your local `.env`. Keep this password and file private. Setup preserves an existing file.
2. Choose **New article**, enter a title, check the suggested slug and select a language.
3. Write in **HTML source** or **Visual editor**. Try headings, links, lists, quotes, code or tables. Use **Insert image** to upload a JPEG, PNG or WebP up to 5 MiB and 25 megapixels. Add a description, caption and credit. Select a cover under **Cover and search details**.
4. Use **Preview** to check the sanitized article. Save a private draft, then choose **Publish**. Open **View article** to see the public copy. Later drafts stay private while the previous version remains live.
5. In [Administration](http://127.0.0.1:3000/admin), select **Stories** to mark a lead story or breaking news and assign sections and tags.

For a team, ask contributors to [register](http://127.0.0.1:3000/account) and save their recovery codes. New accounts start as readers. Verify identities before assigning staff roles in **Users**. Registration starts open. You can close it in **Settings**. Warkah does not send email or verify addresses.

| Guide                                       | Covers                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Writing and publishing](docs/editorial.md) | HTML, visual editing, uploads, autosave, conflicts, history, review and scheduling |
| [Accounts](docs/accounts.md)                | Owner access, roles, profiles, sessions and recovery                               |
| [Reading and discovery](docs/reading.md)    | Language, themes, search, author pages, translations, RSS and sitemap              |
| [Administration](docs/administration.md)    | Placement, media, discussion, moderation, view counts and activity                 |
| [Self-hosting](docs/self-hosting.md)        | Configuration, HTTPS, local or S3 storage, backups, restore and rollback           |
| [Release checklist](docs/releasing.md)      | Build, verify and package a release                                                |

## Develop locally

Use Node 24 and npm. Run `nvm use` first if you use nvm. Use a separate Compose project and database for development when your installation contains real stories. Stop the Compose web service before using its port for the dev server.

```sh
npm ci
sh scripts/setup.sh
docker compose up -d --wait db
npm run db:migrate
npm run dev
```

Without a database or `.env`, the editors’ letter still works. Local Node uses the ignored `uploads/` directory. For a development demo, `npm run db:seed` adds a published English article, a Malay draft and a scheduled example. Existing slugs are skipped. The scheduled example has no approved revision and stays private.

Drizzle schemas live in `server/db/`. After a schema change, run `npm run db:generate -- --name=describe_change`, review the SQL, run `npm run db:migrate` and commit the migration with its metadata.

## Verify changes

```sh
npm run check
npm run test:db
npx --no-install playwright install chromium webkit
npm run test:studio
```

`check` runs formatting, type checks, Vitest and a production build. The two integration commands create and drop disposable databases on the configured PostgreSQL server. Use a database role with creation rights. The studio suite runs the production build on loopback port 4377 with a temporary password and uploads. It includes Chromium and mobile WebKit coverage. Rebuild after code changes. For the database-free subset run `npm run test:e2e` without PostgreSQL variables in your shell.

Edit the [manual source](public/manual.html) and [its stylesheet](public/manual/guide.css) together. After installing Playwright Chromium, run `node scripts/build-manual.mjs` to check navigation, screen widths and page margins and regenerate the PDF. Use fictional content for screenshots. Commit the PDF with any changes to the manual.

Start with the [roadmap](ROADMAP.md). Keep each change reviewable and include tests and documentation. Use focused Conventional Commits with a `Changelog` trailer and no Jira prefix. Use your GitHub noreply identity. Keep credentials and uploaded media out of Git. Use Kencana from npm and register only the controls needed after mount. Its guide is at `node_modules/@kaikid/kencana/docs/usage.md`.

## License and credits

Warkah is available under the [MIT license](LICENSE). The npm package is marked private to prevent accidental registry publication. Production builds serve bundled client and font notices at `/third-party-notices.txt`.

The interface uses the published [Kencana](https://github.com/wafiuddin/kencana) package. The Rumi and Jawi masthead follows the [Dewan Bahasa dan Pustaka spelling](https://prpm.dbp.gov.my/Cari1?d=10456&keyword=warkah). The illustration in `public/river.svg` is original to Warkah.
