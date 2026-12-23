# Warkah

A bilingual Malaysian publication and editorial studio, built with Nuxt 4, TypeScript and [Kencana](https://github.com/wafiuddin/kencana/releases/tag/v1.2.0).

**M1 is complete.** The starter renders a letter from the editors in English and Bahasa Melayu. The Kopi palette supports Suria and Purnama reading modes. The language and mode are saved in browser cookies and applied during server rendering. The letter is sample copy in `app/app.vue`. The public news feed, accounts and writing studio are still planned.

[Read the ten-milestone roadmap](ROADMAP.md) · [Continue M2](ROADMAP.md#m2--public-homepage-and-reading-experience)

## Run locally

Use Node 24 and npm. With nvm installed, run `nvm use` in this directory first.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The opening page requires no database, environment file or external account.

## Local PostgreSQL

Install Docker with Compose. On first use, copy `.env.example` to `.env` and set `PGPASSWORD` to a fresh local password. Keep `.env` private. The defaults connect to `PGHOST=127.0.0.1` on `PGPORT=5433`. Change `PGPORT` if it is busy. Compose uses `PGDATABASE`, `PGUSER` and `PGPASSWORD` to initialize the database on first startup. Editing these values later will not change an existing database.

```sh
docker compose up -d --wait db
docker compose ps db
npm run db:migrate
```

The migration command applies pending SQL files from `drizzle/`. It reads the same PostgreSQL settings as Compose. If you change `server/db/schema.ts`, run `npm run db:generate -- --name=describe_change`, review the SQL, apply it with `npm run db:migrate` and commit both the migration and its metadata.

For development, `npm run db:seed` inserts three sample stories and skips existing slugs. Only `first-crossing` is public. `di-tepi-sungai` is a draft and `after-the-rain` is scheduled a week ahead. A public story must have status `published` and a publication time at or before the server clock. Scheduling still requires an explicit state change.

Run `npm run test:db` with PostgreSQL running. It creates a disposable database, applies migrations twice, tests repeatable seeding and publication boundaries, then drops that test database. The Compose user has the necessary database creation rights. To check persistence, run `docker compose restart db`, wait for `docker compose up -d --wait db` and compare the output of this command before and after the restart.

```sh
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id, slug, status, publish_at FROM articles ORDER BY slug"'
```

Use `docker compose stop db` to stop PostgreSQL. The named volume survives stops, restarts and `docker compose down`. To back up the database to a new file in the ignored `.data` directory, run

```sh
mkdir -p .data
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > ".data/warkah-$(date +%Y%m%d-%H%M%S).dump"
```

**Reset only disposable local data.** `docker compose down --volumes` deletes the database. Run the startup commands again to create a fresh one.

## Check a change

```sh
npm run check
npx --no-install playwright install chromium
npm run test:e2e
```

The first command checks formatting and types, runs Vitest and builds the production server. Playwright starts that build on loopback port 4377. Rebuild after changes. GitHub Actions runs these checks on pull requests and pushes to `main`.

## Continue in a new session

Start with the first unchecked item in [M2](ROADMAP.md#m2--public-homepage-and-reading-experience). Document the commands, run the checks, update the roadmap and commit each completed change separately.

Keep the database client and queries on the server. Keep the app independent from the Kencana checkout. Install Kencana from npm and register only the controls used after the app mounts. See the [consumer guide](https://github.com/wafiuddin/kencana/blob/v1.2.0/docs/usage.md) in the installed package.

Use focused Conventional Commits with a `Changelog` trailer and no Jira ticket prefix. Follow the repository’s existing GitHub noreply author identity. Keep secrets and uploaded media out of source control. Public hosting is undecided.

## Design notes

The Rumi and Jawi masthead uses the [Dewan Bahasa dan Pustaka spelling of Warkah](https://prpm.dbp.gov.my/Cari1?d=10456&keyword=warkah). The illustration in `public/river.svg` is original to this project.
