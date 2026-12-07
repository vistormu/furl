// Unified gate: bend proofs, emit + tsc, unit and property tests, production build, five-browser e2e.
// FURL_SKIP_BEND=1 skips the proofs and emit and keeps the committed src/generated/bend output.
// FURL_E2E_SPECS=a,b and FURL_E2E_BROWSERS=x,y narrow the e2e stage for local iteration; a narrowed run is not a pass.
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, relative} from 'node:path';
import {createServer} from '../server/index.ts';

const root = join(import.meta.dir, '..');

const pick = (envValue: string | undefined, fallback: string, otherwise: string) =>
  envValue ?? (existsSync(fallback) ? fallback : otherwise);
const bend = pick(process.env.BEND_BIN, '/tmp/furl-bend-2.0.40/bend/bin/bend', 'bend');
const lean = '/tmp/furl-lean-4.34.0/lean-4.34.0-darwin_aarch64/bin';
const env: Record<string, string | undefined> = {
  ...process.env,
  BEND_NO_TELEMETRY: '1',
  PATH: existsSync(lean) && !Bun.which('lean') ? `${lean}:${process.env.PATH}` : process.env.PATH,
  PLAYWRIGHT_BROWSERS_PATH: pick(process.env.PLAYWRIGHT_BROWSERS_PATH, '/private/tmp/furl-playwright-browsers', ''),
};
// assigning undefined to process.env stores the string "undefined", so unset it instead
if (env.PLAYWRIGHT_BROWSERS_PATH) process.env.PLAYWRIGHT_BROWSERS_PATH = env.PLAYWRIGHT_BROWSERS_PATH;
else {
  delete env.PLAYWRIGHT_BROWSERS_PATH;
  delete process.env.PLAYWRIGHT_BROWSERS_PATH;
}
// playwright reads the browsers path at import time, so import it after the env is settled
const {chromium, devices, firefox, webkit} = await import('playwright');

function run(label: string, cmd: string[]) {
  const r = Bun.spawnSync(cmd, {cwd: root, env});
  const output = r.stdout.toString() + r.stderr.toString();
  if (r.exitCode !== 0) {
    console.error(`${label}: FAILED\n${output}`);
    process.exit(1);
  }
  return output;
}

async function bendFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    if (entry.name === 'generated') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await bendFiles(path)));
    else if (entry.name.endsWith('.bend')) found.push(path);
  }
  return found.sort();
}

const skipBend = process.env.FURL_SKIP_BEND === '1';
if (skipBend) {
  if (!existsSync(join(root, 'src/generated/bend'))) {
    console.error('FURL_SKIP_BEND=1 needs an existing src/generated/bend');
    process.exit(1);
  }
  console.log('bend proofs and emit: skipped (FURL_SKIP_BEND=1, using existing src/generated/bend)');
} else {
  const bendRoot = join(root, 'bend');
  const files = await bendFiles(bendRoot);

  // 1. proofs: every PROOF.bend under bend/
  const proofs = files.filter(f => basename(f) === 'PROOF.bend');
  if (proofs.length === 0) throw new Error('no PROOF.bend found under bend/');
  for (const proof of proofs) {
    const out = run(`proof ${relative(root, proof)}`, [bend, proof, '--verdict']);
    if (!/ALL PROOFS CHECK/.test(out)) {
      console.error(`proof ${relative(root, proof)}: no ALL PROOFS CHECK verdict\n${out}`);
      process.exit(1);
    }
    console.log(`bend proof ${relative(root, proof)}: passed`);
  }

  // 2. emit: every bend module whose file stem is not all-uppercase (PROOF, LAWS, ...) is a
  // production module and is emitted to src/generated/bend/<same relative path>.mjs.
  const generated = join(root, 'src/generated/bend');
  await rm(generated, {recursive: true, force: true}); // generated output only, regenerated below
  const modules = files.filter(f => basename(f, '.bend') !== basename(f, '.bend').toUpperCase());
  for (const module of modules) {
    const out = join(generated, relative(bendRoot, module).replace(/\.bend$/, '.mjs'));
    await mkdir(dirname(out), {recursive: true});
    run(`emit ${relative(root, module)}`, [bend, module, '-o', out]);
  }
  console.log(`bend emit: ${modules.length} module(s)`);
}
run('tsc', ['bun', 'node_modules/typescript/bin/tsc', '--noEmit']);
console.log('tsc --noEmit: passed');

// 3. unit and integration tests
console.log(run('unit tests', ['bun', 'test', 'tests/unit']).trim().split('\n').slice(-5).join('\n'));

// 4. production build
run('vite build', ['bun', 'x', 'vite', 'build']);
for (const asset of ['manifest.webmanifest', 'sw.js'])
  if (!existsSync(join(root, 'dist', asset))) {
    console.error(`vite build: dist/${asset} missing`);
    process.exit(1);
  }
console.log('vite build: passed (manifest and service worker emitted)');
run('server build', ['bun', 'build', 'server/index.ts', '--target=bun', '--outdir=dist/server']);
console.log('server build: passed');

// 5. browser e2e: every spec gets a fresh server on its own temporary SQLite database
// a set filter must name at least one known spec or browser and nothing else, so a typo cannot pass by running nothing
function only(name: string, known: readonly string[]) {
  const raw = process.env[name];
  if (raw === undefined) return undefined;
  const picked = raw.split(',').map(v => v.trim()).filter(Boolean);
  const unknown = picked.filter(v => !known.includes(v));
  if (picked.length === 0 || unknown.length) {
    console.error(`${name}: ${picked.length ? `unknown ${unknown.join(', ')}` : 'empty selection'}; known: ${known.join(', ')}`);
    process.exit(1);
  }
  return picked;
}
const allSpecs = (await readdir(join(root, 'tests/e2e'), {recursive: true})).filter(f => f.endsWith('.ts')).sort();
if (allSpecs.length === 0) {
  console.error('no e2e specs found under tests/e2e');
  process.exit(1);
}
const specFilter = only('FURL_E2E_SPECS', allSpecs.map(f => basename(f, '.ts')));
const specs = allSpecs.filter(f => !specFilter || specFilter.includes(basename(f, '.ts')));
const allBrowsers = ([
  ['chromium', chromium, {}],
  ['firefox', firefox, {}],
  ['webkit', webkit, {}],
  ['android-emulation', chromium, devices['Pixel 7']!],
  ['iphone-emulation', webkit, devices['iPhone 15']!],
] as const);
const browserFilter = only('FURL_E2E_BROWSERS', allBrowsers.map(([name]) => name));
const browsers = allBrowsers.filter(([name]) => !browserFilter || browserFilter.includes(name));
// every spec runs in every browser even after a failure, so one run reports all of them
const failures: string[] = [];
for (const [name, type, options] of browsers) {
  const home = name === 'firefox' ? await mkdtemp(join(tmpdir(), 'furl-firefox-')) : undefined;
  let browser: Awaited<ReturnType<typeof type.launch>> | undefined;
  try {
    browser = await type.launch({
      headless: true,
      ...(home ? {env: {...env, CFFIXED_USER_HOME: home} as Record<string, string>} : {}),
    });
    for (const spec of specs) {
      const dir = await mkdtemp(join(tmpdir(), 'furl-e2e-'));
      const db = join(dir, 'furl.db');
      let server: ReturnType<typeof createServer> | undefined;
      let context: Awaited<ReturnType<typeof browser.newContext>> | undefined;
      try {
        server = createServer(join(root, 'dist'), {dbPath: db});
        context = await browser.newContext(options);
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('pageerror', e => errors.push(e.message));
        const test = (await import(join(root, 'tests/e2e', spec))).default;
        await test(page, `http://127.0.0.1:${server.port}/`, errors, {db});
      } catch (error) {
        failures.push(`${name} ${spec}`);
        console.error(`${name} ${spec}: FAILED\n${(error as Error).stack ?? error}`);
      } finally {
        try {
          await context?.close().catch(() => {});
          await server?.stop(true);
        } finally {
          await rm(dir, {recursive: true, force: true});
        }
      }
    }
    const failed = failures.filter(f => f.startsWith(`${name} `)).length;
    console.log(`${name}: e2e ${failed ? `FAILED ${failed} of` : 'passed'} ${specs.length} spec(s), fresh server and database each`);
  } finally {
    await browser?.close();
    if (home) await rm(home, {recursive: true, force: true}).catch(() => {}); // firefox leaves unremovable files on macOS; the OS clears tmp
  }
}
if (failures.length) {
  console.error(`e2e: FAILED ${failures.length} run(s): ${failures.join(', ')}`);
  process.exit(1);
}
if (specFilter || browserFilter || skipBend) console.log(`check: stages passed with ${[skipBend && 'FURL_SKIP_BEND', specFilter && 'FURL_E2E_SPECS', browserFilter && 'FURL_E2E_BROWSERS'].filter(Boolean).join(', ')} set`);
else console.log('check: all stages passed');
