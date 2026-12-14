# syntax=docker/dockerfile:1
# the image the homelab runs: bun + static PWA assets + SQLite sync server, as nonroot (65532).
# github builds and publishes it on a v* tag (.github/workflows/image.yml).
ARG BUN_VERSION=1.4.5
ARG BEND_VERSION=2.0.40

FROM oven/bun:${BUN_VERSION}-slim AS build
ARG BEND_VERSION
ARG TARGETARCH
WORKDIR /src

# Download Bend compiler for the build target arch (x64 or arm64) to emit src/generated/bend/.
RUN set -eu; \
    arch="${TARGETARCH:-amd64}"; \
    case "$arch" in \
      amd64) bend_arch="x64" ;; \
      arm64) bend_arch="arm64" ;; \
      *) echo "unsupported arch: $arch" >&2; exit 1 ;; \
    esac; \
    mkdir -p /tmp/bend; \
    bun -e "const r = await fetch('https://github.com/bendlang/bend/releases/download/v${BEND_VERSION}/bend-${BEND_VERSION}-linux-${bend_arch}.tar.gz'); if (!r.ok) throw new Error('download failed: ' + r.status); await Bun.write('/tmp/bend.tar.gz', r);" && \
    tar -xzf /tmp/bend.tar.gz -C /tmp/bend && \
    rm -f /tmp/bend.tar.gz

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY index.html tsconfig.json vite.config.ts ./
COPY bend ./bend
COPY docs/changelog/*.md ./docs/changelog/
COPY public ./public
COPY scripts/emit-bend.ts ./scripts/emit-bend.ts
COPY server ./server
COPY src ./src

RUN BEND_BIN=/tmp/bend/bend/bin/bend bun run scripts/emit-bend.ts && \
    bun run build && \
    bun build server/index.ts --target=bun --outdir=dist/server && \
    mkdir -p /out/data

FROM oven/bun:${BUN_VERSION}-slim
WORKDIR /app
COPY --from=build /src/dist /app/dist
# the db lives in /data: mount a volume there, writable by nonroot (65532)
COPY --from=build --chown=65532:65532 /out/data /data
ENV FURL_DIST=/app/dist FURL_DB=/data/furl.db HOST=0.0.0.0 PORT=3000
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["bun", "/app/dist/server/index.js", "health"]
USER 65532:65532
ENTRYPOINT ["bun", "/app/dist/server/index.js"]
CMD ["run"]
