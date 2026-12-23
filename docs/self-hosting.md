# Self-hosting Warkah

Start with the [quick start](../README.md#run-your-own-copy). The release archive contains source, a lockfile, a Dockerfile, Compose, migrations, documentation and the MIT license. Docker builds the two images locally. It needs network access on first build. No hosted Warkah service or separate database account is required.

## Settings

Run `sh scripts/setup.sh` once to generate a private `.env`. To configure manually, copy `.env.example` and set unique random passwords. Limit access with `chmod 600 .env`. Shell variables override the file. Do not share the file, a rendered Compose configuration or logs containing credentials.

| Setting                                                  | Use                                                                                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `WARKAH_PORT`                                            | Loopback web port on the host, default 3000. The container always listens on 3000.                                                                                                               |
| `WARKAH_SITE_URL`                                        | Public origin for canonical URLs, feeds, sharing and social previews. Compose defaults to the loopback origin with your web port. A standalone Node process defaults to `http://127.0.0.1:3000`. |
| `WARKAH_STUDIO_PASSWORD`                                 | Owner sign-in at `/studio`. Use at least 16 random characters. A missing or short value disables owner password sign-in. Registered members retain their roles.                                  |
| `PGHOST`, `PGPORT`                                       | Host connection for local Node commands, normally 127.0.0.1 and 5433. Containers use `db` and 5432 internally.                                                                                   |
| `PGUSER`, `PGDATABASE`, `PGPASSWORD`                     | Initial database user, database and password. Changing the file does not change an initialized database.                                                                                         |
| `WARKAH_UPLOAD_DIR`                                      | Optional local path for standalone Node. Compose uses the uploads volume at `/app/uploads`.                                                                                                      |
| `WARKAH_S3_BUCKET`                                       | Leave empty for local uploads. Set to a private bucket name to use object storage.                                                                                                               |
| `WARKAH_S3_ENDPOINT`, `WARKAH_S3_REGION`                 | Optional provider endpoint for path-style requests. The default region is `us-east-1`.                                                                                                           |
| `WARKAH_S3_ACCESS_KEY_ID`, `WARKAH_S3_SECRET_ACCESS_KEY` | Dedicated object storage credentials required when a bucket is configured.                                                                                                                       |
| `COMPOSE_PROJECT_NAME`                                   | Optional stable Compose project name. Changing this name changes the default volume names.                                                                                                       |

Run `docker compose up -d --wait` after editing settings. Signing in creates an eight-hour session stored in PostgreSQL. Sessions survive restarting the web process. Rotating the owner password and recreating the web container invalidates existing sessions. Give contributors [individual accounts](accounts.md).

## Network and operations

Both host ports bind to loopback. For remote access, put an HTTPS reverse proxy on that host, point it to the web port and set `WARKAH_SITE_URL` to the external origin, for example `https://news.example.org`. Serve the site at the root. Forward the original Host including any nonstandard port, set X-Forwarded-Proto to https and preserve Origin. Forward request lengths and permit uploads up to 5 MiB. Keep PostgreSQL on the private host.

Avoid shared caching of APIs, authenticated screens, images and pages personalized by language or theme cookies. Limit sign-in, registration and writes by client IP at the proxy. The [built-in request limits](accounts.md#sessions-and-request-limits) apply per process and use the directly connected IP, which can be shared by all visitors behind a proxy. Check **Settings** before accepting registrations. Email addresses are unverified and recovery uses a saved code.

```sh
docker compose ps -a
docker compose logs --tail 50 migrate web
curl -fsS http://127.0.0.1:3000/api/health
docker compose stop
docker compose up -d --wait
```

Expect healthy database and web containers and a migration container that exits with code 0. The health endpoint reports the application version and tests access to the latest schema. Database failures return 503. A standalone server without a database reports `disabled`. The Compose health check requires `ready`. Change the port in the curl command if needed.

If sign-in fails with 403, check proxy headers. For a 429, check traffic and the Retry-After header. If the owner cannot sign in, check password length and recreate the web container. A blank site after moving directories often means Compose selected a different project and empty volumes. Check `docker compose ls` and `docker volume ls` before changing data.

## Image storage

The default installation stores WebP files in the uploads volume. The application serves them through `/api/images/<id>`. Public access requires a live article referencing the image. Writers can use their own library uploads. Editors and administrators can manage all library uploads. An unused image remains in storage.

For object storage, provide the bucket, dedicated key pair, region and any custom endpoint in `.env`. Require private access, read and write permission under `uploads/`, and support for HeadObject and conditional PutObject with `If-None-Match: *`. Keep the bucket off the public web. When switching an existing installation, pause writes, copy each local `<id>.webp` to `uploads/<id>.webp` in the bucket, then recreate the web container and check public and private images. The switch does not copy files automatically.

To test a provider from a Node 24 checkout with dependencies installed, set `WARKAH_S3_TEST_BUCKET` to a **dedicated test bucket** and use test credentials with delete access. Run `npm run test:storage`. It writes a randomly named object, checks metadata and downloaded bytes and deletes the test object. The database and browser suites never use the configured production bucket.

## Back up both volumes

Pause editing and uploads during the backup. These commands create a new private directory. Copy it to separate storage along with the source version. Protect the backup as carefully as the live database because it includes drafts and private images.

```sh
umask 077
backup=".data/backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p .data
mkdir "$backup"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$backup/database.dump"
docker compose exec -T web tar -C /app/uploads -cf - . > "$backup/uploads.tar"
docker compose exec -T db pg_restore --list < "$backup/database.dump"
tar -tf "$backup/uploads.tar"
```

For standalone Node, back up the configured upload directory. For S3, back up the bucket's `uploads/` prefix separately at the same time. The local uploads archive excludes remote objects. Retain the backup off the host and rehearse restoration before relying on it.

## Restore to a fresh installation

Use the same source version, a fresh Compose project and empty volumes. Set `backup` to the directory holding the two trusted backup files. If the original installation is still running on this machine, choose different host ports in the new `.env` and a unique Compose project name. Stop if any step fails.

```sh
sh scripts/setup.sh
docker compose build
docker compose up -d --wait db
docker compose exec -T db sh -c 'pg_restore --exit-on-error --single-transaction --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$backup/database.dump"
docker compose run --rm --no-deps -T web tar -C /app/uploads -xf - < "$backup/uploads.tar"
docker compose up -d --wait
```

For S3, restore the matching object snapshot to an isolated bucket and configure it before the web service starts. Check a published article, an uploaded photograph and a private draft. Restart the services and verify them again. Sign in with the password from the new installation.

## Upgrade from 0.1.0

1. Pause authoring, note your current revision and project name from `docker compose ls`, and make a verified backup. Protect a separate copy of the original `.env`. Plan a brief maintenance window during migration.
2. Stop the old web service with `docker compose stop web`. Keep PostgreSQL and its volumes. Check out the new tag or extract the verified package in a new directory. When moving directories, copy the private `.env` and export `COMPOSE_PROJECT_NAME` with the original project name before starting Compose.
3. Compare the new `.env.example` with existing settings. Preserve database credentials and the owner password. Set the correct site origin. Leave the S3 bucket empty to preserve local storage.
4. Run `docker compose up --build -d --wait`. Compose runs the pending Drizzle migrations including `0002_publication_platform` and `0003_daily_views`. No seed command is needed.
5. Check `docker compose ps -a` and `/api/health`. Sign in again at `/studio`. Check an existing published story, a private draft and an image before resuming writes. Review registration in `/admin` immediately.

Old in-memory sessions end. The owner signs in with the existing password. Pre-upgrade stories are managed by editors and administrators. A baseline revision is created on their first editorial change. Existing uploaded URLs remain usable from the original storage, but legacy files have no library record. An old scheduled status alone cannot publish a story. Cancel the old schedule, then submit, approve and schedule the revision in the studio. View counts begin at zero.

## Roll back or reset

If an upgrade fails, keep the original volumes and inspect the migration logs. To roll back, stop the upgraded services, use the previous source revision and its configuration, then restore the pre-upgrade backup into **fresh volumes** under another project name. Restore the matching media snapshot. Check article visibility, images, owner access and health before switching traffic. Writes made after the backup require separate reconciliation. Avoid running old code against a newer schema.

`docker compose down` removes containers and keeps named volumes. **Only for a disposable installation**, `docker compose down --volumes` permanently deletes the local database and uploaded images. It leaves an external object store untouched.
