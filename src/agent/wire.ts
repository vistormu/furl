// wire protocol 1 between the mcp live client (agent), the relay in server/ and the browser bridge.
// types, schemas, codecs and constants only. see docs/agent-wire.md for flow and ordering rules.
import {z} from 'zod';
import {settings, sections} from '../mcp/contract.ts';

export const wireVersion = 1;
export const codeTtlMs = 300_000;
export const commandTimeoutMs = 10_000;
export const maxFrameBytes = 262_144;
export const defaultLimit = 100;
export const maxLimit = 500;
export const agentPath = '/agent/link';
export const browserPath = '/agent/browser';
/** websocket close codes the relay uses. */
export const closeCodes = {revoked: 4001, badAuth: 4002, badOrigin: 4003, badFrame: 4004, replaced: 4005} as const;

const id = z.string().min(1).max(200);
const rev = id; // opaque revision: compared for equality only
export const pairingCode = z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/); // no I, O, 0, 1
export const grantSecret = z.string().regex(/^[A-Za-z0-9_-]{43,128}$/); // base64url of at least 32 bytes
const nint = z.number().int().nonnegative();
export const access = z.enum(['observe', 'edit']);
export type Access = z.infer<typeof access>;
const move = z.object({family: z.number().int(), amount: z.number().int(), reversed: z.boolean()}).strict();
const diagnostic = z.object({code: z.string(), category: z.string(), message: z.string(), owner: z.string(), start: nint, end: nint, incomplete: z.boolean()}).strict();

// ---- errors ----
export const errorCodes = [
  'access_denied', 'target_unavailable', 'unknown_id', 'invalid_input', 'outcome_unknown',
  // reserved for write commands (issue 0017); already legal in the envelope
  'revision_conflict', 'request_id_reused', 'invalid_sequence', 'blocked_turn', 'incompatible_puzzle', 'dependency_conflict',
] as const;
export const errorReasons = [
  'bad_code', 'expired_code', 'used_code', 'bad_grant', 'revoked', 'origin', 'observe_grant', // access_denied
  'device_offline', 'no_open_view', 'timeout', 'tab_closed', // target_unavailable
  'bad_frame', 'unknown_op', 'duplicate_id', 'stale_cursor', 'unsupported_in_v1', // invalid_input
] as const;
export const wireError = z.object({code: z.enum(errorCodes), message: z.string(), reason: z.enum(errorReasons).optional(), workspace_id: id.optional(), entry_id: id.optional(), revision: rev.optional()}).strict();
export type WireError = z.infer<typeof wireError>;

// ---- commands. observe now, write reserved ----
const workspace = {workspace_id: id};
const page = {cursor: id.optional(), limit: z.number().int().min(1).max(maxLimit).optional()};
export const observeCommands = {
  list_targets: z.object({op: z.literal('list_targets')}).strict(),
  describe_puzzle: z.object({op: z.literal('describe_puzzle'), ...workspace}).strict(),
  inspect_cube: z.object({op: z.literal('inspect_cube'), ...workspace, sections: z.array(z.enum(sections)).optional(), orbit: id.optional(), piece: id.optional(), slot: nint.optional(), sticker: id.optional()}).strict(),
  list_sequences: z.object({op: z.literal('list_sequences'), ...workspace, ...page}).strict(),
  read_sequence: z.object({op: z.literal('read_sequence'), ...workspace, entry: z.discriminatedUnion('kind', [z.object({kind: z.literal('entry'), id}).strict(), z.object({kind: z.literal('draft')}).strict()])}).strict(),
} as const;
export type Op = keyof typeof observeCommands;
export const observeOps = Object.keys(observeCommands) as Op[];
/** write ops named now so the envelope, access check and error codes need no change in 0017. no schema in v1. */
export const reservedWriteOps = ['write_sequence', 'open_sequence', 'delete_sequence', 'playback', 'update_settings'] as const;
/** access each op needs. an op missing here is unknown. */
export const opAccess: Record<string, Access> = {
  ...Object.fromEntries(observeOps.map((o) => [o, 'observe' as const])),
  ...Object.fromEntries(reservedWriteOps.map((o) => [o, 'edit' as const])),
};
const c = observeCommands;
export const command = z.discriminatedUnion('op', [c.list_targets, c.describe_puzzle, c.inspect_cube, c.list_sequences, c.read_sequence]);
export type Command = z.infer<typeof command>;

// ---- results ----
const base = {workspace_id: id, puzzle_id: id, revision: rev};
const orbit = z.object({pieces: z.array(z.number().int()), orientation: z.array(z.number().int())}).strict();
const binding = z.discriminatedUnion('kind', [
  z.object({kind: z.literal('local'), name: z.string(), expression: z.string()}).strict(),
  z.object({kind: z.literal('library'), alias: z.string(), entry_id: id}).strict(),
]);
export const sync = z.enum(['saved', 'pending', 'blocked', 'rejected']);
export const results = {
  list_targets: z.object({
    workspaces: z.array(z.object({workspace_id: id, name: z.string(), puzzle_id: id, active_entry_id: id.nullable()}).strict()),
    views: z.array(z.object({tab_id: id, workspace_id: id, focused: z.boolean()}).strict()),
    next_cursor: z.null(),
  }).strict(),
  describe_puzzle: z.object({...base, notation_version: z.number().int(), settings}).strict(),
  inspect_cube: z.object({
    ...base, active_entry_id: id.nullable(), tab_id: id.nullable(),
    position: z.object({solved: z.boolean(), orbits: z.record(z.string(), orbit)}).strict().optional(),
    pieces: z.array(z.object({id, orbit: id, slot: nint, orientation: z.number().int()}).strict()).optional(),
    stickers: z.array(z.object({id, piece_id: id, label: z.string(), color: z.string(), location: z.object({slot: nint, orientation: z.number().int(), face: z.string()}).strict()}).strict()).optional(),
    selection: z.object({piece: id.nullable(), sticker: id.nullable()}).strict().optional(),
    view: z.object({camera_pose: z.array(z.number()), notation_frame: id, physical_rotation: z.array(move)}).strict().optional(),
    playback: z.object({step: nint, length: nint, direction: z.union([z.literal(1), z.literal(-1)]), playing: z.boolean(), pending_turn: z.object({index: nint, move}).strict().nullable()}).strict().optional(),
    settings: settings.optional(),
    editor: z.object({expression: z.string(), bindings: z.array(binding), diagnostics: z.array(diagnostic), valid: z.boolean(), displayed_revision: rev}).strict().optional(),
    unavailable_sections: z.array(z.enum(sections)).optional(),
  }).strict(),
  list_sequences: z.object({
    ...base, active: z.object({entry_id: id.nullable(), is_draft: z.boolean()}).strict(),
    entries: z.array(z.object({id, name: z.string().nullable(), status: z.enum(['valid', 'invalid']), sync}).strict()),
    next_cursor: id.nullable(),
  }).strict(),
  read_sequence: z.object({
    ...base, entry_id: id.nullable(), is_draft: z.boolean(), name: z.string().nullable(), expression: z.string(), bindings: z.array(binding),
    diagnostics: z.array(diagnostic), notation_version: z.number().int(), sync: sync.nullable(),
  }).strict(),
} as const satisfies Record<Op, z.ZodType>;

// ---- frames ----
const t = <K extends string>(k: K) => z.literal(k);
const ver = {v: z.literal(wireVersion)};
export const grantInfo = z.object({grant_id: id, access, state: z.enum(['connected', 'disconnected']), client_name: z.string().max(100).nullable(), created_at: nint}).strict();
const pairingInfo = z.object({pairing_id: id, access, expires_at: nint}).strict();

const replyOk = z.union(Object.entries(results).map(([op, r]) => z.object({type: t('reply'), id, op: t(op), ok: z.literal(true), result: r}).strict()) as unknown as [z.ZodType, z.ZodType]);
const replyErr = z.object({type: t('reply'), id, ok: z.literal(false), op: z.string().optional(), error: wireError}).strict();
/** full reply, result checked against its op. for the agent and for tests. */
export const replyFrame = z.union([replyOk, replyErr]);
/** relay view of a reply: envelope only, result passes through untouched and unlogged. */
export const replyEnvelope = z.union([
  z.object({type: t('reply'), id, op: z.string(), ok: z.literal(true), result: z.unknown()}).strict(),
  replyErr,
]);
const frameError = z.object({type: t('error'), id: id.optional(), error: wireError}).strict();
// one strict object per op: envelope fields and op fields together, so extra fields are rejected
const cmds = Object.values(observeCommands) as z.ZodObject<any>[];
const withEnvelope = (env: z.ZodRawShape) => z.union(cmds.map((c) => z.object({...env, ...c.shape}).strict()) as unknown as [z.ZodType, z.ZodType]);

export const agentToRelay = z.union([
  z.object({...ver, type: t('hello'), auth: z.discriminatedUnion('kind', [
    z.object({kind: t('code'), code: pairingCode, client_name: z.string().max(100).optional()}).strict(),
    z.object({kind: t('grant'), grant_id: id, secret: grantSecret}).strict(),
  ])}).strict(),
  withEnvelope({type: t('command'), id}) as z.ZodType<{type: 'command'; id: string} & Command>,
]);
export const relayToAgent = z.union([
  // secret is present only in the welcome that answers a code exchange
  z.object({...ver, type: t('welcome'), grant_id: id, access, device_id: id, device: z.enum(['online', 'offline']), secret: grantSecret.optional()}).strict(),
  z.object({type: t('device'), state: z.enum(['online', 'offline'])}).strict(),
  z.object({type: t('revoked'), grant_id: id}).strict(),
  frameError,
  replyEnvelope,
]);
export const browserToRelay = z.union([
  z.object({...ver, type: t('hello'), device_id: id, tab_id: id}).strict(),
  z.object({type: t('presence'), focused: z.boolean(), open_workspaces: z.array(id), active_workspace_id: id.nullable()}).strict(),
  z.object({type: t('pair_open'), id, access}).strict(),
  z.object({type: t('revoke'), id, grant_id: id}).strict(),
  replyEnvelope,
]);
export const relayToBrowser = z.union([
  z.object({type: t('grants'), grants: z.array(grantInfo), pairings: z.array(pairingInfo)}).strict(),
  z.object({type: t('pair_code'), id, code: pairingCode, pairing_id: id, access, expires_at: nint}).strict(),
  z.object({type: t('ack'), id}).strict(),
  frameError,
  // forwarded command: id is the relay's own, request_id is the agent's, grant_id and access come from the grant
  withEnvelope({type: t('command'), id, request_id: id, grant_id: id, access}) as z.ZodType<{type: 'command'; id: string; request_id: string; grant_id: string; access: Access} & Command>,
]);
export type AgentToRelay = z.infer<typeof agentToRelay>;
export type RelayToAgent = z.infer<typeof relayToAgent>;
export type BrowserToRelay = z.infer<typeof browserToRelay>;
export type RelayToBrowser = z.infer<typeof relayToBrowser>;
export type Reply = z.infer<typeof replyFrame>;

// ---- codecs ----
export type Decoded<T> = {ok: true; frame: T} | {ok: false; error: WireError};
const bad = (message: string): {ok: false; error: WireError} => ({ok: false, error: {code: 'invalid_input', reason: 'bad_frame', message}});
function decoder<T>(schema: z.ZodType<T>) {
  return (text: string): Decoded<T> => {
    if (text.length > maxFrameBytes) return bad('frame too large');
    let json: unknown;
    try { json = JSON.parse(text); } catch { return bad('not json'); }
    const r = schema.safeParse(json);
    return r.success ? {ok: true, frame: r.data} : bad('frame does not match wire schema');
  };
}
export const decodeAgentFrame = decoder(agentToRelay);
export const decodeRelayToAgent = decoder(relayToAgent);
export const decodeBrowserFrame = decoder(browserToRelay);
export const decodeRelayToBrowser = decoder(relayToBrowser);
/** checks the result of a reply against its op. the agent runs this on every reply it receives. */
export function decodeReply(frame: unknown): Decoded<Reply> {
  const r = replyFrame.safeParse(frame);
  return r.success ? {ok: true, frame: r.data} : bad('reply does not match its op schema');
}
export function encodeFrame(frame: AgentToRelay | RelayToAgent | BrowserToRelay | RelayToBrowser): string {
  const text = JSON.stringify(frame);
  if (text.length > maxFrameBytes) throw new Error('frame too large');
  return text;
}
