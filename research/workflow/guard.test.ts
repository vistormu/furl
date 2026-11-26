import { expect, test } from "bun:test";
import { checkQuota, Guard, limits, newState, type Adapter, type Agent, type Permission, type Plan, type Quota } from "./guard";

const now = Date.parse("2026-11-25T22:00:00Z");
const launch = { title: "bounded fix", provider: "codex/gpt-6.1-sol", initialPrompt: "fix the fixture only; do not delegate", workspaceId: "w", notifyOnFinish: true as const, settings: { modeId: "auto" as const, thinkingOptionId: "medium" as const } };
const plan: Plan = { coachId: "coach", workspaceId: "w", cwd: "/furl", coachQuotaId: "google", assignments: [{ launch, quotaId: "openai" }] };
const quota = (id: string, sourceId: string, windows: string[]): Quota => ({ id, sourceId, fetchedAt: new Date(now).toISOString(), report: { status: "available", windows: windows.map(id => ({ id, remainingPct: 80, resetsAt: new Date(now + 86_400_000).toISOString() })) } });
function setup() {
  const state = newState(plan, now);
  const calls: string[] = [];
  const agents: Agent[] = [{ id: "coach", name: "coach", provider: "antigravity/gemini-4-neon", thinking: "medium", status: "running", workspaceId: "w", labels: {} }];
  const requests: Permission[] = [{ agentId: "coach", request: { id: "p1", name: "mcp_paseo_create_agent", input: structuredClone(launch) } }];
  const reports = [quota("google", "antigravity", ["gemini-weekly", "gemini-5h", "3p-weekly", "3p-5h"]), quota("openai", "codex", ["weekly", "five_hour"])];
  const io: Adapter = {
    agents: async () => agents, permissions: async () => requests, quotas: async () => reports,
    allow: async (a, r) => { calls.push(`allow:${a}:${r}`); }, deny: async a => { calls.push(`deny:${a}`); },
    stop: async a => { calls.push(`stop:${a}`); }, checkpoint: async a => { calls.push(`checkpoint:${a}`); },
    save: async () => { calls.push("save"); }, log: m => { calls.push(m); },
  };
  return { state, calls, agents, requests, reports, io, guard: new Guard(plan, state, io) };
}
const worker = (): Agent => ({ id: "worker", name: launch.title, provider: launch.provider, thinking: "medium", status: "running", workspaceId: "w", labels: { "paseo.parent-agent-id": "coach" } });

test("exact approved request consumes slot durably before permission", async () => {
  const s = setup(); await s.guard.tick(now);
  expect(s.calls.indexOf("save")).toBeLessThan(s.calls.indexOf("allow:coach:p1"));
  expect(s.state.slots[0]?.requestId).toBe("p1");
});
test("changed prompt or extra launch option is rejected and batch cancelled", async () => {
  for (const change of [{ initialPrompt: "do other work" }, { background: true }, { notifyOnFinish: false }, { workspaceId: "elsewhere" }]) {
    const s = setup(); Object.assign(s.requests[0].request.input, change); await s.guard.tick(now);
    expect(s.calls).toContain("deny:coach"); expect(s.calls).toContain("stop:coach");
    expect(s.calls.some(c => c.startsWith("allow:"))).toBe(false);
  }
});
test("reserve boundary, stale, missing and erroneous reports block launches", async () => {
  for (const bad of ["reserve", "stale", "missing", "error"]) {
    const s = setup(); const q = s.reports[1];
    if (bad === "reserve") q.report.windows![0].remainingPct = 20;
    if (bad === "stale") q.fetchedAt = new Date(now - 60_001).toISOString();
    if (bad === "missing") q.report.windows = [];
    if (bad === "error") q.report.status = "error";
    await s.guard.tick(now); expect(s.state.stopped).toBeDefined();
    expect(s.calls.some(c => c.startsWith("allow:"))).toBe(false);
  }
});
test("Antigravity Gemini and third-party pools are checked separately", () => {
  const q = quota("g", "antigravity", ["gemini-weekly", "gemini-5h", "3p-weekly", "3p-5h"]);
  q.report.windows![0].remainingPct = 0;
  expect(() => checkQuota([q], "g", "antigravity/claude-opus-5-5", now)).not.toThrow();
  expect(() => checkQuota([q], "g", "antigravity/gemini-4-neon", now)).toThrow();
});
test("worker delegation denied while unrelated agents remain untouched", async () => {
  const s = setup(); s.state.slots[0] = { requestId: "p1", approvedAt: now }; s.agents.push(worker());
  s.requests.splice(0, 1, { agentId: "worker", request: { id: "p2", name: "mcp_paseo_create_agent", input: launch } }, { agentId: "other", request: { id: "p3", name: "mcp_paseo_create_agent", input: launch } });
  await s.guard.tick(now); expect(s.calls).toContain("deny:worker"); expect(s.calls.some(c => c.includes(":other"))).toBe(false);
});
test("checkpoint once at ten minutes and cancellation at thirty", async () => {
  const s = setup(); s.state.slots[0] = { requestId: "p1", approvedAt: now }; s.agents.push(worker()); s.requests.length = 0;
  await s.guard.tick(now + limits.checkpoint); await s.guard.tick(now + limits.checkpoint + 1);
  expect(s.calls.filter(c => c === "checkpoint:worker")).toHaveLength(1);
  await s.guard.tick(now + limits.hardStop);
  expect(s.calls).toContain("stop:worker"); expect(s.calls).toContain("stop:coach");
});
test("resume preserves spent slots and rejects changed plan", async () => {
  const s = setup(); await s.guard.tick(now);
  const resumed = new Guard(plan, structuredClone(s.state), s.io); await resumed.tick(now + 1);
  expect(s.calls.filter(c => c === "allow:coach:p1")).toHaveLength(1);
  expect(() => new Guard({ ...plan, coachId: "new" }, s.state, s.io)).toThrow("plan changed");
});
test("approval failure consumes slot and cancels without retry", async () => {
  const s = setup(); s.io.allow = async () => { throw Error("uncertain response"); };
  await s.guard.tick(now); expect(s.state.slots[0]).not.toBeNull(); expect(s.state.stopped).toBe("uncertain response");
});
test("unexpected descendant and restarted worker stop the batch", async () => {
  const s = setup(); s.agents.push(worker()); await s.guard.tick(now); expect(s.state.stopped).toBe("unplanned worker");
  const t = setup(); t.state.slots[0] = { requestId: "p1", approvedAt: now, agentId: "worker", finished: true }; t.agents.push(worker());
  await t.guard.tick(now); expect(t.state.stopped).toBe("unplanned worker restart");
});
test("completion requires workers and coach to finish", async () => {
  const s = setup(); s.state.slots[0] = { requestId: "p1", approvedAt: now }; const w = worker(); w.status = "idle"; s.agents.push(w); s.requests.length = 0;
  await s.guard.tick(now); expect(s.state.completed).toBeUndefined(); s.agents[0].status = "idle";
  await s.guard.tick(now + 1); expect(s.state.completed).toBe(true);
});

test("launch that never produces a worker still times out", async () => {
  const s = setup(); s.state.slots[0] = { requestId: "p1", approvedAt: now }; s.requests.length = 0;
  await s.guard.tick(now + limits.hardStop); expect(s.state.stopped).toBe("assignment time limit");
});
test("journal failure cannot prevent cancellation", async () => {
  const s = setup(); s.agents.push(worker()); s.io.save = async () => { throw Error("disk full"); };
  await expect(s.guard.tick(now)).rejects.toThrow("state write failed");
  expect(s.calls).toContain("stop:coach"); expect(s.calls).toContain("stop:worker");
});
test("cancellation failure is visible", async () => {
  const s = setup(); s.agents.push(worker()); s.io.stop = async () => { throw Error("daemon unreachable"); };
  await expect(s.guard.tick(now)).rejects.toThrow("cancellation incomplete");
});
test("quota route, invalid percentages, expired windows and missing weekly window fail closed", () => {
  for (const bad of ["route", "nan", "expired", "weekly"]) {
    const q = quota("q", "codex", ["weekly", "five_hour"]);
    if (bad === "route") q.sourceId = "claude";
    if (bad === "nan") q.report.windows![0].remainingPct = NaN;
    if (bad === "expired") q.report.windows![0].resetsAt = new Date(now).toISOString();
    if (bad === "weekly") q.report.windows = q.report.windows!.filter(w => w.id !== "weekly");
    expect(() => checkQuota([q], "q", "codex/gpt-6.1-sol", now)).toThrow();
  }
});
test("third launch waits until one of two reserved slots finishes", async () => {
  const s = setup();
  const p: Plan = { ...plan, assignments: ["one", "two", "three"].map(title => ({ launch: { ...launch, title }, quotaId: "openai" })) };
  const state = newState(p, now); const guard = new Guard(p, state, s.io);
  s.requests.splice(0, 1, ...p.assignments.map((a, i) => ({ agentId: "coach", request: { id: `p${i}`, name: "mcp_paseo_create_agent", input: a.launch } })));
  await guard.tick(now);
  expect(state.slots.filter(Boolean)).toHaveLength(2);
  expect(s.calls.filter(c => c.startsWith("allow:"))).toHaveLength(2);
});

test("coach reserve also blocks worker launch", async () => {
  const s = setup(); s.reports[0].report.windows![0].remainingPct = 20;
  await s.guard.tick(now); expect(s.state.stopped).toContain("reserve");
  expect(s.calls.some(c => c.startsWith("allow:"))).toBe(false);
});
test("only named discovery tools are approved; unrelated permissions stay pending", async () => {
  const s = setup(); s.requests.splice(0, 1, { agentId: "coach", request: { id: "read", name: "mcp_paseo_list_profiles", input: {} } }, { agentId: "coach", request: { id: "shell", name: "run_command", input: { command: "anything" } } });
  await s.guard.tick(now); expect(s.calls).toContain("allow:coach:read");
  expect(s.calls).not.toContain("allow:coach:shell"); expect(s.calls).not.toContain("deny:coach");
});

test("smoke timings may shorten but never relax normal limits", async () => {
  const s = setup();
  expect(() => new Guard(plan, s.state, s.io, { checkpoint: 1, hardStop: limits.hardStop + 1 })).toThrow();
  expect(() => new Guard(plan, s.state, s.io, { checkpoint: 20, hardStop: 10 })).toThrow();
  const guard = new Guard(plan, s.state, s.io, { checkpoint: 10_000, hardStop: 20_000 });
  s.state.slots[0] = { requestId: "p1", approvedAt: now }; s.agents.push(worker()); s.requests.length = 0;
  await guard.tick(now + 10_000); expect(s.calls).toContain("checkpoint:worker");
  await guard.tick(now + 20_000); expect(s.calls).toContain("stop:worker");
});
test("unexpected grandchildren are stopped, including before slot binding", async () => {
  const s = setup(); const child = worker(); s.agents.push(child, { ...child, id: "grandchild", labels: { "paseo.parent-agent-id": child.id } });
  await s.guard.tick(now); expect(s.calls).toContain("stop:grandchild");
});
test("an uncertain quota refresh cancels without spending a launch slot", async () => {
  const s = setup(); s.io.quotas = async () => { throw Error("quota service offline"); };
  await s.guard.tick(now); expect(s.state.slots[0]).toBeNull(); expect(s.state.stopped).toBe("quota service offline");
});
test("a stopped batch never resumes approvals", async () => {
  const s = setup(); s.state.stopped = "owner stopped batch";
  await s.guard.tick(now); expect(s.calls).toContain("stop:coach"); expect(s.calls.some(c => c.startsWith("allow:"))).toBe(false);
});

test("exactly planned worker workspace may differ from the coach workspace", async () => {
  const s = setup();
  const p = { ...plan, assignments: [{ ...plan.assignments[0], launch: { ...launch, workspaceId: "isolated-task" } }] };
  const state = newState(p, now); const guard = new Guard(p, state, s.io);
  s.requests[0].request.input = structuredClone(p.assignments[0].launch);
  await guard.tick(now); expect(s.calls).toContain("allow:coach:p1");
  s.requests.length = 0; s.agents.push({ ...worker(), workspaceId: "isolated-task" });
  await guard.tick(now + 1); expect(state.slots[0]?.agentId).toBe("worker"); expect(state.stopped).toBeUndefined();
});
