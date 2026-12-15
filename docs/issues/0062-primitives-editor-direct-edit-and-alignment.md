# primitives editor uses an explicit edit button and has a misaligned layout

status: closed
category: change

the `primitives` editor in setup and workspace settings uses a per-row `edit` button and an explicit save step, unlike the rest of the app where edits apply directly. the primitives list height does not match the cube viewer height, and the input row is not aligned with the play button.

wanted:
- remove the per-row `edit` button so selecting a primitive populates the fields below and changing them edits the selected primitive directly, matching the app's no-save-button pattern (see [0061](0061-button-and-dropdown-ui-rules.md)).
- match the primitives list height to the cube viewer height and align the input row with the play button.
