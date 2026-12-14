# furl commands. Everything runs through bun.

dev_db := ".furl-dev/furl.db"
dev_port := "3001"

default:
    @just --list

# run the app locally: Vite plus a Bun sync server backed by a gitignored dev database
dev:
    #!/usr/bin/env bash
    set -euo pipefail
    mkdir -p .furl-dev
    FURL_DB={{dev_db}} PORT={{dev_port}} bun server/index.ts &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT INT TERM
    FURL_API=http://127.0.0.1:{{dev_port}} bun run dev

# start from scratch: wipe the dev database and, through ?reset=1, the browser's localStorage and IndexedDB
dev-clean:
    #!/usr/bin/env bash
    set -euo pipefail
    bun --eval "import {rmSync} from 'node:fs'; rmSync('.furl-dev', {recursive: true, force: true})"
    mkdir -p .furl-dev
    FURL_DB={{dev_db}} PORT={{dev_port}} bun server/index.ts &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT INT TERM
    FURL_API=http://127.0.0.1:{{dev_port}} bun run dev --open '/?reset=1'

# wipe the dev database only (stop `just dev` first)
wipe:
    bun --eval "import {rmSync} from 'node:fs'; rmSync('.furl-dev', {recursive: true, force: true})"

# the whole gate: Bend proofs, emit and tsc, unit tests, production builds, five-browser e2e
check:
    bun run check

# unit tests
test:
    bun test tests/unit

# strict typecheck (run `just check` once first to emit the Bend modules)
typecheck:
    bun node_modules/typescript/bin/tsc --noEmit

# production build of the app and the server
build:
    bun run build
    bun build server/index.ts --target=bun --outdir=dist/server

# serve the production build with the sync server on :3000
serve: build
    FURL_DIST=dist FURL_DB={{dev_db}} PORT=3000 bun dist/server/index.js

# install dependencies
install:
    bun install

# check, publish and pin a version. without a version, show the last release.
[positional-arguments]
release version="" *options:
    @bun scripts/release.ts "$@"

# scaffold release notes from done issues for the requested version
[positional-arguments]
release-notes version="":
    @bun scripts/release.ts --notes "$@"

# private agent sessions over stdio
mcp:
    bun src/mcp/server.ts
