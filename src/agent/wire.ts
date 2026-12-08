// wire protocol 1 between the hosted mcp endpoint, the relay in server/ and the browser bridge.
// types, schemas, codecs and constants only. see docs/agent-wire.md for flow and ordering rules.
import {z} from 'zod';
import {guideInputs, settings, sections} from '../mcp/contract.ts';

export const wireVersion = 1;
export const commandTimeoutMs = 10_000;
export const maxFrameBytes = 262_144;
export const defaultLimit = 100;
export const maxLimit = 500;
export const browserPath = '/agent/browser';
/** the hosted streamable-http mcp endpoint (issue 0018). see docs/agent-http.md. */
export const mcpPath = '/mcp';
export const maxConnectionsPerDevice = 10;
export const maxLabelLength = 60;
/** websocket close codes the relay uses. */
export const closeCodes = {badOrigin: 4003, badFrame: 4004} as const;

const t = <K extends string>(k: K) => z.literal(k);
const id = z.string().min(1).max(200);
const rev = id; // opaque revision: compared for equality only
/** bearer token of a hosted connection: furl_<8 char public id>.<43 char secret>. shown once, only in connection_created. */
export const connectionToken = z.string().regex(/^furl_[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]{43}$/);
const nint = z.number().int().nonnegative();
export const access = z.enum(['observe', 'edit']);
export type Access = z.infer<typeof access>;
const move = z.object({family: z.number().int(), amount: z.number().int(), reversed: z.boolean()}).strict();
const diagnostic = z.object({code: z.string(), category: z.string(), message: z.string(), owner: z.string(), start: nint, end: nint, incomplete: z.boolean()}).strict();

// ---- errors ----
export const errorCodes = [
  'access_denied', 'target_unavailable', 'unknown_id', 'invalid_input', 'outcome_unknown',
  // write commands (issue 0017)
  'revision_conflict', 'request_id_reused', 'invalid_sequence', 'blocked_turn', 'incompatible_puzzle', 'dependency_conflict',
] as const;
export const errorReasons = [
  'revoked', 'origin', 'observe_grant', 'bad_token', 'rate_limited', // access_denied
  'device_offline', 'no_open_view', 'timeout', 'tab_closed', // target_unavailable
  'bad_frame', 'unknown_op', 'duplicate_id', 'stale_cursor', 'unsupported_in_v1', 'out_of_range', 'empty_patch', // invalid_input
  'storage_failed', // target_unavailable: the local save failed and nothing was committed
  'connection_limit', // invalid_input: the device already has maxConnectionsPerDevice connections
] as const;
export const wireError = z.object({code: z.enum(errorCodes), message: z.string(), reason: z.enum(errorReasons).optional(), workspace_id: id.optional(), entry_id: id.optional(), revision: rev.optional(),
  /** dependency_conflict: ids of the entries that still use the one being deleted. */
  dependent_ids: z.array(id).max(500).optional(),
  /** invalid_input on update_settings: dotted path of the first invalid field, for example `workspace.primitives`. */
  field: z.string().max(200).optional()}).strict();
export type WireError = z.infer<typeof wireError>;

// ---- commands: observe (0016) and write (0017) ----
const workspace = {workspace_id: id};
const page = {cursor: id.optional(), limit: z.number().int().min(1).max(maxLimit).optional()};
const guideWorkspace = {workspace_id:id.optional()};
export const observeCommands = {
  list_guides: guideInputs.list_guides.omit({target:true}).extend({op:t('list_guides'),...guideWorkspace}),
  read_guide: guideInputs.read_guide.extend({op:t('read_guide')}),
  list_targets: z.object({op: z.literal('list_targets')}).strict(),
  describe_puzzle: z.object({op: z.literal('describe_puzzle'), ...workspace}).strict(),
  inspect_cube: z.object({op: z.literal('inspect_cube'), ...workspace, sections: z.array(z.enum(sections)).optional(), orbit: id.optional(), piece: id.optional(), slot: nint.optional(), sticker: id.optional()}).strict(),
  list_sequences: z.object({op: z.literal('list_sequences'), ...workspace, ...page}).strict(),
  read_sequence: z.object({op: z.literal('read_sequence'), ...workspace, entry: z.discriminatedUnion('kind', [z.object({kind: z.literal('entry'), id}).strict(), z.object({kind: z.literal('draft')}).strict()])}).strict(),
} as const;
export type ObserveOp = keyof typeof observeCommands;
export const observeOps = Object.keys(observeCommands) as ObserveOp[];

// sequence, settings and playback writes carry the workspace, the revision the caller last inspected and (on the wire envelope) a request id:
// the agent's command `id` IS the request id for receipts. omitted optional fields preserve current values.
const expected = {expected_revision: rev};
const bindingIn = z.discriminatedUnion('kind', [
  z.object({kind: t('local'), name: z.string(), expression: z.string()}).strict(),
  z.object({kind: t('library'), alias: z.string(), entry_id: id}).strict(),
]);
export const destination = z.discriminatedUnion('kind', [
  z.object({kind: t('draft')}).strict(), // whatever the editor holds: an unnamed draft or the active entry
  z.object({kind: t('entry'), id}).strict(), // an existing saved entry, open or not
  z.object({kind: t('new')}).strict(), // a new entry, unnamed (a draft) unless `name` is given
]);
export const playbackAction = z.discriminatedUnion('kind', [
  z.object({kind: t('seek'), step: nint}).strict(),
  z.object({kind: t('step'), count: z.number().int().refine((n) => n !== 0, 'count must not be 0')}).strict(),
  z.object({kind: t('play')}).strict(),
  z.object({kind: t('pause')}).strict(),
]);
export const settingsPatch = z.object({
  workspace: z.object({name: z.string(), background: z.string(), default_view: id, primitives: z.array(z.object({symbol: z.string(), move: z.string()}).strict())}).partial().strict().optional(),
  editor: z.object({inverse: z.boolean(), simplify: z.boolean(), mirror: id.nullable(), analytics: z.boolean(), speed: z.number()}).partial().strict().optional(),
  view: z.object({camera_pose: z.array(z.number()), selection: z.object({piece: id.nullable(), sticker: id.nullable()}).strict()}).partial().strict().optional(),
}).strict();
export const writeCommands = {
  write_guide: guideInputs.write_guide.omit({target:true,request_id:true}).extend({op:t('write_guide'),...guideWorkspace}),
  open_guide: guideInputs.open_guide.extend({op:t('open_guide')}),
  delete_guide: guideInputs.delete_guide.omit({request_id:true}).extend({op:t('delete_guide')}),
  create_workspace: z.object({op:t('create_workspace'), puzzle_id:id, name:z.string().optional(), open:z.boolean().optional()}).strict(),
  delete_workspace: z.object({op:t('delete_workspace'), ...workspace}).strict(),
  write_sequence: z.object({op: t('write_sequence'), ...workspace, ...expected, destination, name: z.string().optional(), expression: z.string(), bindings: z.array(bindingIn).max(100).optional()}).strict(),
  open_sequence: z.object({op: t('open_sequence'), ...workspace, ...expected, entry_id: id}).strict(),
  delete_sequence: z.object({op: t('delete_sequence'), ...workspace, ...expected, entry_id: id}).strict(),
  playback: z.object({op: t('playback'), ...workspace, ...expected, action: playbackAction}).strict(),
  update_settings: z.object({op: t('update_settings'), ...workspace, ...expected, patch: settingsPatch}).strict(),
} as const;
export type WriteOp = keyof typeof writeCommands;
export const writeOps = Object.keys(writeCommands) as WriteOp[];
/** 0016 name for the write ops, kept so existing imports compile. they now have schemas. */
export const reservedWriteOps = writeOps;
export type Op = ObserveOp | WriteOp;
export const allOps = [...observeOps, ...writeOps] as Op[];
/** access each op needs. an op missing here is unknown. */
export const opAccess: Record<string, Access> = {
  ...Object.fromEntries(observeOps.map((o) => [o, 'observe' as const])),
  ...Object.fromEntries(writeOps.map((o) => [o, 'edit' as const])),
};
/** body schema per op. an op in opAccess without an entry here is `unsupported_in_v1`. none today. */
export const commandSchemas: Record<string, z.ZodType | undefined> = {...observeCommands, ...writeCommands};
const c = observeCommands;
const w = writeCommands;
export const observeCommand = z.discriminatedUnion('op', [c.list_targets, c.describe_puzzle, c.inspect_cube, c.list_sequences, c.read_sequence, c.list_guides, c.read_guide]);
export const command = z.discriminatedUnion('op', [c.list_targets, c.describe_puzzle, c.inspect_cube, c.list_sequences, c.read_sequence, c.list_guides, c.read_guide, w.write_guide, w.open_guide, w.delete_guide, w.create_workspace, w.delete_workspace, w.write_sequence, w.open_sequence, w.delete_sequence, w.playback, w.update_settings]);
export type Command = z.infer<typeof command>;
export const isWriteOp = (op: string): op is WriteOp => op in writeCommands;

// ---- results ----
const base = {workspace_id: id, puzzle_id: id, revision: rev};
const orbit = z.object({pieces: z.array(z.number().int()), orientation: z.array(z.number().int())}).strict();
const binding = bindingIn; // read_sequence output and write_sequence input share one shape
export const sync = z.enum(['saved', 'pending', 'blocked', 'rejected']);
/** keyed by grant plus request id inside the answering tab. `replayed` is true when the reply is a stored original. */
const receipt = z.object({request_id: id, replayed: z.boolean()}).strict();
/** local save is separate from sync: `saved` = stored in this browser as a library entry, `draft` = kept only as the unnamed editor draft. sync is null for a draft. */
export const save = z.object({local: z.enum(['saved', 'draft']), sync: sync.nullable()}).strict();
const playbackState = z.object({step: nint, length: nint, direction: z.union([z.literal(1), z.literal(-1)]), playing: z.boolean(), pending_turn: z.object({index: nint, move}).strict().nullable()}).strict();
const guide = {guide_id:id,...workspace,title:z.string(),revision:rev};
const guideSummary = z.object({...guide,updated_at:nint}).strict();
const embeds = z.array(z.object({
  index:nint,kind:z.enum(['player','result']),ok:z.boolean(),
  diagnostics:z.array(z.object({code:z.string(),message:z.string(),start:nint,end:nint}).strict()),
}).strict());

export const results = {
  list_guides:z.object({guides:z.array(guideSummary),next_cursor:z.null()}).strict(),
  read_guide:guideSummary.extend({body:z.string(),embeds}),
  write_guide:z.object({...guide,receipt,embeds}).strict(),
  open_guide:z.object({guide_id:id,mode:z.enum(['read','edit']),opened:z.literal(true)}).strict(),
  delete_guide:z.object({guide_id:id,deleted:z.literal(true),receipt}).strict(),
  create_workspace: z.object({...base, name:z.string(), active_entry_id:id.nullable()}).strict(),
  delete_workspace: z.object({...workspace, deleted:z.literal(true)}).strict(),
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
    view: z.object({camera_pose: z.array(z.number()), notation_frame: id, physical_rotation: z.array(move).nullable()}).strict().optional(),
    playback: playbackState.optional(),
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
  write_sequence: z.object({
    ...base, receipt, entry_id: id.nullable(), is_draft: z.boolean(), name: z.string().nullable(), valid: z.boolean(), diagnostics: z.array(diagnostic),
    notation_version: z.number().int(), cursor: z.object({step: nint, length: nint}).strict().nullable(), save,
  }).strict(),
  open_sequence: z.object({...base, receipt, entry_id: id, name: z.string().nullable(), playback: playbackState}).strict(),
  delete_sequence: z.object({...base, receipt, entry_id: id, save}).strict(),
  playback: z.object({...base, receipt, playback: playbackState}).strict(),
  update_settings: z.object({
    ...base, receipt, settings,
    applied: z.array(z.object({field: z.string(), scope: z.enum(['workspace', 'device', 'view'])}).strict()),
    save: save.nullable(),
  }).strict(),
} as const satisfies Record<Op, z.ZodType>;

// ---- frames ----
const ver = {v: z.literal(wireVersion)};
/** one hosted connection as the panel lists it. never carries the token or its hash. */
export const connectionInfo = z.object({connection_id: id, access, label: z.string().min(1).max(maxLabelLength).nullable(), created_at: nint, last_used_at: nint.nullable()}).strict();
export type ConnectionInfo = z.infer<typeof connectionInfo>;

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
const cmds = [...Object.values(observeCommands), ...Object.values(writeCommands)] as z.ZodObject<any>[];
const withEnvelope = (env: z.ZodRawShape) => z.union(cmds.map((c) => z.object({...env, ...c.shape}).strict()) as unknown as [z.ZodType, z.ZodType]);
export const browserToRelay = z.union([
  z.object({...ver, type: t('hello'), device_id: id, tab_id: id}).strict(),
  z.object({type: t('presence'), focused: z.boolean(), open_workspaces: z.array(id), active_workspace_id: id.nullable()}).strict(),
  z.object({type: t('connection_create'), id, access, label: z.string().min(1).max(maxLabelLength).optional()}).strict(),
  z.object({type: t('connection_revoke'), id, connection_id: id}).strict(),
  replyEnvelope,
]);
export const relayToBrowser = z.union([
  // the device's connections, sent after hello and to every tab of the device on any change
  z.object({type: t('connections'), connections: z.array(connectionInfo)}).strict(),
  // answers connection_create to the requesting tab only; the one frame that carries a token
  z.object({type: t('connection_created'), id, token: connectionToken, ...connectionInfo.shape}).strict(),
  z.object({type: t('ack'), id}).strict(),
  frameError,
  // forwarded command: id is the relay's own, request_id is the agent's, grant_id and access come from the grant
  withEnvelope({type: t('command'), id, request_id: id, grant_id: id, access}) as z.ZodType<{type: 'command'; id: string; request_id: string; grant_id: string; access: Access} & Command>,
]);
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
export const decodeBrowserFrame = decoder(browserToRelay);
export const decodeRelayToBrowser = decoder(relayToBrowser);
/** checks the result of a reply against its op. the agent runs this on every reply it receives. */
export function decodeReply(frame: unknown): Decoded<Reply> {
  const r = replyFrame.safeParse(frame);
  return r.success ? {ok: true, frame: r.data} : bad('reply does not match its op schema');
}

// ---- admission of agent commands ----
// the hosted endpoint and the bridge admit a command in this order, each stage failing in its own way:
//   1. relay: connection live (access_denied/revoked).
//   2. admitCommand: op known (invalid_input/unknown_op), connection access covers opAccess[op] (access_denied/observe_grant),
//      op has a schema (invalid_input/unsupported_in_v1), body matches the op schema (invalid_input/bad_frame, a reply).
//   3. relay: device online (target_unavailable/device_offline), then routing.
// access is checked before the body, so an observe connection gets access_denied for a write op however malformed its body is.
/** stage 2. `args` is the command without `type` and `id` (it contains `op`); `grant` is the connection's access from the relay's own record. the bridge calls this too, with the forwarded frame minus type, id, request_id, grant_id, access. */
export function admitCommand(args: Record<string, unknown>, grant: Access): {ok: true; command: Command} | {ok: false; error: WireError} {
  const op = String(args.op);
  const ws = typeof args.workspace_id === 'string' && args.workspace_id.length > 0 && args.workspace_id.length <= 200 ? {workspace_id: args.workspace_id} : {};
  const fail = (code: WireError['code'], reason: (typeof errorReasons)[number], message: string) => ({ok: false as const, error: {code, reason, message, ...ws}});
  const need = Object.hasOwn(opAccess, op) ? opAccess[op] : undefined;
  if (!need) return fail('invalid_input', 'unknown_op', 'unknown operation');
  if (need === 'edit' && grant !== 'edit') return fail('access_denied', 'observe_grant', `observe grant cannot run ${op}`);
  const schema = Object.hasOwn(commandSchemas, op) ? commandSchemas[op] : undefined;
  if (!schema) return fail('invalid_input', 'unsupported_in_v1', `${op} is not supported in wire v1`);
  const r = schema.safeParse(args);
  return r.success ? {ok: true, command: r.data as Command} : fail('invalid_input', 'bad_frame', `arguments do not match the ${op} schema`);
}
/** canonical json (sorted keys) of a command body, for comparing a retried request id with its receipt. */
export function canonicalBody(args: unknown): string {
  const sort = (v: unknown): unknown => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as object).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sort(x)])) : v;
  return JSON.stringify(sort(args));
}
export function encodeFrame(frame: BrowserToRelay | RelayToBrowser): string {
  const text = JSON.stringify(frame);
  if (text.length > maxFrameBytes) throw new Error('frame too large');
  return text;
}
