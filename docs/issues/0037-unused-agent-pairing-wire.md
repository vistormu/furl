# unused pairing frames remain in agent wire code and docs

status: done in d5ba6f8

the superseded pairing frames and constants are still present in `src/agent/wire.ts` and documented in `docs/agent-wire.md` after hosted bearer-token auth replaced pairing.

wanted:
- remove the dead pairing frames and constants from `src/agent/wire.ts` and update `docs/agent-wire.md` to match the live wire protocol.
