import {expect, test} from 'bun:test';
import * as D from '../../src/domain/index.ts';
import {blockedMoveMessage} from '../../src/ui/workspace.ts';
import {ToolRouter} from '../../src/mcp/live.ts';

for (const [id, text, expected] of [
  ['2x3x4', 'U R', 'R is blocked at step 2: cut would split a piece'],
  ['super-3x3x3', 'R U', 'U is blocked at step 2: top circle not aligned'],
  ['mixup-3x3x3', 'm U m', 'm is blocked at step 3: an edge blocks the slice'],
] as const) test(`${id} editor shortens the reason while the api preserves it`, async () => {
  const puzzle = D.getPuzzle(id)!;
  const compiled = D.compileLibrary([D.composerSource('a', text)], 'a', {catalog: D.buildCatalog(puzzle, puzzle.defaultPrimitives)});
  expect(compiled.ok).toBe(true);
  if (!compiled.ok) return;
  const blocked = D.validateMoves(puzzle, D.resolveWorkspaceMoves(puzzle, puzzle.defaultPrimitives, puzzle.defaultView, compiled.moves));
  expect(blocked.ok).toBe(false);
  if (blocked.ok) return;
  expect(blockedMoveMessage(id, D.formatWorkspaceMove(puzzle.defaultPrimitives, compiled.moves[blocked.index]!), blocked.index, blocked.reason)).toBe(expected);
  const router = new ToolRouter();
  const created = (await router.call('create_session', {request_id:'create', source:{puzzle_id:id}})).result;
  const reply = await router.call('apply_sequence', {target:created.target, expected_revision:created.revision, request_id:'blocked', expression:text});
  expect(reply.error).toMatchObject({code:'blocked_turn', index:blocked.index, reason:blocked.reason});
  expect(blocked.reason).not.toBe(expected.split(': ')[1]);
});

test('panel copy retains the connection states, warning and controls', async () => {
  const source = await Bun.file(new URL('../../src/agent/panel.ts', import.meta.url)).text();
  expect(source).toContain('placeholder="name"');
  expect(source).toContain("notice.textContent='shown once'");
  expect(source).not.toContain('let an agent client');
  for (const text of ['no connections yet.', 'not connected to furl. trying again.', 'this address is not https. only use it from this machine.', 'copy command', 'revoke']) expect(source).toContain(text);
});
