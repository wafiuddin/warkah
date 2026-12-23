# Self-hosting Warkah

Use the [quick start](../README.md#run-your-own-copy) in a directory containing the source. Docker builds from the lockfile and pulls public dependencies. No hosted Warkah service or external database account is required.

## Settings

Keep `.env` readable only by its owner. If you have an older `.env`, add any missing settings from `.env.example`. Exported shell variables override file values.

| Setting                              | Use                                                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `WARKAH_PORT`                        | Host web port, default 3000. The container listens on 3000.                                                            |
| `WARKAH_STUDIO_PASSWORD`             | Generated owner password. A missing value or fewer than 16 characters disables the studio. Use a long random password. |
| `PGHOST`, `PGPORT`                   | Host connection for local Node commands, normally 127.0.0.1 and 5433. Containers use `db` and 5432 internally.         |
| `PGUSER`, `PGDATABASE`, `PGPASSWORD` | Initial database user, database and password. Changing the file does not change an initialized PostgreSQL volume.      |
| `WARKAH_UPLOAD_DIR`                  | Optional storage path for a non-container Node server. Compose mounts the uploads volume at `/app/uploads`.            |

Run `docker compose up -d --wait` after editing settings. The web service uses an eight-hour, HTTP-only session cookie backed by one process. Restarting it signs everyone out. Rotate the owner password in `.env` and recreate the web service to revoke access. Do not share the password across a team.

## Network and operations

The default setup is for a single machine. For remote access, put an HTTPS reverse proxy on that host in front of the loopback web port. Forward the original `Host` including any nonstandard port and set `X-Forwarded-Proto` to `https`. Keep the original `Origin` header. Allow 5 MiB image requests with a content length. Disable shared caching of the studio, private API responses and media. Rate-limit sign-in at the proxy. Keep PostgreSQL off the public network. This early release has no multi-user permissions or distributed sessions.

```sh
docker compose ps -a
docker compose logs --tail 50 migrate web
docker compose stop
docker compose up -d --wait
```

The database and web containers should become healthy. The migration container exits with code 0 after applying pending migrations. The web health check reads `/api/articles`. If a port is occupied, change `WARKAH_PORT` or `PGPORT` in `.env`. For a disabled studio, check the password length and recreate the web container. A sign-in request rejected with 403 can indicate a proxy origin mismatch.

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

For a server running outside Compose, back up the configured upload directory alongside the database dump.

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

Check a published article, an uploaded photograph and a private draft. Restart the services and verify them again. Sign in with the password from the new installation.

## Upgrade, roll back or reset

Back up first and record the running Git revision. Check out the new revision, compare `.env.example` with your settings and run `docker compose up --build -d --wait`. Check service health and the studio before resuming edits. For rollback, restore the pre-upgrade backup into fresh volumes with the previous source revision. Keep the original volumes until the replacement is verified.

`docker compose down` removes the containers and keeps both volumes. **Only for a disposable installation**, `docker compose down --volumes` permanently deletes the database and all uploaded images. Run the quick start again to initialize empty storage.
