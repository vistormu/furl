# apply many sequences in one mcp call for broad exploration

status: done in d5ba6f8

broad sequence exploration over mcp currently requires one round trip and one context entry per candidate sequence.

wanted:
- a server-side batch or search mcp tool that applies many sequences against a session or puzzle state and returns one compact summary per candidate.
