# mobile reset button is below minimum tap target size

status: done in 893aa63

on mobile viewports (android and iphone emulation), the Reset button measures `18.875×28` px, below the minimum tappable target size checked by `tests/e2e/a11y.ts`.

how to see it:
- run `FURL_SKIP_BEND=1 FURL_E2E_SPECS=a11y FURL_E2E_BROWSERS=android-emulation,iphone-emulation bun run check`.

expected:
- the Reset button meets the minimum mobile tap target size without breaking layout, and `tests/e2e/a11y.ts` passes on both mobile emulations.
