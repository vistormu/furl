# backup

`furl backup` copies the database with sqlite `VACUUM INTO`. it is safe while the service runs, because it reads a consistent snapshot of the wal database.

1. it refuses to overwrite an existing file, so pick a new name each time.
2. it creates the destination folder, then checks the copy with `PRAGMA integrity_check` and a full load.
3. verification runs after the file is written. on exit code 1 a destination may exist and be unverified: remove it from the backup rotation and retry with a fresh filename.
4. it needs no sqlite tools outside the container.

## commands

container, writing into the `/data` volume:

`docker exec furl bun /app/dist/server/index.js backup /data/backups/furl-$(date +%F).db`

with one argument the source is `FURL_DB`. with two, the first is the source: `furl backup <source> <dest>`.

local, from a checkout:

`FURL_DB=.furl-dev/furl.db bun server/index.ts backup furl-copy.db`

`bun run server/backup.ts <source> <dest>` does the same without the cli.

## notes

1. a backup covers records, tombstones, receipts, workspaces and the visitor count. device drafts and unsynced saves stay in browsers.
2. copy backups off the volume with the nightly job. keeping or pruning them is that job's concern.
3. exit code 1 and a message on stderr mean the backup failed or the destination exists.
