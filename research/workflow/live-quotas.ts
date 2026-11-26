import { checkQuota, type Quota } from "./guard";

// Read live reports from Paseo; never read credentials or print account labels.
const proc = Bun.spawn(["paseo", "usage", "--refresh", "--json"], { stdout: "pipe", stderr: "pipe" });
const timer = setTimeout(() => proc.kill(), 25_000);
try {
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw Error(`quota refresh failed: ${err.slice(0, 200)}`);
  const reports = JSON.parse(out) as Quota[];
  for (const route of ["codex/gpt-6.1-sol", "claude/claude-sonnet-5-5", "antigravity/gemini-4-neon", "antigravity/claude-opus-5-5"]) {
    const source = route.split("/")[0];
    const report = reports.find(r => r.sourceId === source);
    if (!report) throw Error(`missing report for ${source}`);
    const now = Date.now();
    checkQuota(reports, report.id, route, now);
    const rejected = structuredClone(reports);
    rejected.find(r => r.id === report.id)!.report.windows!.forEach(w => { w.remainingPct = 20; });
    let blocked = false;
    try { checkQuota(rejected, report.id, route, now); } catch { blocked = true; }
    if (!blocked) throw Error(`reserve not enforced for ${route}`);
    console.log(`${route}: live report accepted; injected 20% boundary rejected`);
  }
} finally { clearTimeout(timer); }
