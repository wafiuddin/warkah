# Release checklist

Use this checklist for a versioned self-hosting release. Keep the repository’s existing visibility. A release makes the package available to people with repository access. Hosting a public website is a separate operation.

## Prepare and verify

1. Review outstanding issues, migrations and changes to the configuration template. Update the README, operator guide and `docs/releases/vX.Y.Z.md` with installation, upgrade, limitations and rollback information.
2. Set the version with `npm version X.Y.Z --no-git-tag-version --ignore-scripts` on Node 24. Review both package files. Commit the release changes and verify a clean worktree.
3. Run the following in a development checkout with a dedicated Compose project. Do not point tests at a production database.

```sh
npm ci
npm audit
sh scripts/setup.sh
docker compose config --quiet
docker compose up -d --wait db
npm run db:generate
npm run check
npm run test:db
npx --no-install playwright install chromium webkit
npm run test:e2e
npm run test:studio
```

Check for unexpected migrations. The database-free run skips database-dependent cases. The full run must pass including mobile WebKit, moderation, visibility, scheduling across restarts and [delivery budgets](reading.md#production-budgets). See [image storage](self-hosting.md#image-storage) for the optional object-store test.

## Package and rehearse

1. Push the release commit. Verify the remote SHA and GitHub Actions result for that SHA.
2. Run `sh scripts/package-release.sh` from a clean checkout. It archives committed source from HEAD into `.data/warkah-X.Y.Z.tar.gz` and writes the corresponding `.sha256` file. Check the checksum and inspect the archive. Include the license, source, setup script, migrations, documentation, Dockerfile and Compose file. Exclude credentials, uploads, backups and local configuration.
3. Extract into an empty directory. Set a distinct `COMPOSE_PROJECT_NAME`, `WARKAH_PORT` and `PGPORT`. Follow the README from scratch. Confirm the version and database status at `/api/health`.
4. In another disposable project, [restore a trusted backup](self-hosting.md#restore-to-a-fresh-installation) taken from the prior version, then run the upgrade. Verify an existing public story, private draft and the schedule state.
5. In the disposable installation, register and recover a reader account. Sign in as owner. Upload a photo, save an illustrated draft, verify guest privacy, publish and check the public article, image, RSS and sitemap. Recreate the containers with `docker compose up -d --force-recreate --wait` and verify persistence. Check desktop and phone layouts.
6. Back up the selected installation, preserving both volumes. Follow the upgrade guide and confirm health, visibility and owner access. Retain rollback materials. Clean up only the disposable projects.

## Publish and confirm

Create a version tag on the verified commit and publish a GitHub release using its release notes. Attach the source archive and SHA-256 file. Verify the remote tag resolves to the commit, repository visibility is unchanged, the release is available and downloaded bytes match the checksum. Record the deployed version, verification results, exceptions and backup location privately. Keep installation-specific data out of the release artifacts.
