# restore

replace the live database with a backup made by [furl backup](backup.md).

1. stop the service: `docker stop furl`.
2. check the backup. `backup <backup> /tmp/check.db` exits 0, but opening any sqlite file adds missing furl tables, so also confirm the original already has them: `sqlite3 <backup> '.tables'` lists `meta`, `records`, `operations`, `visitors`, `agent_connections` and `workspaces`, and `select revision from meta` is the expected revision. without sqlite3, run `bun -e` with `bun:sqlite` on a readonly open of the original. do not restore a file that fails.
3. note the live epoch for step 7: `sqlite3 /data/furl.db 'select epoch from meta'`, or a readonly `bun:sqlite` open. then move the current files aside, never delete them: `furl.db`, `furl.db-wal` and `furl.db-shm` in the `/data` volume, for example into `/data/old-<date>/`.
4. install the backup as `/data/furl.db` with a new database epoch, using the stopped container's volume: `docker run --rm --user 65532:65532 --volumes-from furl "$(docker inspect -f '{{.Config.Image}}' furl)" bun /app/dist/server/index.js restore <backup> /data/furl.db`. it verifies the backup, copies it with `VACUUM INTO`, rotates `meta.epoch` and refuses an existing destination. locally: `bun server/index.ts restore <backup> <dest>`. a plain file copy keeps the old epoch, so a client that synced after the backup was made and was then passed by new writes would keep stale rows.
5. check ownership: `/data/furl.db` belongs to `65532:65532`. run `chown 65532:65532 /data/furl.db` if not.
6. start the service: `docker start furl`.
7. verify: `GET /healthz` returns 200, `--version` prints the expected version, and `POST /api/sync` with JSON `{"since":0,"ops":[]}` returns the expected `rev` and a new `epoch`.
8. verify the epoch rotated: send `{"since":<rev>,"epoch":"<epoch noted in step 3>","ops":[]}` with `<rev>` the `rev` from step 7 (a positive checkpoint, the restored server has reached it). the response must have `reset: true`, the new `epoch` and every live row in `changes`. an old-epoch checkpoint that does not reset means the restore kept the old epoch: stop and redo it with `furl restore`.

## notes

1. leaving an old `-wal` or `-shm` beside a restored file corrupts it. always move all three aside.
2. receipts come back with the backup, so a retry from a browser is not applied twice.
3. browsers resend only pending operations, and acknowledged ones may already be gone from their outboxes. saves acknowledged after the backup need separate recovery, for example from a newer backup.
4. a checkpoint ahead of the restored database, or from another epoch, triggers `reset: true` on the next sync, even after new writes pass the old checkpoint. the browser replaces its confirmed sequences and workspaces with the restored live rows.
