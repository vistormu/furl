# bend toolchain experiment

measured 2026-11-25 on macos arm64 with bend 2.0.40 and bun 1.4.5. this is a compiler/interoperability experiment, not a complete puzzle engine or an app implementation.

## setup

chezmoi manages the machine's mise configuration. `/Users/vistor/piwa/hall/dotfiles/spec.md` permits project-local tool versions. the installed mise 2026.11.13 registry has no `bend`, `lean` or `elan` entries; this does not establish that custom backends are impossible.

no global tool was installed and no chezmoi or mise configuration changed. official bend and lean releases were unpacked in `/tmp`. bend's compiler creates a cache under `~/.bend`; `BEND_HOME` did not redirect that cache in this release. telemetry was disabled with `BEND_NO_TELEMETRY=1`.

bend archive: `https://github.com/bendlang/bend/releases/download/v2.0.40/bend-2.0.40-darwin-arm64.tar.gz`. its sha256 matched the official installer: `b2be003b041eb6cfc65326be18f79eb2e0bae2189be79a18c507e661b4b6900b`. the installer was inspected, not executed.

## fixture and results

[the fixture](../../research/bend/core.bend) rotates four slots forward or backward. [the laws](../../research/bend/LAWS.bend) require backward-after-forward to restore arbitrary slot contents and a concrete expected forward turn. the latter excludes an implementation where both operations do nothing. these slots omit piece orientation, other cycles and every full-puzzle requirement.

[the harness](../../research/bend/check.ts) checks the proofs, emits an es module, calls it from bun, checks expected movement and four-turn restoration, and compares 100 inputs with a separate typescript function. both intentionally broken variants fail with exit 1 and `SOME PROOFS FAIL`: a forward turn that does nothing, and both turns doing nothing. a deliberately incorrect javascript slot conversion is also detected by the integration assertion.

ordinary checking prints `ALL PROOFS CHECK` and `Use --verdict for mathematical validity.` it must not be reported as the stronger kernel verdict. the first attempt at that verdict failed because it requires lean 4.34.0, absent from the machine.

with lean 4.34.0 unpacked temporarily and its `bin` directory on `PATH`, `--verdict` also passed and printed `ALL PROOFS CHECK`. rerunning the harness with `BEND_VERDICT=1` passed, including rejection of both broken variants.

## reproduction

from the repository root, set `BEND_BIN` to an unpacked bend executable and run `bun run research/bend/check.ts`. emitted javascript and mutated fixtures remain in a temporary directory reported by the harness.

```sh
BEND_BIN=/tmp/furl-bend-2.0.40/bend/bin/bend bun run research/bend/check.ts
PATH=/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin:$PATH BEND_NO_TELEMETRY=1 /tmp/furl-bend-2.0.40/bend/bin/bend research/bend/PROOF.bend --verdict
PATH=/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin:$PATH BEND_VERDICT=1 BEND_BIN=/tmp/furl-bend-2.0.40/bend/bin/bend bun run research/bend/check.ts
```

## limits and next evidence

javascript emission and calls work for this small record interface. a separate typescript reference comparison remains an example-based test, not a proof of typescript. browser execution, browser interaction faults, full 3×3 moves and orientation, sequence expansion and performance remain untested. this experiment alone does not settle engine ownership or expansion limits.

## sources

- [bend installer](https://bend-lang.com/install.sh), inspected for the pinned release and checksum.
- [bend language guide](https://github.com/bendlang/bend/blob/main/guide/GUIDE.md); the guide packaged with 2.0.40 was read before writing the fixture.
- [lean 4.34.0 release](https://github.com/leanprover/lean4/releases/tag/v4.34.0), temporary toolchain for the stronger kernel check.
