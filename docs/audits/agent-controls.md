# agent orchestration controls

## permissions and quota inspection

inspected 2026-11-25 using the installed `paseo daemon status --json`, `paseo usage --json`, CLI help, and current provider/plugin documentation. the local desktop-managed daemon on `skorpion` is version 0.17.4. no configuration or installed plugins were changed.

`paseo usage --json` returns available account reports for Claude, Codex and Antigravity with remaining percentages and reset times. Antigravity reports separate Gemini and third-party model windows. both rolling and weekly windows must be checked for the applicable pool; model availability alone does not establish reserve capacity. these reports are snapshots, not token ceilings or guaranteed live updates. live percentages belong in refreshed reports, not durable policy docs.

[Antigravity permissions](https://antigravity.google/docs/permissions) documents exact `mcp(server/tool)` allow rules; unconfigured MCP calls still ask in auto mode. approval of a tool name cannot itself restrict the arguments or number of worker launches. broad approval of `create_agent` would not enforce a batch budget.

[Paseo lifecycle hooks](https://paseo.sh/docs/plugins/hooks.md) supports inspecting pending permissions, answering through the SDK and refusing agent creation through a waiting hook. [SDK agent waits](https://paseo.sh/docs/sdk/agents.md) do not cancel an agent on timeout. a runtime limit therefore needs an explicit cancellation path. a deterministic controller is a proposed implementation, not an installed or verified control.

inspected 2026-11-25 through paseo's `list_profiles`, `list_providers`, `list_models` and `inspect_provider`, and the exposed `create_agent` schema. no workers were launched and no model comparison was run.

Codex and Claude report available. on host `skorpion`, Antigravity model discovery succeeds after the owner refreshes the provider. it lists `gemini-4-neon` with low/medium/high/xhigh effort and `gemini-pro-orchestrator-neon` without exposed thinking options. no launch profiles are configured. no workers were launched during this control inspection; a subsequent [workflow exercise](agent-workflow.md) ran three sequential workers across Claude and Codex for implementation, independent review and fresh-context substitution. availability discovery alone does not prove execution, and the tiny exercise does not test worktree isolation, quota exhaustion, proof/browser verification or comparative model performance.

the exposed launch schema supports explicit provider/model and thinking effort, but exposes no hard token, spending or duration limit. provider inspection returned no optional features for Claude or Codex. these findings do not establish that provider-native or other orchestration interfaces lack additional controls.

Codex's returned model metadata describes `ultra` as maximum reasoning with automatic task delegation. Claude's model list includes Sonnet 5.5, Opus 5.5 and Haiku 5.5. Codex's list includes GPT-6.2 Sol/Astra, GPT-6.1 Terra/Sol and GPT-6 Luna. listed models are not individually execution-tested.

provider guidance is a starting point, not evidence of comparative performance on furl. [OpenAI model selection](https://developers.openai.com/api/docs/guides/model-selection) recommends comparing the same inputs and keeping the lightest adequate setting. [Claude model configuration](https://code.claude.com/docs/en/model-config) documents model and effort selection. [Antigravity plans](https://antigravity.google/docs/plans) explains that quota consumption depends on work performed and that automatic credit overages can be disabled.

## Neon and Orchestrator

[Antigravity's model documentation](https://antigravity.google/docs/models#orchestrator) describes Orchestrator as planner/executor handoffs within one conversation. its CLI pairs a Neon planner with Hydrogen execution; the app also offers configurable roles. verification failing twice can return control to the planner for replanning. the documentation does not specify a total handoff or spending cap for this mode. this inspection does not establish unbounded execution, nor verify controls beyond these pages.

[Antigravity plans](https://antigravity.google/docs/plans) describes a shared Gemini quota for paid Google AI Pro. Hydrogen therefore is not independent provider reserve capacity for Neon. Antigravity's documented pairing does not itself coordinate separate Claude Code and Codex subscriptions. using plain Neon as the cross-provider coach is a proposed fit judgment, not a measured efficiency result.
