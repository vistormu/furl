# agents cannot edit the owner's workspaces

status: planned

wanted: [increment 4 of the agent api](../decisions/0004-agent-api.md#implementation-increments). an agent paired with edit access writes sequences into an explicitly addressed live workspace, opens and deletes entries, drives playback and changes settings, through the same actions as the ui. builds on [0016](0016-agent-live-access-observe.md).

first, before any writer starts:

- contract change (new contract slot): make the relay return `access_denied/observe_grant` and `invalid_input/unsupported_in_v1` for write ops instead of closing with 4004; define write command schemas, receipts and `outcome_unknown` per the decision; decide how `physical_rotation` is reported when untracked; decide whether the grant secret persists across agent launches.
- confirm the broad e2e failures listed in 0016 against the commit before the merge, so they are not blamed on this work.

then: relay and bridge write paths in parallel on disjoint files, an independent review that checks concurrent user edits cause `revision_conflict`, lost replies retry once effectively, revocation ends access, and offline save status matches the equivalent ui action, then at most one correction and the integrated gate. the provider split stays balanced between codex writers and a Sonnet contract author and reviewer.
