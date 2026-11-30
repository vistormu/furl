import {test, expect} from 'bun:test';
import * as W from '../../src/agent/wire.ts';

const secret = 'A'.repeat(43);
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
    view: {camera_pose: [0, 1, 2], notation_frame: 'default', physical_rotation: []},
    playback: {step: 2, length: 5, direction: -1, playing: true, pending_turn: {index: 2, move: {family: 1, amount: 1, reversed: false}}},
    settings,
    editor: {expression: '?', bindings: [{kind: 'local', name: 'a', expression: 'R'}, {kind: 'library', alias: 'b', entry_id: 'e1'}], diagnostics: [diag], valid: false, displayed_revision: 'r0'},
  },
  list_sequences: {...base, active: {entry_id: 'e1', is_draft: false}, entries: [{id: 'e1', name: null, status: 'invalid', sync: 'pending'}], next_cursor: null},
  read_sequence: {...base, entry_id: null, is_draft: true, name: null, expression: 'R U', bindings: [], diagnostics: [], notation_version: 1, sync: null},
};
const commands: Record<W.Op, object> = {
  list_targets: {op: 'list_targets'},
  describe_puzzle: {op: 'describe_puzzle', workspace_id: 'w1'},
  inspect_cube: {op: 'inspect_cube', workspace_id: 'w1', sections: ['position', 'editor'], slot: 0},
  list_sequences: {op: 'list_sequences', workspace_id: 'w1', limit: 10, cursor: 'c'},
  read_sequence: {op: 'read_sequence', workspace_id: 'w1', entry: {kind: 'draft'}},
};

test('every observe command round-trips agent to relay to browser', () => {
  for (const op of W.observeOps) {
    const a = W.decodeAgentFrame(W.encodeFrame({type: 'command', id: 'q1', ...commands[op]} as W.AgentToRelay));
    expect(a.ok).toBe(true);
    const fwd = {type: 'command', id: 'relay-9', request_id: 'q1', grant_id: 'g1', access: 'observe', ...commands[op]};
    const b = W.decodeRelayToBrowser(W.encodeFrame(fwd as W.RelayToBrowser));
    expect(b.ok && (b.frame as {op: string}).op).toBe(op);
  }
});
test('every reply round-trips browser to relay to agent and checks its result', () => {
  for (const op of W.observeOps) {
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
    {type: 'pair_open', id: 'p1', access: 'observe'}, {type: 'revoke', id: 'p2', grant_id: 'g1'},
  ];
  for (const f of fromBrowser) expect(W.decodeBrowserFrame(JSON.stringify(f)).ok).toBe(true);
  const toBrowser = [
    {type: 'grants', grants: [{grant_id: 'g1', access: 'observe', state: 'connected', client_name: null, created_at: 1}], pairings: [{pairing_id: 'x', access: 'edit', expires_at: 2}]},
    {type: 'pair_code', id: 'p1', code: 'ABCD2345', pairing_id: 'x', access: 'observe', expires_at: 2},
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
test('write ops are reserved: named, edit-only, no schema in v1', () => {
  for (const op of W.reservedWriteOps) {
    expect(W.opAccess[op]).toBe('edit');
    expect(W.observeOps as string[]).not.toContain(op);
    expect(W.decodeAgentFrame(JSON.stringify({type: 'command', id: 'q', op, workspace_id: 'w'})).ok).toBe(false);
  }
  expect(W.opAccess.nonsense).toBeUndefined();
  // the envelope already allows write error codes and an access level of edit
  for (const code of ['revision_conflict', 'request_id_reused', 'outcome_unknown']) expect(W.errorCodes as readonly string[]).toContain(code);
  expect(W.access.options).toEqual(['observe', 'edit']);
});
test('secrets appear only where allowed', () => {
  const grant = W.decodeRelayToBrowser(JSON.stringify({type: 'grants', grants: [{grant_id: 'g', access: 'edit', state: 'connected', client_name: null, created_at: 1, secret}], pairings: []}));
  expect(grant.ok).toBe(false); // browser frames cannot carry a grant secret
  const cmd = W.decodeRelayToBrowser(JSON.stringify({type: 'command', id: 'r', request_id: 'q', grant_id: 'g', access: 'edit', secret, op: 'list_targets'}));
  expect(cmd.ok).toBe(false);
});
