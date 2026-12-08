# offline e2e check fails on webkit and iphone emulation

status: done in 893aa63

`tests/e2e/offline.ts` fails an equality assertion at line 88 on `webkit` and `iphone-emulation`, while passing on `chromium`, `firefox`, and `android-emulation`.

how to see it:
- run `FURL_SKIP_BEND=1 FURL_E2E_SPECS=offline FURL_E2E_BROWSERS=webkit,iphone-emulation bun run check`.

expected:
- offline behavior matches across engines and `tests/e2e/offline.ts` passes on `webkit` and `iphone-emulation`.
