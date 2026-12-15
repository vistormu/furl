import {decodeOperation, decodeSnapshot, uuid, type Entry, type Operation, type RecordValue} from './codec';
import {decodeGuide, decodeGuideRows, type GuideRecord, type GuideRow} from './guide-codec';
import {decodeGuideAsset, decodeGuideAssetRows, type GuideAsset, type GuideAssetRow} from './guide-asset-codec';
import {decodeAppSettings, decodeSettingsRows, type SettingsRow, type SettingsSyncOp} from './settings-codec';
import {decodeSyncedWorkspace, decodeWorkspaceSnapshot, type SyncedWorkspace, type WorkspaceRecord} from './workspace-codec';

export type SyncOp =
  | {table:'records'; id:string; rowId:string; deviceId:string; kind:'put'; fields:Entry}
  | {table:'records'; id:string; rowId:string; deviceId:string; kind:'del'; puzzle?:string}
  | {table:'workspaces'; id:string; rowId:string; kind:'put'; fields:SyncedWorkspace}
  | {table:'workspaces'; id:string; rowId:string; kind:'del'}
  | {table:'guides'; id:string; rowId:string; kind:'put'; fields:GuideRecord}
  | {table:'guides'; id:string; rowId:string; kind:'del'}
  | {table:'guide_assets'; id:string; rowId:string; kind:'put'; fields:GuideAsset}
  | {table:'guide_assets'; id:string; rowId:string; kind:'del'}
  | SettingsSyncOp;
export type WorkspaceSyncOp = Extract<SyncOp, {table:'workspaces'}>;
export type GuideSyncOp = Extract<SyncOp, {table:'guides'}>;
export type GuideAssetSyncOp = Extract<SyncOp, {table:'guide_assets'}>;
export const SYNC_TABLES = ['records', 'workspaces', 'guides', 'guide_assets', 'settings'] as const;
export type SyncTable = SyncOp['table'];

export type SyncChange =
  | ({table:'records'; rev:number} & Omit<RecordValue, 'revision'>)
  | ({table:'workspaces'; rev:number} & Omit<WorkspaceRecord, 'revision'>)
  | ({table:'guides'; rev:number} & Omit<GuideRow, 'revision'>)
  | ({table:'guide_assets'; rev:number} & Omit<GuideAssetRow, 'revision'>)
  | ({table:'settings'; rev:number} & Omit<SettingsRow, 'revision'>);
export type SyncRejection = {id:string|null; reason:string; dependents?:string[]};
export type SyncResponse = {rev:number; epoch:string; changes:SyncChange[]; rejected:SyncRejection[]; reset?:true};

export function revision(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('invalid revision');
}

export function asSyncOp(op: Operation): SyncOp {
  const identity = {table:'records' as const, id:op.id, deviceId:op.deviceId};
  return op.kind === 'put'
    ? {...identity, kind:'put', rowId:op.entry.id, fields:op.entry}
    : {...identity, kind:'del', rowId:op.entryId, puzzle:op.puzzle};
}

/** `deep` (the default) fully validates asset payloads; stored outbox rows use the shallow check. */
export function decodeSyncOp(raw: unknown, known = true, deep = true): SyncOp {
  const op = raw as SyncOp;
  uuid(op?.id);
  uuid(op.rowId);
  if (!SYNC_TABLES.includes(op.table)) throw new Error('invalid table');
  if (op.kind !== 'put' && op.kind !== 'del') throw new Error('invalid operation');
  const keys = ['table','id','rowId','kind'];
  if (op.table === 'records') keys.push('deviceId');
  if (op.kind === 'put') keys.push('fields');
  else if (op.table === 'records' && op.puzzle !== undefined) keys.push('puzzle');
  if (Object.keys(op).sort().join(',') !== keys.sort().join(',')) throw new Error('invalid fields');
  if (op.table === 'records') {
    uuid(op.deviceId);
    toRecordOperation(op, '3x3x3', known);
  } else if (op.table === 'guides') {
    if (op.kind === 'put' && decodeGuide(op.fields).id !== op.rowId) throw new Error('mismatched guide id');
  } else if (op.table === 'settings') {
    if (op.kind === 'put' && decodeAppSettings(op.fields, known).id !== op.rowId) throw new Error('mismatched settings id');
  } else if (op.table === 'guide_assets') {
    if (op.kind === 'put' && decodeGuideAsset(op.fields, deep).id !== op.rowId) throw new Error('mismatched guide asset id');
  } else if (op.kind === 'put') {
    const fields = decodeSyncedWorkspace(op.fields, known);
    if (fields.id !== op.rowId) throw new Error('mismatched workspace id');
    return {...op, fields};
  }
  return op;
}

export function toRecordOperation(op: Extract<SyncOp, {table:'records'}>, puzzle: string, known = true): Operation {
  const identity = {version:1, id:op.id, deviceId:op.deviceId};
  if (op.kind === 'put') {
    const operation = decodeOperation({...identity, kind:'put', entry:op.fields}, known);
    if (op.fields.id !== op.rowId) throw new Error('mismatched entry id');
    return operation;
  }
  return decodeOperation({...identity, kind:'delete', entryId:op.rowId, puzzle:op.puzzle ?? puzzle}, known);
}

export function decodeSyncResponse(raw: unknown, since: number, sent: ReadonlySet<string>) {
  const result = raw as SyncResponse;
  revision(result?.rev);
  if (typeof result.epoch !== 'string' || !result.epoch || result.epoch.length > 128) throw new Error('invalid sync response');
  if ((result.reset !== undefined && result.reset !== true) || (!result.reset && result.rev < since)
      || !Array.isArray(result.changes) || !Array.isArray(result.rejected)) throw new Error('invalid sync response');
  const records = [], workspaces = [], guides = [], assets = [], settings = [];
  for (const {table, rev, ...row} of result.changes) {
    if (result.reset ? row.deleted : rev <= since) throw new Error('invalid sync change');
    if (table === 'records') records.push({...row, revision:rev});
    else if (table === 'workspaces') workspaces.push({...row, revision:rev});
    else if (table === 'guides') guides.push({...row, revision:rev});
    else if (table === 'guide_assets') assets.push({...row, revision:rev});
    else if (table === 'settings') settings.push({...row, revision:rev});
    else throw new Error('invalid sync table');
  }
  const rejected = new Map<string, SyncRejection>();
  for (const rejection of result.rejected) {
    const {id, reason, dependents} = rejection;
    if (typeof id !== 'string' || !sent.has(id) || rejected.has(id) || typeof reason !== 'string' || reason.length > 512
        || (dependents !== undefined && !Array.isArray(dependents))) throw new Error('invalid sync rejection');
    dependents?.forEach(uuid);
    rejected.set(id, rejection);
  }
  return {
    rev:result.rev, epoch:result.epoch, reset:result.reset, rejected,
    records:decodeSnapshot({version:1, revision:result.rev, records}, false).records,
    workspaces:decodeWorkspaceSnapshot({version:1, revision:result.rev, records:workspaces}).records,
    guides:decodeGuideRows(guides, result.rev),
    assets:decodeGuideAssetRows(assets, result.rev),
    settings:decodeSettingsRows(settings, result.rev),
  };
}
