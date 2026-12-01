import { createHash } from "node:crypto";

type Input = Record<string, unknown>;
export type Launch = {
  title: string;
  provider: string;
  initialPrompt: string;
  workspaceId: string;
  notifyOnFinish: true;
  settings: { modeId: "auto" | "acceptEdits" | "auto-review" | "plan"; thinkingOptionId: "low" | "medium"; systemPrompt?: string };
};
export type Plan = {
  coachId: string;
  workspaceId: string;
  cwd: string;
  coachQuotaId: string;
  assignments: { launch: Launch; quotaId: string }[];
};
export type Agent = {
  id: string; name: string; provider: string; thinking: string; status: string;
  workspaceId: string; labels: Record<string, string>;
};
export type Permission = { agentId: string; request: { id: string; name: string; input: Input } };
export type Quota = {
  id: string; sourceId: string; fetchedAt: string;
  report: { status: string; windows?: { id: string; remainingPct: number; resetsAt: string }[] };
};
type Slot = { requestId: string; approvedAt: number; agentId?: string; checkpoint?: boolean; finished?: boolean };
export type State = { planHash: string; startedAt: number; slots: (Slot | null)[]; stopped?: string; completed?: boolean };
export interface Adapter {
  now?(): number;
  agents(): Promise<Agent[]>;
  permissions(): Promise<Permission[]>;
  quotas(): Promise<Quota[]>;
  allow(agent: string, request: string): Promise<void>;
  deny(agent: string, request: string): Promise<void>;
  stop(agent: string): Promise<void>;
  checkpoint(agent: string): Promise<void>;
  save(state: State): Promise<void>;
  log(message: string): void;
}
const minute = 60_000;
export const limits = { reserve: 20, checkpoint: 10 * minute, hardStop: 30 * minute, fresh: minute, concurrent: 2 };

// Canonical comparison rejects additional launch options as well as altered prompts.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}
export function fingerprint(value: unknown): string {
  return createHash("sha256").update(canonical(value)).digest("hex");
}
export function validate(plan: Plan): void {
  if (!plan.coachId || !plan.workspaceId || !plan.cwd?.startsWith("/") || !plan.coachQuotaId || !Array.isArray(plan.assignments) || !plan.assignments.length) throw Error("invalid batch identity");
  const names = new Set<string>();
  for (const { launch, quotaId } of plan.assignments) {
    if (Object.keys(launch).some(k => !["title", "provider", "initialPrompt", "workspaceId", "notifyOnFinish", "settings"].includes(k)) || Object.keys(launch.settings ?? {}).some(k => !["modeId", "thinkingOptionId", "systemPrompt"].includes(k))) throw Error("unsupported launch option");
    if (!launch.title || names.has(launch.title) || !launch.initialPrompt || !quotaId || typeof launch.workspaceId !== "string" || !launch.workspaceId || launch.notifyOnFinish !== true || !["auto", "acceptEdits", "auto-review", "plan"].includes(launch.settings?.modeId) || !["low", "medium"].includes(launch.settings.thinkingOptionId) || (launch.settings.systemPrompt !== undefined && typeof launch.settings.systemPrompt !== "string") || !/^(claude|codex|antigravity)\/[a-z0-9.-]+$/.test(launch.provider) || /orchestrator/.test(launch.provider)) throw Error("invalid or duplicate assignment");
    names.add(launch.title);
  }
}
export function checkQuota(reports: Quota[], id: string, provider: string, now: number): void {
  const report = reports.find(r => r.id === id);
  const [source, model] = provider.split("/");
  if (!report || report.sourceId !== source || report.report.status !== "available") throw Error("quota unavailable or wrong account route");
  const fetched = Date.parse(report.fetchedAt);
  if (!Number.isFinite(fetched) || fetched > now + 5_000 || now - fetched > limits.fresh) throw Error("quota report stale");
  const prefix = source === "antigravity" ? (model.startsWith("gemini-") ? "gemini-" : "3p-") : "";
  const windows = (report.report.windows ?? []).filter(w => w.id.startsWith(prefix));
  const required = source === "antigravity" ? [`${prefix}weekly`, `${prefix}5h`] : ["five_hour", "weekly"];
  if (!required.every(id => windows.some(w => w.id === id))) throw Error("quota windows missing");
  for (const w of windows) {
    if (!Number.isFinite(w.remainingPct) || w.remainingPct <= limits.reserve || w.remainingPct > 100 || !Number.isFinite(Date.parse(w.resetsAt)) || Date.parse(w.resetsAt) <= now) throw Error("quota reserve reached or invalid window");
  }
}
export function newState(plan: Plan, now: number): State {
  validate(plan);
  return { planHash: fingerprint(plan), startedAt: now, slots: plan.assignments.map(() => null) };
}
const busy = (agent: Agent) => ["running", "initializing"].includes(agent.status);
const discovery = new Set(["mcp_paseo_list_profiles", "mcp_paseo_list_providers", "mcp_paseo_list_models", "mcp_paseo_inspect_provider"]);

export class Guard {
  constructor(readonly plan: Plan, readonly state: State, readonly io: Adapter, readonly timing = { checkpoint: limits.checkpoint, hardStop: limits.hardStop }) {
    validate(plan);
    if (!(timing.checkpoint > 0 && timing.checkpoint < timing.hardStop && timing.hardStop <= limits.hardStop && timing.checkpoint <= limits.checkpoint)) throw Error("invalid timing: limits may only be shortened");
    if (fingerprint(plan) !== state.planHash || state.slots.length !== plan.assignments.length) throw Error("plan changed: refusing resume");
  }
  private async halt(reason: string, agents: Agent[]): Promise<void> {
    this.state.stopped = reason;
    let saveFailed = false;
    try { await this.io.save(this.state); } catch { saveFailed = true; }
    // Cancel every known batch participant, including unexpected descendants.
    const ids = new Set([this.plan.coachId, ...agents.map(a => a.id)]);
    const results = await Promise.allSettled([...ids].map(id => this.io.stop(id)));
    this.io.log(`stopped: ${reason}`);
    if (results.some(r => r.status === "rejected")) throw Error("cancellation incomplete; inspect batch agents");
    if (saveFailed) throw Error("stop recorded only in memory; state write failed");
  }
  async tick(now: number): Promise<void> {
    if (this.state.completed) return;
    const all = await this.io.agents();
    const coach = all.find(a => a.id === this.plan.coachId);
    const family = new Set([this.plan.coachId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const a of all) if (family.has(a.labels?.["paseo.parent-agent-id"]) && !family.has(a.id)) { family.add(a.id); changed = true; }
    }
    const workers = all.filter(a => a.id !== this.plan.coachId && family.has(a.id));
    if (this.state.stopped) return this.halt(this.state.stopped, workers);
    try {
      if (!coach || coach.workspaceId !== this.plan.workspaceId) throw Error("coach missing or wrong workspace");
      if (/orchestrator/.test(coach.provider) || !["low", "medium"].includes(coach.thinking)) throw Error("coach settings outside conservative policy");
      if (now - this.state.startedAt >= Math.max(90_000, this.timing.hardStop * (this.plan.assignments.length + 1))) throw Error("batch time limit");
      if (this.state.slots.some(s => s && !s.finished && now - s.approvedAt >= this.timing.hardStop)) throw Error("assignment time limit");
      if (workers.filter(busy).length > limits.concurrent) throw Error("concurrency exceeded");
      for (const worker of workers) {
        const i = this.plan.assignments.findIndex(a => a.launch.title === worker.name);
        const slot = this.state.slots[i];
        const launch = this.plan.assignments[i]?.launch;
        if (!slot || !launch || worker.labels["paseo.parent-agent-id"] !== this.plan.coachId || worker.workspaceId !== launch.workspaceId || worker.provider !== launch.provider || worker.thinking !== launch.settings.thinkingOptionId || (slot.agentId && slot.agentId !== worker.id)) throw Error("unplanned worker");
        slot.agentId = worker.id;
        if (slot.finished && busy(worker)) throw Error("unplanned worker restart");
        if (now - slot.approvedAt >= this.timing.hardStop && !slot.finished) throw Error("assignment time limit");
        if (worker.status === "error" || worker.status === "closed") throw Error("worker failed");
        if (worker.status === "idle") slot.finished = true;
        if (!slot.finished && !slot.checkpoint && now - slot.approvedAt >= this.timing.checkpoint) {
          slot.checkpoint = true;
          await this.io.save(this.state);
          await this.io.checkpoint(worker.id);
          this.io.log(`checkpoint requested: ${worker.id}`);
        }
      }
      await this.io.save(this.state);
      if (this.state.slots.every(s => s?.finished) && coach.status === "idle") {
        this.state.completed = true;
        await this.io.save(this.state);
        this.io.log("complete: all planned workers and coach are idle");
        return;
      }
      const requests = await this.io.permissions();
      for (const p of requests) {
        if (!family.has(p.agentId)) continue;
        if (!p.request.input || typeof p.request.input !== "object") continue;
        const { toolSummary: _, ...input } = p.request.input;
        if (p.agentId !== this.plan.coachId) {
          if (/mcp_paseo_(create_agent|send_agent_prompt|create_schedule|create_heartbeat|update_agent)/.test(p.request.name)) await this.io.deny(p.agentId, p.request.id);
          continue;
        }
        if (discovery.has(p.request.name)) {
          const keys = Object.keys(input);
          const expected = p.request.name.endsWith("list_models") ? ["provider"] : p.request.name.endsWith("inspect_provider") ? ["provider", "cwd"] : [];
          if (keys.some(k => !expected.includes(k)) || (input.cwd && input.cwd !== this.plan.cwd)) continue;
          await this.io.allow(p.agentId, p.request.id);
          continue;
        }
        if (p.request.name !== "mcp_paseo_create_agent") continue;
        const i = this.plan.assignments.findIndex(a => fingerprint(a.launch) === fingerprint(input));
        if (i < 0 || this.state.slots[i]) {
          await this.io.deny(p.agentId, p.request.id);
          throw Error("unplanned or repeated launch");
        }
        if (this.state.slots.filter(s => s && !s.finished).length >= limits.concurrent) continue;
        const reports = await this.io.quotas();
        const decisionTime = this.io.now?.() ?? now;
        checkQuota(reports, this.plan.coachQuotaId, coach.provider, decisionTime);
        checkQuota(reports, this.plan.assignments[i].quotaId, this.plan.assignments[i].launch.provider, decisionTime);
        // Persist before approval. A failed or uncertain approval consumes the slot.
        this.state.slots[i] = { requestId: p.request.id, approvedAt: decisionTime };
        await this.io.save(this.state);
        await this.io.allow(p.agentId, p.request.id);
        this.io.log(`approved: ${this.plan.assignments[i].launch.title}`);
      }
    } catch (error) {
      await this.halt(error instanceof Error ? error.message : String(error), workers);
    }
  }
}
