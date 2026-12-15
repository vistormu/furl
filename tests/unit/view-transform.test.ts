import {expect, test} from 'bun:test';
import {getPuzzle, createViewRewriter} from '../../src/domain/index.ts';
import {StorageClient} from '../../src/storage/client.ts';
import {decodeGuide} from '../../src/storage/guide-codec.ts';
import {decodeSyncedWorkspace} from '../../src/storage/workspace-codec.ts';
import type {Entry} from '../../src/storage/codec.ts';
import {storageFixture} from './storage-fixture.ts';

const P = getPuzzle('3x3x3')!;
const id = crypto.randomUUID();
const workspace = decodeSyncedWorkspace({id, puzzleId: P.id, name: 'cube', background: '#e7f0fb', defaultView: 'iso-ufr', primitives: [...P.defaultPrimitives], libraryKey: `${P.id}:${id}`});
const entry = (name: string, expression: string): Entry => ({version: 1, id: crypto.randomUUID(), puzzle: workspace.libraryKey, notation: 1, name, expression, bindings: []});
const guide = (body: string) => decodeGuide({id: crypto.randomUUID(), workspaceId: id, body, updatedAt: 1});

async function seeded() {
  const client = await new StorageClient('view-transform', '', false).open();
  await client.writeWorkspace(id, workspace);
  const [a, b] = [entry('a', "R U R'"), entry('b', 'F2')];
  await client.saveEntry(a);
  await client.saveEntry(b);
  const g = guide("# T\n\n```player\nR U\n```\n");
  await client.saveGuide(g);
  await client.saveGuideDraft({id: g.id, workspaceId: id, body: "# T\n\n```player\nR\n```\n", updatedAt: 2});
  await client.saveDraft({...entry('', 'U R'), id: crypto.randomUUID()});
  return {client, a, b, g};
}
const rewriter = (view: string) => {
  const r = createViewRewriter(P, P.defaultPrimitives, 'iso-ufr', view);
  if (!r.ok) throw new Error(r.reason);
  return r;
};

test('a view change writes the workspace, sequences, guides and drafts in one transaction and keeps the active sequence', async () => {
  const fixture = storageFixture();
  try {
    const {client, a, g} = await seeded();
    const active = (await client.read()).activeId;
    const result = await client.transformWorkspaceView(id, before => {
      const r = rewriter('iso-ubr');
      const rewrite = (e: Entry) => { const out = r.entry(e); if (!out.ok) throw new Error(out.reason); return out.entry; };
      const body = (text: string) => { const out = r.guide(text); if (!out.ok) throw new Error(out.reason); return out.body; };
      return {ok: true, after: {
        workspace: {...before.workspace, defaultView: 'iso-ubr'},
        entries: before.entries.map(rewrite), guides: before.guides.map(x => ({...x, body: body(x.body)})),
        guideDrafts: before.guideDrafts.map(x => ({...x, body: body(x.body)})), draft: before.draft && {...before.draft, entry: rewrite(before.draft.entry)},
      }};
    });
    expect(result.ok).toBe(true);
    expect(client.workspaceSnapshot[0]!.defaultView).toBe('iso-ubr');
    const library = (await client.view()).library;
    expect(library.find(e => e.id === a.id)!.expression).toBe("F U F'");
    expect(client.guideSnapshot.find(x => x.id === g.id)!.body).toContain('F U');
    expect(client.guideDraftSnapshot[0]!.body).toContain('\nF\n');
    expect((await client.read()).draft!.entry.expression).toBe('U F');
    expect((await client.read()).activeId).toBe(active);
    if (!result.ok) return;
    await client.restoreWorkspaceView(result.before);
    expect(client.workspaceSnapshot[0]!.defaultView).toBe('iso-ufr');
    expect((await client.view()).library.find(e => e.id === a.id)!.expression).toBe("R U R'");
    expect(client.guideSnapshot.find(x => x.id === g.id)!.body).toBe(g.body);
    expect((await client.read()).draft!.entry.expression).toBe('U R');
    expect((await client.read()).activeId).toBe(active);
    client.close();
  } finally { fixture.restore(); }
});

test('a refused transform changes nothing', async () => {
  const fixture = storageFixture();
  try {
    const {client, a} = await seeded();
    const outbox = (await client.read()).outbox.length;
    expect(await client.transformWorkspaceView(id, () => ({ok: false, reason: 'no'}))).toEqual({ok: false, reason: 'no'});
    // a put the library refuses aborts the whole transaction, workspace included
    const bad = await client.transformWorkspaceView(id, before => ({ok: true, after: {
      ...before, workspace: {...before.workspace, defaultView: 'iso-ubr'},
      entries: before.entries.map(e => e.id === a.id ? {...e, expression: 'R', bindings: [{kind: 'saved' as const, name: 'x', targetId: crypto.randomUUID()}]} : e),
    }}));
    expect(bad.ok).toBe(false);
    expect(client.workspaceSnapshot[0]!.defaultView).toBe('iso-ufr');
    expect((await client.read()).outbox.length).toBe(outbox);
    client.close();
  } finally { fixture.restore(); }
});
