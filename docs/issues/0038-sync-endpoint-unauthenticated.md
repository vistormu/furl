# /api/sync is unauthenticated on a public server

status: open

`POST /api/sync` does not require authentication, so on a publicly reachable server anyone can read or write synced workspaces and sequences.

wanted:
- decide whether `/api/sync` stays trusted-network-only (homelab/tailnet) or requires authentication, and enforce the chosen boundary.
