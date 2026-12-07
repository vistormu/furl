# homelab deploy

furl runs as one container behind tailscale and caddy. the image is published on `v*` tags.

## image

1. `just release vX.Y.Z` from a clean, pushed `main` tags it. github builds and pushes `ghcr.io/vistormu/furl:vX.Y.Z` and `:latest` (`.github/workflows/image.yml`).
2. the tag must equal the `package.json` version with a `v` prefix. the image reports the `package.json` version, not the tag.
3. the homelab pins the version tag, not `latest`.
4. the container runs as `65532:65532` and keeps its database in the `/data` volume.

## environment

| variable | value | meaning |
| --- | --- | --- |
| `FURL_DB` | `/data/furl.db` | database path (image default) |
| `FURL_DIST` | `/app/dist` | built web app (image default) |
| `HOST` | `0.0.0.0` | listen address (image default) |
| `PORT` | `3000` | listen port (image default) |
| `FURL_TRUST_PROXY` | `1` | rate limit `/mcp` by the last `X-Forwarded-For` address |
| `FURL_MCP_HTTPS` | `1` | tls ends in front of furl, silences the bearer token warning |

## run

1. mount a volume at `/data` and make it writable by `65532:65532`.
2. publish port 3000 to caddy only. tailscale is the access gate, furl has no login.
3. set `FURL_TRUST_PROXY=1` only when the trusted proxy owns ingress and appends the client address to `X-Forwarded-For`. otherwise clients can spoof it.
4. set `FURL_MCP_HTTPS=1` when caddy or tailscale terminates tls.
5. the proxy must send `X-Forwarded-Proto` and `X-Forwarded-Host` with the public scheme and host. same-origin checks on `POST /api/visitors` and `POST /api/sync` compare `Origin` with them, and only the first value of each counts.

## verify

1. health: `GET /healthz` returns 200 `ok`. the image `HEALTHCHECK` runs `bun /app/dist/server/index.js health`. point gatus at the same path.
2. version: `docker exec furl bun /app/dist/server/index.js --version` prints `furl X.Y.Z`. it must equal the pinned tag without the `v`. if not, roll back. locally, `bun server/index.ts --version`.

## upgrade

1. take a backup first: see [backup](backup.md).
2. pull the new tag and recreate the container with the same volume.
3. check `/healthz` and `--version`.
4. to roll back, run the previous tag. if the data is damaged, follow [restore](restore.md).
