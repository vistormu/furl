# restore

replace the live database with a backup made by [furl backup](backup.md).

1. stop the service: `docker stop furl`.
2. check the backup. `backup <backup> /tmp/check.db` exits 0, but opening any sqlite file adds missing furl tables, so also confirm the original already has them: `sqlite3 <backup> '.tables'` lists `meta`, `records`, `operations`, `visitors`, `agent_connections` and `workspaces`, and `select revision from meta` is the expected revision. without sqlite3, run `bun -e` with `bun:sqlite` on a readonly open of the original. do not restore a file that fails.
3. move the current files aside, never delete them: `furl.db`, `furl.db-wal` and `furl.db-shm` in the `/data` volume, for example into `/data/old-<date>/`.
4. copy the backup to `/data/furl.db`.
5. fix ownership: `chown 65532:65532 /data/furl.db`.
6. start the service: `docker start furl`.
7. verify: `GET /healthz` returns 200, `--version` prints the expected version, and `POST /api/sync` with JSON `{"since":0,"ops":[]}` returns the expected `rev`.

## notes

1. leaving an old `-wal` or `-shm` beside a restored file corrupts it. always move all three aside.
2. receipts come back with the backup, so a retry from a browser is not applied twice.
3. browsers resend only pending operations, and acknowledged ones may already be gone from their outboxes. saves acknowledged after the backup need separate recovery, for example from a newer backup.
4. a checkpoint ahead of the restored database triggers `reset: true` on the next sync. the browser replaces its confirmed sequences and workspaces with the restored live rows.
