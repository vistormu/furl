import { open, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createPaseoClient } from "@getpaseo/client";
import { Guard, newState, validate, type Adapter, type Agent, type Permission, type Plan, type Quota, type State } from "./guard";

// Pass argv directly; prompts and request IDs never pass through a shell.
async function paseo<T>(args: string[]): Promise<T> {
  const proc = Bun.spawn(["paseo", ...args, "--json"], { stdout: "pipe", stderr: "pipe", cwd: project });
  const timer = setTimeout(() => proc.kill(), 25_000);
  try {
    const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    if (code !== 0) throw Error(`paseo ${args[0]} failed (${code}): ${err.slice(0, 300)}`);
    return JSON.parse(out) as T;
  } finally { clearTimeout(timer); }
}
const project = resolve(import.meta.dir, "../..");
const args = process.argv.slice(2);
const planPath = args[0];
if (!planPath || args.some((v, i) => i > 0 && !["--run", "--resume", "--smoke"].includes(v))) {
  console.error("usage: bun run research/workflow/guard-cli.ts plan.json [--run [--resume] [--smoke]]");
  process.exit(1);
}
const plan = JSON.parse(await readFile(resolve(planPath), "utf8")) as Plan;
validate(plan);
if (plan.cwd !== project) throw Error("guard is scoped to this furl checkout");
if (!args.includes("--run")) {
  console.log(JSON.stringify({ mode: "validate only; no Paseo calls", coachId: plan.coachId, assignments: plan.assignments.map(a => ({ title: a.launch.title, route: a.launch.provider })), reservePct: 20, checkpointMinutes: 10, hardStopMinutes: 30 }, null, 2));
  process.exit(0);
}
const statePath = resolve(dirname(resolve(planPath)), `${plan.coachId}.guard-state.json`);
const lockPath = `${statePath}.lock`;
const lock = await open(lockPath, "wx"); // An existing lock requires investigation, never takeover.
await lock.writeFile(String(process.pid));
let state: State | undefined;
let known: string[] = [plan.coachId];
let abort = false;
const client = createPaseoClient({ url: "ws://127.0.0.1:6767/ws", connectTimeoutMs: 5_000, reconnect: { enabled: false } });
const signal = () => { abort = true; };
process.on("SIGINT", signal);
process.on("SIGTERM", signal);
try {
  if (args.includes("--resume")) state = JSON.parse(await readFile(statePath, "utf8")) as State;
  else {
    const handle = await open(statePath, "wx");
    state = newState(plan, Date.now());
    await handle.writeFile(JSON.stringify(state));
    await handle.close();
  }
  const io: Adapter = {
    now: Date.now,
    agents: async () => paseo<Agent[]>(["ls", "--all", "--global"]),
    permissions: async () => {
      const requests: Permission[] = [];
      for (const id of known) {
        const agent = client.agents.ref(id);
        await agent.refresh();
        for (const request of agent.pendingPermissions ?? []) {
          if (request.input && typeof request.input === "object" && !Array.isArray(request.input)) requests.push({ agentId: id, request: { id: request.id, name: request.name, input: request.input as Record<string, unknown> } });
        }
      }
      return requests;
    },
    quotas: () => paseo<Quota[]>(["usage", "--refresh"]),
    allow: async (agent, request) => { await paseo(["permit", "allow", agent, request]); },
    deny: async (agent, request) => { await paseo(["permit", "deny", agent, request]); },
    stop: async agent => { await paseo(["stop", agent]); },
    checkpoint: async agent => {
      await paseo(["send", agent, "10-minute checkpoint: report what passed, what remains and whether you are stuck. Stay within your existing assignment; do not delegate or restart work.", "--behavior", "steer", "--no-wait"]);
    },
    save: async value => {
      known = [plan.coachId, ...value.slots.flatMap(s => s?.agentId ? [s.agentId] : [])];
      await writeFile(`${statePath}.next`, JSON.stringify(value, null, 2));
      await rename(`${statePath}.next`, statePath);
    },
    log: message => console.log(`${new Date().toISOString()} ${message}`),
  };
  await client.connect();
  const guard = new Guard(plan, state, io, args.includes("--smoke") ? { checkpoint: 10_000, hardStop: 20_000 } : undefined);
  while (!state.stopped && !state.completed && !abort) {
    if (args.includes("--smoke")) {
      if (Date.now() - state.startedAt >= 90_000) state.stopped = "live smoke launch timeout";
    }
    await guard.tick(Date.now());
    if (!state.stopped && !state.completed) await Bun.sleep(2_000);
  }
  if (abort) throw Error("supervisor interrupted");
  process.exitCode = state.stopped ? 1 : 0;
  process.stdout.write("\u0007");
} catch (error) {
  // A read/parse failure must not leave known workers running silently.
  if (state) {
    state.stopped = error instanceof Error ? error.message : String(error);
    try { await writeFile(`${statePath}.next`, JSON.stringify(state, null, 2)); await rename(`${statePath}.next`, statePath); }
    catch { console.error("could not persist stopped state; do not resume this batch"); }
  }
  const results = await Promise.allSettled(known.map(id => paseo(["stop", id])));
  console.error(error instanceof Error ? error.message : error);
  if (results.some(r => r.status === "rejected")) console.error("cancellation incomplete: inspect batch agents");
  process.exitCode = 1;
} finally {
  await client.close();
  process.off("SIGINT", signal);
  process.off("SIGTERM", signal);
  await lock.close();
  const trash = Bun.spawn(["tin", "trash", "-y", lockPath], { stdout: "ignore", stderr: "inherit" });
  if (await trash.exited !== 0) console.error(`could not trash lock: ${lockPath}`);
}
