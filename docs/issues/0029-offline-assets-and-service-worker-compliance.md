# make offline assets, persistence and service worker comply with webapp laws

status: open

furl fetches google fonts externally, does not request persistent storage, and uses a service worker that activates mid-session without a dev-mode no-op worker, diverging from [0001_stack.md](/Users/vistor/piwa/hall/laws/webapps/0001_stack.md) and [0002_offline-and-sync.md](/Users/vistor/piwa/hall/laws/webapps/0002_offline-and-sync.md).

wanted:

- self-host `Arimo`, `Cousine` and `Gelasio` and remove the `fonts.googleapis.com` and `fonts.gstatic.com` links from `index.html`.
- call `navigator.storage.persist()` on startup.
- tie the service worker cache name to the build version and precache the full app shell, including self-hosted fonts and icons.
- install new service workers in the background and activate on next launch, removing mid-session `skipWaiting()` and `clients.claim()`.
- serve a dev-mode no-op service worker in vite dev that clears cached builds and unregisters.

exit gate: the app loads offline with self-hosted fonts and zero external network requests; dev mode clears cached builds and unregisters stale workers; builds, unit tests and offline e2e pass.

candidate: webapp laws compliance (milestone 2 of 4)
