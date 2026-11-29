// Emit every production bend module (non-ALL-CAPS stem) under bend/ to src/generated/bend/.
import {existsSync} from 'node:fs';
import {mkdir, readdir, rm} from 'node:fs/promises';
import {basename, dirname, join, relative} from 'node:path';

const root = join(import.meta.dir, '..');
const bend =
  process.env.BEND_BIN ??
  (existsSync('/tmp/furl-bend-2.0.40/bend/bin/bend')
    ? '/tmp/furl-bend-2.0.40/bend/bin/bend'
    : 'bend');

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

const bendRoot = join(root, 'bend');
const generated = join(root, 'src/generated/bend');
const modules = (await bendFiles(bendRoot)).filter(
  (f) => basename(f, '.bend') !== basename(f, '.bend').toUpperCase(),
);

await rm(generated, {recursive: true, force: true});
for (const module of modules) {
  const out = join(
    generated,
    relative(bendRoot, module).replace(/\.bend$/, '.mjs'),
  );
  await mkdir(dirname(out), {recursive: true});
  const r = Bun.spawnSync([bend, module, '-o', out], {
    cwd: root,
    env: {...process.env, BEND_NO_TELEMETRY: '1'},
  });
  if (r.exitCode !== 0) {
    console.error(
      `emit ${relative(root, module)}: FAILED\n${r.stdout.toString()}${r.stderr.toString()}`,
    );
    process.exit(1);
  }
}
console.log(`bend emit: ${modules.length} module(s)`);
