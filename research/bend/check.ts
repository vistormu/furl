import { strict as assert } from 'node:assert';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const bend = process.env.BEND_BIN;
if (!bend) throw new Error('set BEND_BIN to the Bend 2.0.40 executable');
const root = import.meta.dir;
const checkMode = process.env.BEND_VERDICT === '1' ? '--verdict' : '--check-only';
const scratch = await mkdtemp(join(tmpdir(), 'furl-bend-check-'));
const command = (args: string[]) => {
  const result = Bun.spawnSync([bend, ...args], {
    env: { ...process.env, BEND_NO_TELEMETRY: '1' },
  });
  return { status: result.exitCode, output: result.stdout.toString() + result.stderr.toString() };
};
const good = command([join(root, 'PROOF.bend'), checkMode]);
assert.equal(good.status, 0, good.output);
assert.match(good.output, /ALL PROOFS CHECK/);
const modulePath = join(scratch, 'core.mjs');
const emitted = command([join(root, 'core.bend'), '-o', modulePath]);
assert.equal(emitted.status, 0, emitted.output);
const { default: core } = await import(pathToFileURL(modulePath).href);
const initial = { $: 'Slots', a: 0, b: 1, c: 2, d: 3 };
const expected = { $: 'Slots', a: 3, b: 0, c: 1, d: 2 };
assert.deepEqual(core.forward(initial), expected);
assert.deepEqual(core.backward(core.forward(initial)), initial);
let state = initial;
for (let i = 0; i < 4; i++) state = core.forward(state);
assert.deepEqual(state, initial);
// The separate reference implementation is checked by examples, not proved.
const referenceForward = (s: typeof initial) => ({ $: 'Slots', a: s.d, b: s.a, c: s.b, d: s.c });
for (let i = 0; i < 100; i++) {
  const s = { $: 'Slots', a: i, b: i + 1, c: i + 2, d: i + 3 };
  assert.deepEqual(core.forward(s), referenceForward(s));
}
// Simulate a broken JS boundary that maps the fourth slot incorrectly.
assert.throws(() => assert.deepEqual(core.forward({ ...initial, d: initial.c }), expected));
const source = await readFile(join(root, 'core.bend'), 'utf8');
for (const name of ['LAWS.bend', 'PROOF.bend']) {
  await writeFile(join(scratch, name), await readFile(join(root, name)));
}
for (const [name, broken] of [
  ['wrong turn', source.replace('Slots{d, a, b, c}', 'Slots{a, b, c, d}')],
  ['both turns do nothing', source.replace('Slots{d, a, b, c}', 'Slots{a, b, c, d}').replace('Slots{b, c, d, a}', 'Slots{a, b, c, d}')],
]) {
  await writeFile(join(scratch, 'core.bend'), broken);
  const result = command([join(scratch, 'PROOF.bend'), checkMode]);
  assert.notEqual(result.status, 0, `${name} unexpectedly passed`);
  assert.match(result.output, /SOME PROOFS FAIL/);
  console.log(`${name}: rejected (exit ${result.status})`);
}
console.log('proof checking, emitted JS, reference comparisons and boundary fault: passed');
console.log(`temporary artifacts: ${scratch}`);
