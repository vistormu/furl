# align server and homelab packaging with webapp laws

status: done locally, merged on `main` (`6f81d6a`), unpushed

outcome: routed HTTP endpoints through Hono (`hono@4.13.23`) on `Bun.serve` with raw-pathname matching and HEAD header preservation (`server/index.ts`), kept `/agent/browser` WebSocket relay, `/mcp`, CSRF checks, `/healthz`, `/sync/*`, `/api/visitors`, static files and SPA fallback intact, exposed `furl --version` from embedded `package.json` metadata (`furl 0.4.1`), added `docs/runbooks/{deploy,backup,restore}.md`, updated `docs/decisions/0001-web-stack.md` and `docs/storage.md`, and added `tests/unit/server.test.ts`. independently reviewed (`reviewer-codex`) and corrected in one round for encoded-path routing, HEAD `Content-Length`, removing `FURL_VERSION` runtime override, runbook precision, and forwarded-origin / raw-socket tests. verified on `main` with `tsc --noEmit`, 597/597 unit tests, client/server builds, and source/bundled `--version`.

furl's server and homelab docs diverge from [0001_stack.md](/Users/vistor/piwa/hall/laws/webapps/0001_stack.md) and [0004_homelab.md](/Users/vistor/piwa/hall/laws/webapps/0004_homelab.md).

wanted:

- route http endpoints through hono on `Bun.serve`, keeping the `/agent/browser` websocket relay, `/mcp`, same-origin csrf checks, `/healthz`, static files and spa fallback unchanged.
- expose `furl --version` from build or package metadata.
- add `docs/runbooks/` documenting homelab deploy, `furl backup` (`VACUUM INTO`) and database restore steps.

exit gate: `tsc --noEmit`, unit tests and client/server builds pass; `furl --version` and `/healthz` work; existing `/sync/*`, `/api/visitors`, `/mcp` and websocket relay behavior stays intact.

candidate: webapp laws compliance (milestone 1 of 4)
