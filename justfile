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

# tags main and pushes the tag; github tests it and publishes
# ghcr.io/vistormu/furl:<version> (.github/workflows/image.yml), which the
# homelab pins. with no version, it says the last one.
# publish a version on github: just release vX.Y.Z
release version="":
    #!/usr/bin/env bash
    set -euo pipefail
    v="{{version}}"
    last=$(git describe --tags --abbrev=0 --match 'v*' 2>/dev/null || echo none)
    [ -n "$v" ] || { echo "last release: $last. release one with: just release vX.Y.Z"; exit 0; }
    [[ "$v" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "a version is vX.Y.Z, like v0.1.0 (got $v)"; exit 1; }
    [ "$(git branch --show-current)" = main ] || { echo "release from main"; exit 1; }
    [ -z "$(git status --porcelain)" ] || { echo "the tree has changes: commit them first"; exit 1; }
    git fetch -q origin main --tags
    [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "main is not on github: git push first"; exit 1; }
    ! git rev-parse -q --verify "refs/tags/$v" >/dev/null || { echo "$v exists (last release: $last)"; exit 1; }
    just typecheck
    just test
    just build
    git tag -a "$v" -m "furl $v"
    git push origin "$v"
    echo "$v is on its way: https://github.com/vistormu/furl/actions"
    echo "then: ghcr.io/vistormu/furl:$v"

# private agent sessions over stdio
mcp:
    bun src/mcp/server.ts
