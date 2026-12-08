# mixup analytics overlay is not drawn after a 45° m turn

status: done in 20558d5

`tests/e2e/mixup.ts` times out waiting for the analytics overlay to be drawn after applying a single 45° `m` turn on the mixup 3×3×3 puzzle.

how to see it:
- run `FURL_SKIP_BEND=1 FURL_E2E_SPECS=mixup FURL_E2E_BROWSERS=chromium bun run check` (fails across chromium, firefox, webkit, android-emulation, and iphone-emulation).

expected:
- the analytics overlay renders for valid shape-shifting turns and `tests/e2e/mixup.ts` passes across all browsers.
