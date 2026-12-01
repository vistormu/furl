import {test, expect} from 'bun:test';
import * as W from '../../src/agent/wire.ts';

const secret = 'A'.repeat(43);
const connToken = `furl_AbCd_-12.${'B'.repeat(43)}`;
const rev = 'r1';
const base = {workspace_id: 'w1', puzzle_id: '3x3x3', revision: rev};
const diag = {code: 'bad-character', category: 'syntax', message: 'unexpected character', owner: 'w1', start: 0, end: 1, incomplete: false};
const settings = {workspace: {name: 'a', background: '#000000', default_view: 'v', primitives: [{symbol: 'R', move: 'r'}]}, editor: {inverse: false, simplify: false, analytics: false, speed: 1}};

const replies: Record<W.Op, unknown> = {
  list_targets: {workspaces: [{workspace_id: 'w1', name: 'a', puzzle_id: '3x3x3', active_entry_id: null}], views: [{tab_id: 't1', workspace_id: 'w1', focused: true}], next_cursor: null},
  describe_puzzle: {...base, notation_version: 1, settings},
  inspect_cube: {
    ...base, active_entry_id: null, tab_id: 't1',
    position: {solved: true, orbits: {corners: {pieces: [0, 1], orientation: [0, 0]}}},
    pieces: [{id: 'c0', orbit: 'corners', slot: 0, orientation: 0}],
    stickers: [{id: 's0', piece_id: 'c0', label: 'U', color: 'white', location: {slot: 0, orientation: 0, face: 'U'}}],
    selection: {piece: null, sticker: 's0'},
    view: {camera_pose: [0, 1, 2], notation_frame: 'default', physical_rotation: []}, // [] still decodes; null means untracked
    playback: {step: 2, length: 5, direction: -1, playing: true, pending_turn: {index: 2, move: {family: 1, amount: 1, reversed: false}}},
    settings,
    editor: {expression: '?', bindings: [{kind: 'local', name: 'a', expression: 'R'}, {kind: 'library', alias: 'b', entry_id: 'e1'}], diagnostics: [diag], valid: false, displayed_revision: 'r0'},
  },
  list_sequences: {...base, active: {entry_id: 'e1', is_draft: false}, entries: [{id: 'e1', name: null, status: 'invalid', sync: 'pending'}], next_cursor: null},
  read_sequence: {...base, entry_id: null, is_draft: true, name: null, expression: 'R U', bindings: [], diagnostics: [], notation_version: 1, sync: null},
  create_workspace: {...base,name:'cube',active_entry_id:null},
  delete_workspace: {workspace_id:'w1',deleted:true},
  write_sequence: {...base, receipt: {request_id: 'q1', replayed: false}, entry_id: null, is_draft: true, name: null, valid: false, diagnostics: [diag], notation_version: 1, cursor: {step: 0, length: 0}, save: {local: 'draft', sync: null}},
  open_sequence: {...base, receipt: {request_id: 'q1', replayed: true}, entry_id: 'e1', name: 'sune', playback: {step: 0, length: 7, direction: 1, playing: false, pending_turn: null}},
  delete_sequence: {...base, receipt: {request_id: 'q1', replayed: false}, entry_id: 'e1', save: {local: 'saved', sync: 'pending'}},
  playback: {...base, receipt: {request_id: 'q1', replayed: false}, playback: {step: 3, length: 7, direction: 1, playing: true, pending_turn: null}},
  update_settings: {...base, receipt: {request_id: 'q1', replayed: false}, settings, applied: [{field: 'workspace.name', scope: 'workspace'}, {field: 'editor.speed', scope: 'device'}, {field: 'view.camera_pose', scope: 'view'}], save: {local: 'saved', sync: 'saved'}},
};
const commands: Record<W.Op, object> = {
  list_targets: {op: 'list_targets'},
  describe_puzzle: {op: 'describe_puzzle', workspace_id: 'w1'},
  inspect_cube: {op: 'inspect_cube', workspace_id: 'w1', sections: ['position', 'editor'], slot: 0},
  list_sequences: {op: 'list_sequences', workspace_id: 'w1', limit: 10, cursor: 'c'},
  read_sequence: {op: 'read_sequence', workspace_id: 'w1', entry: {kind: 'draft'}},
  create_workspace: {op:'create_workspace',puzzle_id:'3x3x3'},
  delete_workspace: {op:'delete_workspace',workspace_id:'w1'},
  write_sequence: {op: 'write_sequence', workspace_id: 'w1', expected_revision: 'r1', destination: {kind: 'new'}, name: 'sune', expression: 'a R', bindings: [{kind: 'local', name: 'a', expression: 'U'}, {kind: 'library', alias: 'b', entry_id: 'e1'}]},
  open_sequence: {op: 'open_sequence', workspace_id: 'w1', expected_revision: 'r1', entry_id: 'e1'},
  delete_sequence: {op: 'delete_sequence', workspace_id: 'w1', expected_revision: 'r1', entry_id: 'e1'},
  playback: {op: 'playback', workspace_id: 'w1', expected_revision: 'r1', action: {kind: 'step', count: -2}},
  update_settings: {op: 'update_settings', workspace_id: 'w1', expected_revision: 'r1', patch: {workspace: {name: 'b', primitives: [{symbol: 'R', move: 'r'}]}, editor: {speed: 2}, view: {camera_pose: [1, 2, 3], selection: {piece: null, sticker: 's0'}}}},
};

test('every command round-trips agent to relay to browser', () => {
  for (const op of W.allOps) {
    const a = W.decodeAgentFrame(W.encodeFrame({type: 'command', id: 'q1', ...commands[op]} as W.AgentToRelay));
    expect(a.ok).toBe(true);
    const fwd = {type: 'command', id: 'relay-9', request_id: 'q1', grant_id: 'g1', access: 'edit', ...commands[op]};
    const b = W.decodeRelayToBrowser(W.encodeFrame(fwd as W.RelayToBrowser));
    expect(b.ok && (b.frame as {op: string}).op).toBe(op);
  }
});
test('every reply round-trips browser to relay to agent and checks its result', () => {
  for (const op of W.allOps) {
    const f = {type: 'reply', id: 'relay-9', op, ok: true, result: replies[op]};
    expect(W.decodeBrowserFrame(JSON.stringify(f)).ok).toBe(true);
    expect(W.decodeRelayToAgent(JSON.stringify({...f, id: 'q1'})).ok).toBe(true);
    expect(W.decodeReply({...f, id: 'q1'}).ok).toBe(true);
  }
  // the relay envelope accepts any result, the agent side does not
  const odd = {type: 'reply', id: 'q', op: 'inspect_cube', ok: true, result: {nope: 1}};
  expect(W.decodeBrowserFrame(JSON.stringify(odd)).ok).toBe(true);
  expect(W.decodeReply(odd).ok).toBe(false);
});
test('control frames round-trip', () => {
  const agent = [
    {v: 1, type: 'hello', auth: {kind: 'code', code: 'ABCD2345', client_name: 'claude'}},
    {v: 1, type: 'hello', auth: {kind: 'grant', grant_id: 'g1', secret}},
  ];
  for (const f of agent) expect(W.decodeAgentFrame(JSON.stringify(f)).ok).toBe(true);
  const toAgent = [
    {v: 1, type: 'welcome', grant_id: 'g1', access: 'edit', device_id: 'd', device: 'offline', secret},
    {type: 'device', state: 'online'}, {type: 'revoked', grant_id: 'g1'},
    {type: 'error', error: {code: 'access_denied', reason: 'expired_code', message: 'code expired'}},
  ];
  for (const f of toAgent) expect(W.decodeRelayToAgent(JSON.stringify(f)).ok).toBe(true);
  const fromBrowser = [
    {v: 1, type: 'hello', device_id: 'd', tab_id: 't'},
    {type: 'presence', focused: true, open_workspaces: ['w1'], active_workspace_id: 'w1'},
    {type: 'connection_create', id: 'p1', access: 'observe'}, {type: 'connection_create', id: 'p3', access: 'edit', label: 'claude on my laptop'},
    {type: 'connection_revoke', id: 'p2', connection_id: 'AbCd_-12'},
  ];
  for (const f of fromBrowser) expect(W.decodeBrowserFrame(JSON.stringify(f)).ok).toBe(true);
  const toBrowser = [
    {type: 'connections', connections: [{connection_id: 'AbCd_-12', access: 'observe', label: null, created_at: 1, last_used_at: null}, {connection_id: 'Zz09_-aa', access: 'edit', label: 'laptop', created_at: 1, last_used_at: 5}]},
    {type: 'connections', connections: []},
    {type: 'connection_created', id: 'p1', token: connToken, connection_id: 'AbCd_-12', access: 'observe', label: null, created_at: 1, last_used_at: null},
    {type: 'ack', id: 'p2'},
  ];
  for (const f of toBrowser) expect(W.decodeRelayToBrowser(JSON.stringify(f)).ok).toBe(true);
});
test('malformed messages are rejected', () => {
  const bad = [
    'not json', '[]', '{}', '{"type":"command","id":"q"}',
    '{"type":"command","id":"","op":"list_targets"}',
    '{"type":"command","id":"q","op":"list_targets","extra":1}',
    '{"type":"command","id":"q","op":"inspect_cube"}',
    '{"type":"command","id":"q","op":"inspect_cube","workspace_id":"w","sections":["bogus"]}',
    '{"type":"command","id":"q","op":"list_sequences","workspace_id":"w","limit":0}',
    '{"type":"command","id":"q","op":"read_sequence","workspace_id":"w","entry":{"kind":"entry"}}',
    '{"v":2,"type":"hello","auth":{"kind":"code","code":"ABCD2345"}}',
    '{"v":1,"type":"hello","auth":{"kind":"code","code":"abcd2345"}}',
    '{"v":1,"type":"hello","auth":{"kind":"code","code":"ABCD234I"}}',
    '{"v":1,"type":"hello","auth":{"kind":"grant","grant_id":"g","secret":"short"}}',
  ];
  for (const text of bad) {
    const r = W.decodeAgentFrame(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({code: 'invalid_input', reason: 'bad_frame'});
  }
  expect(W.decodeAgentFrame('x'.repeat(W.maxFrameBytes + 1)).ok).toBe(false);
  // directions do not cross
  expect(W.decodeAgentFrame('{"type":"ack","id":"a"}').ok).toBe(false);
  expect(W.decodeBrowserFrame('{"type":"command","id":"q","op":"list_targets"}').ok).toBe(false);
  expect(W.decodeRelayToAgent('{"type":"pair_code","id":"a","code":"ABCD2345","pairing_id":"x","access":"edit","expires_at":1}').ok).toBe(false);
});
test('a reply is ok xor error, and unknown error codes are rejected', () => {
  expect(W.decodeReply({type: 'reply', id: 'q', ok: false, error: {code: 'nope', message: 'm'}}).ok).toBe(false);
  expect(W.decodeReply({type: 'reply', id: 'q', ok: false, op: 'inspect_cube', result: {}, error: {code: 'unknown_id', message: 'm'}}).ok).toBe(false);
});
test('error shape examples', () => {
  const examples = [
    {code: 'access_denied', reason: 'observe_grant', message: 'observe grant cannot run write_sequence'},
    {code: 'access_denied', reason: 'revoked', message: 'grant revoked'},
    {code: 'target_unavailable', reason: 'device_offline', message: 'furl is not open on the paired device'},
    {code: 'target_unavailable', reason: 'no_open_view', workspace_id: 'w1', message: 'selection needs an open view'},
    {code: 'target_unavailable', reason: 'timeout', message: 'no reply within 10 s'},
    {code: 'unknown_id', workspace_id: 'w1', message: 'unknown workspace'},
    {code: 'unknown_id', workspace_id: 'w1', entry_id: 'e9', message: 'unknown sequence entry'},
    {code: 'invalid_input', reason: 'stale_cursor', message: 'cursor belongs to another revision'},
    {code: 'invalid_input', reason: 'duplicate_id', message: 'request id already in flight'},
    {code: 'outcome_unknown', message: 'the tab closed after dispatch', workspace_id: 'w1'},
  ];
  for (const error of examples) {
    expect(W.wireError.safeParse(error).success).toBe(true);
    expect(W.decodeReply({type: 'reply', id: 'q', ok: false, error}).ok).toBe(true);
  }
});
test('observe commands carry no write fields', () => {
  const writeFields = ['expected_revision', 'request_id', 'expression', 'bindings', 'patch', 'name', 'action', 'destination'];
  for (const [op, schema] of Object.entries(W.observeCommands)) {
    const keys = Object.keys(schema.shape);
    for (const f of writeFields) expect(keys, `${op}.${f}`).not.toContain(f);
    expect(W.opAccess[op]).toBe('observe');
  }
  // a write field smuggled into an observe command is rejected, not ignored
  for (const f of writeFields) {
    const r = W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', op: 'inspect_cube', workspace_id: 'w', [f]: 'x'}));
    expect(r.ok, f).toBe(false);
  }
});
test('write ops: edit-only, strict schemas, request ids and revisions required', () => {
  expect(W.writeOps).toEqual(['create_workspace','delete_workspace','write_sequence', 'open_sequence', 'delete_sequence', 'playback', 'update_settings']);
  expect(W.reservedWriteOps).toEqual(W.writeOps);
  for (const op of W.writeOps) {
    expect(W.opAccess[op]).toBe('edit');
    expect(W.observeOps as string[]).not.toContain(op);
    expect(W.isWriteOp(op)).toBe(true);
    const {expected_revision: _drop, ...noRevision} = commands[op] as Record<string, unknown>;
    expect(W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', ...noRevision})).ok, op + ' revision requirement').toBe(_drop === undefined);
    expect(W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', ...commands[op], extra: 1})).ok, op + ' strict').toBe(false);
    // the request id is the envelope id: a write without one is not a command at all
    expect(W.decodeAgentFrame(JSON.stringify({...commands[op], type: 'command'})).ok).toBe(false);
  }
  expect(W.opAccess.nonsense).toBeUndefined();
  expect(W.isWriteOp('inspect_cube')).toBe(false);
  expect(W.access.options).toEqual(['observe', 'edit']);
  const bad = [
    {...commands.write_sequence, destination: {kind: 'entry'}},
    {...commands.write_sequence, destination: {kind: 'nowhere'}},
    {...commands.write_sequence, expression: undefined},
    {...commands.write_sequence, bindings: [{kind: 'library', alias: 'b'}]},
    {...commands.playback, action: {kind: 'step', count: 0}},
    {...commands.playback, action: {kind: 'seek', step: -1}},
    {...commands.playback, action: {kind: 'jump'}},
    {...commands.update_settings, patch: {workspace: {nope: 1}}},
    {...commands.update_settings, patch: {view: {selection: {piece: null}}}},
    {...commands.update_settings, patch: {editor: {speed: '2'}}},
  ];
  for (const c of bad) expect(W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', ...c})).ok, JSON.stringify(c)).toBe(false);
  // an empty patch decodes; the bridge answers invalid_input/empty_patch
  expect(W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', ...commands.update_settings, patch: {}})).ok).toBe(true);
});
test('physical_rotation is nullable: null is untracked, an array stays legal', () => {
  const f = (pr: unknown) => W.decodeReply({type: 'reply', id: 'q', op: 'inspect_cube', ok: true, result: {...base, active_entry_id: null, tab_id: null, view: {camera_pose: [0], notation_frame: 'default', physical_rotation: pr}}}).ok;
  expect(f(null)).toBe(true);
  expect(f([])).toBe(true);
  expect(f([{family: 1, amount: 1, reversed: false}])).toBe(true);
  expect(f('x')).toBe(false);
});
test('staged decoding: envelope, then access, then op, then body', () => {
  const env = (o: unknown) => W.decodeAgentEnvelope(JSON.stringify(o));
  // stage 1: only these close the link
  for (const text of ['x', '[]', '{}', '{"type":"ack","id":"a"}', '{"type":"command","op":"list_targets"}', '{"type":"command","id":"q"}', '{"type":"command","id":"q","op":5}', '{"type":"command","id":"","op":"list_targets"}', '{"v":2,"type":"hello","auth":{"kind":"code","code":"ABCD2345"}}', 'x'.repeat(W.maxFrameBytes + 1)]) {
    const r = W.decodeAgentEnvelope(text);
    expect(r.ok, text.slice(0, 40)).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({code: 'invalid_input', reason: 'bad_frame'});
  }
  const hello = env({v: 1, type: 'hello', auth: {kind: 'code', code: 'ABCD2345'}});
  expect(hello.ok && hello.frame.type).toBe('hello');
  // unknown ops and malformed bodies pass the envelope
  const unk = env({type: 'command', id: 'q', op: 'frobnicate', x: 1});
  expect(unk).toMatchObject({ok: true, frame: {type: 'command', id: 'q', op: 'frobnicate', args: {op: 'frobnicate', x: 1}}});
  const args = (o: object) => {
    const r = env({type: 'command', id: 'q', ...o});
    if (!r.ok || r.frame.type !== 'command') throw new Error('envelope');
    return r.frame.args;
  };
  const admit = (o: object, grant: W.Access) => W.admitCommand(args(o), grant);
  // stage 3 order: unknown op, then access, then body
  expect(admit({op: 'frobnicate'}, 'edit')).toMatchObject({ok: false, error: {code: 'invalid_input', reason: 'unknown_op'}});
  expect(admit({op: 'frobnicate'}, 'observe')).toMatchObject({ok: false, error: {code: 'invalid_input', reason: 'unknown_op'}});
  expect(admit({op: 'toString'}, 'edit')).toMatchObject({ok: false, error: {reason: 'unknown_op'}});
  for (const op of W.writeOps) {
    // observe grant, valid or garbage body: access_denied, and the workspace id is echoed when present
    expect(admit({...commands[op]}, 'observe')).toMatchObject({ok: false, error: {code: 'access_denied', reason: 'observe_grant'}});
    expect(admit({op, workspace_id: 'w1', junk: 1}, 'observe')).toMatchObject({ok: false, error: {code: 'access_denied', reason: 'observe_grant', workspace_id: 'w1'}});
    expect(admit({op, junk: 1}, 'edit')).toMatchObject({ok: false, error: {code: 'invalid_input', reason: 'bad_frame'}});
    expect(admit({...commands[op]}, 'edit')).toMatchObject({ok: true, command: {op}});
  }
  for (const op of W.observeOps) for (const g of W.access.options) expect(admit({...commands[op]}, g)).toMatchObject({ok: true, command: {op}});
  expect(admit({op: 'inspect_cube', workspace_id: 'w1', sections: ['bogus']}, 'observe')).toMatchObject({ok: false, error: {code: 'invalid_input', reason: 'bad_frame', workspace_id: 'w1'}});
  // an op with a name but no schema is unsupported_in_v1 (none ships; the path stays testable)
  W.opAccess.__future = 'edit';
  try { expect(admit({op: '__future'}, 'edit')).toMatchObject({ok: false, error: {reason: 'unsupported_in_v1'}}); } finally { delete W.opAccess.__future; }
  // the strict decoder still accepts what the staged one admits, so fake peers can use either
  expect(W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', ...commands.write_sequence})).ok).toBe(true);
});
test('canonicalBody ignores key order and detects any difference', () => {
  expect(W.canonicalBody({a: 1, b: {c: [1, {y: 1, x: 2}], d: null}})).toBe(W.canonicalBody({b: {d: null, c: [1, {x: 2, y: 1}]}, a: 1}));
  expect(W.canonicalBody({a: 1})).not.toBe(W.canonicalBody({a: 2}));
  expect(W.canonicalBody({a: [1, 2]})).not.toBe(W.canonicalBody({a: [2, 1]}));
});
test('write error examples', () => {
  const examples = [
    {code: 'revision_conflict', workspace_id: 'w1', revision: 'r7', message: 'the workspace changed since revision r1'},
    {code: 'request_id_reused', message: 'request id was used with a different payload'},
    {code: 'dependency_conflict', workspace_id: 'w1', entry_id: 'e1', dependent_ids: ['e2', 'e3'], message: 'entry is used by other entries'},
    {code: 'incompatible_puzzle', workspace_id: 'w1', entry_id: 'e9', message: 'linked entry belongs to another puzzle'},
    {code: 'unknown_id', workspace_id: 'w1', entry_id: 'e9', message: 'linked entry does not exist'},
    {code: 'invalid_input', reason: 'empty_patch', message: 'patch has no fields'},
    {code: 'invalid_input', reason: 'out_of_range', message: 'step 99 is beyond length 7'},
    {code: 'invalid_input', field: 'workspace.primitives', message: 'unknown move', workspace_id: 'w1'},
    {code: 'target_unavailable', reason: 'no_open_view', workspace_id: 'w1', message: 'playback needs an open view'},
    {code: 'target_unavailable', reason: 'storage_failed', workspace_id: 'w1', message: 'local save failed; nothing was changed'},
    {code: 'outcome_unknown', reason: 'tab_closed', workspace_id: 'w1', message: 'the tab closed after the command was sent'},
    {code: 'outcome_unknown', reason: 'timeout', workspace_id: 'w1', message: 'no reply within 10 s after dispatch'},
  ];
  for (const error of examples) expect(W.decodeReply({type: 'reply', id: 'q', ok: false, error}).ok, JSON.stringify(error)).toBe(true);
});
test('hosted connection frames are strict and only connection_created carries a token', () => {
  const dec = (f: unknown) => W.decodeRelayToBrowser(JSON.stringify(f)).ok;
  const info = {connection_id: 'AbCd_-12', access: 'edit', label: null, created_at: 1, last_used_at: null};
  expect(dec({type: 'connections', connections: [{...info, token: connToken}]})).toBe(false);
  expect(dec({type: 'connections', connections: [{...info, token_hash: 'abc'}]})).toBe(false);
  expect(dec({type: 'connection_created', id: 'p', ...info, token: 'furl_short'})).toBe(false);
  expect(dec({type: 'connection_created', id: 'p', ...info, token: secret})).toBe(false);
  expect(dec({type: 'connection_created', id: 'p', ...info})).toBe(false);
  const browser = (f: unknown) => W.decodeBrowserFrame(JSON.stringify(f)).ok;
  expect(browser({type: 'connection_create', id: 'p', access: 'admin'})).toBe(false);
  expect(browser({type: 'connection_create', id: 'p', access: 'edit', label: ''})).toBe(false);
  expect(browser({type: 'connection_create', id: 'p', access: 'edit', label: 'x'.repeat(61)})).toBe(false);
  expect(browser({type: 'connection_create', id: 'p', access: 'edit', token: connToken})).toBe(false);
  expect(browser({type: 'pair_open', id: 'p', access: 'edit'})).toBe(false);
  expect(browser({type: 'revoke', id: 'p', grant_id: 'g'})).toBe(false);
  expect(W.errorReasons).toContain('bad_token');
  expect(W.errorReasons).toContain('rate_limited');
  expect(W.errorReasons).toContain('connection_limit');
  expect(W.connectionToken.safeParse(connToken).success).toBe(true);
});
test('secrets appear only where allowed', () => {
  const cmd = W.decodeRelayToBrowser(JSON.stringify({type: 'command', id: 'r', request_id: 'q', grant_id: 'g', access: 'edit', secret, op: 'list_targets'}));
  expect(cmd.ok).toBe(false);
});
