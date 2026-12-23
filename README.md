# Warkah

A bilingual Malaysian publication and editorial studio, built with Nuxt 4, TypeScript and [Kencana](https://github.com/wafiuddin/kencana/releases/tag/v1.2.0).

**M1 is in progress.** The starter renders a letter from the editors in English and Bahasa Melayu. The Kopi palette supports Suria and Purnama reading modes. The language and mode are saved in browser cookies and applied during server rendering. The letter is sample copy in `app/app.vue`. The database, public news feed, accounts and writing studio are still planned.

[Read the ten-milestone roadmap](ROADMAP.md) · [Continue M1](ROADMAP.md#m1--repository-architecture-database-and-branding)

## Run locally

Use Node 24 and npm. With nvm installed, run `nvm use` in this directory first.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The opening page requires no database, environment file or external account.

## Check a change

```sh
npm run check
npx --no-install playwright install chromium
npm run test:e2e
```

The first command checks formatting and types, runs Vitest and builds the production server. Playwright starts that build on loopback port 4377. Rebuild after changes. GitHub Actions runs these checks on pull requests and pushes to `main`.

## Continue in a new session

Open this repository as the workspace. Start with the first unchecked item in [M1](ROADMAP.md#m1--repository-architecture-database-and-branding). You can paste the following prompt to resume work.

> Read README.md and ROADMAP.md. Continue M1 by adding local PostgreSQL with Docker Compose and Drizzle migrations. Seed one published, one draft and one scheduled article. Test that the public query returns only articles eligible at the supplied time, including the publication boundary. Verify persistence after a restart. Document the commands, run the checks, update the roadmap and commit each completed change separately.

Keep the database client and queries on the server. Keep the app independent from the Kencana checkout. Install Kencana from npm and register only the controls used after the app mounts. See the [consumer guide](https://github.com/wafiuddin/kencana/blob/v1.2.0/docs/usage.md) in the installed package.

Use focused Conventional Commits with a `Changelog` trailer and no Jira ticket prefix. Follow the repository’s existing GitHub noreply author identity. Keep secrets and uploaded media out of source control. Public hosting is undecided.

## Design notes

The Rumi and Jawi masthead uses the [Dewan Bahasa dan Pustaka spelling of Warkah](https://prpm.dbp.gov.my/Cari1?d=10456&keyword=warkah). The illustration in `public/river.svg` is original to this project.
