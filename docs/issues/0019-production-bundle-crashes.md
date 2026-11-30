# the production server bundle crashes at startup

status: done locally (merged to main, unpushed)

found 2026-11-30 after merging [0018](0018-agent-hosted-mcp-endpoint.md): `bun build server/index.ts --target=bun` (as the Dockerfile does) produces a server that crashes at startup with `TypeError: undefined is not a constructor` in zod's `_custom`, called from the mcp sdk's `types.js` at load time. the published image would not start. `bun server/index.ts` from source works. marking `zod` and `@modelcontextprotocol/sdk` external starts the server but the runtime image copies no `node_modules`. importing zod first and `--minify` do not fix it. each of zod, the sdk types, the sdk server and the web-standard transport bundles and runs alone; the failure appears only in the full server graph, where the sdk's `types.js` evaluates `custom(...)` before zod's own classes are initialized.

also: `just dev` runs vite with a proxy for `/sync` and `/api` only, so `/agent/browser` (websocket) and `/mcp` never reach the bun server and live access does not work there.

## task

one codex writer, `codex/gpt-6.1-sol` medium, branch `furl-0019-fix`, from the commit that adds this issue. commits on the branch only (owner identity, no agent attribution, no push, no merge). no independent model review: the coach verifies by running the built artifact. writable: `Dockerfile`, `scripts/*`, `server/*`, `vite.config.ts`, `justfile`, `package.json`, `bun.lock`, new `tests/unit/bundle*.test.ts`, `docs/agent-api.md` (one run section), nothing else; do not change the mcp tool contract or any frozen contract file.

acceptance:

- find the cause (which module order or duplicate zod copy makes `custom` run too early) and fix it in the least invasive way; if the bundle cannot be fixed, change how the image runs the server (production `node_modules` copied into the runtime image, or running from source) and say why. keep the image small and nonroot as today.
- a test that builds the server exactly as the Dockerfile does, starts the built artifact with a temp database on a random port, and checks `/healthz` is 200 and `POST /mcp` with no token answers the typed `access_denied/bad_token` refusal. the test fails on the current bundle.
- `vite.config.ts` proxies `/agent/browser` (with websocket upgrade) and `/mcp` to the api target like `/sync`, keeping the origin rewrite rule; document in `justfile` or `docs/agent-api.md` that `just dev` now supports live access. a test or a short manual script proves the proxied websocket connects (the coach reruns it).
- the Dockerfile still builds in principle: if docker is not installed, run the same steps by hand in a temp directory and report what was and was not run.

gate: `bun test tests/unit`, strict tsc, plus the new bundle test.

time: progress at 10 minutes, hard stop at 30.

## outcome (2026-11-30)

merged on `main` (`4373a16`, `8ece7f5`). cause: `server/index.ts` loaded `./store` lazily with `require`, which deferred the shared zod initialization until after the mcp sdk's `types.js` called `custom()` at load time; the fix is a static import. vite now proxies `/agent/browser` (websocket, origin rewrite) and `/mcp`, so `just dev` supports live access. `tests/unit/bundle.test.ts` builds the server as the Dockerfile does, starts it, checks `/healthz` and the typed `bad_token` refusal on `/mcp`, and checks the proxied websocket through vite; it fails on the old import and passes while another vite dev server for the project is running (`--bypass-lock`, temporary cache). gate on `main`: 559 unit tests pass, strict tsc clean.

verified by the coach beyond the test: the real-stack flow (browser panel creates an observe and an edit connection, an sdk http client reads, is refused writes, writes, a wrong and a revoked token are refused, a restart of the bundled server keeps tokens valid) passes against the bundle built exactly as the Dockerfile builds it. not run: docker itself (not installed here), `bun run check`, the deployed home server and its reverse proxy.
