import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {connectionToken,maxConnectionsPerDevice,type Access} from '../src/agent/wire';
export type ConnectionRow={id:string;device_id:string;access:Access;label:string|null;created_at:number;last_used_at:number|null};
export interface ConnectionStore {
 createConnection(device_id:string,access:Access,label:string|null,now:number):{row:ConnectionRow;token:string};
 listConnections(device_id:string):ConnectionRow[];
 revokeConnection(device_id:string,id:string):boolean;
 authenticate(token:string,now:number):ConnectionRow|null;
}
export class ConnectionLimitError extends Error {}
export class InvalidSyncRequest extends Error {}
const digest=(secret:string)=>createHash('sha256').update(secret).digest();
const columns='id,device_id,access,label,created_at,last_used_at';
import {Database} from 'bun:sqlite';
import {decodeOperation,canonical,type Operation,type Receipt,type Snapshot,type RecordValue} from '../src/storage/codec';
import type {GuideRow} from '../src/storage/guide-codec';
import type {GuideAssetRow} from '../src/storage/guide-asset-codec';
import type {WorkspaceRecord} from '../src/storage/workspace-codec';
import type {SettingsRow, SettingsSyncOp} from '../src/storage/settings-codec';
import {decodeSyncOp, revision, toRecordOperation, type GuideAssetSyncOp, type GuideSyncOp, type SyncChange, type SyncResponse, type SyncTable, type WorkspaceSyncOp} from '../src/storage/sync-codec';
import {decide,replayReceipt} from '../src/storage/domain';
class InvalidOperation extends Error {
  constructor(reason: string, readonly dependents: string[] = []) { super(reason); }
}

export class Store{
  db:Database;failAfterWrite=false;
  constructor(path:string) {
    this.db = new Database(path, {create:true, strict:true});
    try {
      this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
      this.db.transaction(() => {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS meta(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, revision INTEGER NOT NULL, epoch TEXT);
          INSERT OR IGNORE INTO meta(id,version,revision) VALUES(1,2,0);
          CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,puzzle TEXT NOT NULL,revision INTEGER NOT NULL,operation_id TEXT NOT NULL,device_id TEXT NOT NULL,deleted INTEGER NOT NULL,entry TEXT);
          CREATE TABLE IF NOT EXISTS operations(id TEXT PRIMARY KEY,request TEXT NOT NULL,receipt TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS visitors(id INTEGER PRIMARY KEY CHECK(id=1), count INTEGER NOT NULL);
          INSERT OR IGNORE INTO visitors VALUES(1,0);
          CREATE TABLE IF NOT EXISTS agent_connections(id TEXT PRIMARY KEY,device_id TEXT NOT NULL,access TEXT NOT NULL CHECK(access IN ("observe","edit")),label TEXT,token_hash TEXT NOT NULL,created_at INTEGER NOT NULL,last_used_at INTEGER);
          CREATE INDEX IF NOT EXISTS agent_connections_device ON agent_connections(device_id);
          CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,data TEXT);
          CREATE TABLE IF NOT EXISTS guides(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,workspace_id TEXT,data TEXT);
          CREATE INDEX IF NOT EXISTS guides_workspace ON guides(workspace_id);
          CREATE TABLE IF NOT EXISTS guide_assets(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,guide_id TEXT,data TEXT);
          CREATE INDEX IF NOT EXISTS guide_assets_guide ON guide_assets(guide_id);
          CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,data TEXT);
        `);
        // Databases created before the epoch column keep their rows and get a fresh epoch.
        if (!(this.db.query('PRAGMA table_info(meta)').all() as {name:string}[]).some(c => c.name === 'epoch'))
          this.db.exec('ALTER TABLE meta ADD COLUMN epoch TEXT');
        this.db.query('UPDATE meta SET epoch=? WHERE id=1 AND epoch IS NULL').run(crypto.randomUUID());
        const {version} = this.db.query('SELECT version FROM meta WHERE id=1').get() as {version:number};
        if (version === 1) {
          this.db.exec(`
            UPDATE meta SET version=2, revision=MAX(revision,
              COALESCE((SELECT MAX(revision) FROM records), 0),
              COALESCE((SELECT MAX(revision) FROM workspaces), 0),
              COALESCE((SELECT MAX(revision) FROM guides), 0),
              COALESCE((SELECT MAX(revision) FROM guide_assets), 0),
              COALESCE((SELECT MAX(revision) FROM settings), 0))
            WHERE id=1
          `);
        } else if (version !== 2) throw new Error('unsupported database version');
      }).immediate();
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  createConnection(device_id:string,access:Access,label:string|null,now:number){return this.db.transaction(()=>{
   if(this.listConnections(device_id).length>=maxConnectionsPerDevice)throw new ConnectionLimitError();
   let id:string;do{id=randomBytes(6).toString('base64url');}while(this.db.query('SELECT id FROM agent_connections WHERE id=?').get(id));
   const secret=randomBytes(32).toString('base64url');
   this.db.query('INSERT INTO agent_connections VALUES(?,?,?,?,?,?,NULL)').run(id,device_id,access,label,digest(secret).toString('hex'),now);
   return {row:{id,device_id,access,label,created_at:now,last_used_at:null},token:'furl_'+id+'.'+secret};
  }).immediate();}
  listConnections(device_id:string):ConnectionRow[]{return this.db.query('SELECT '+columns+' FROM agent_connections WHERE device_id=? ORDER BY created_at,id').all(device_id) as ConnectionRow[];}
  revokeConnection(device_id:string,id:string){return this.db.query('DELETE FROM agent_connections WHERE device_id=? AND id=?').run(device_id,id).changes>0;}
  authenticate(token:string,now:number):ConnectionRow|null{
   if(!connectionToken.safeParse(token).success)return null;
   const [id,secret]=token.slice(5).split('.') as [string,string];
   const row=this.db.query('SELECT * FROM agent_connections WHERE id=?').get(id) as (ConnectionRow&{token_hash:string})|null;
   const matches=timingSafeEqual(digest(secret),row?Buffer.from(row.token_hash,'hex'):Buffer.alloc(32));
   if(!row||!matches)return null;
   if(row.last_used_at===null||now-row.last_used_at>=60000){this.db.query('UPDATE agent_connections SET last_used_at=? WHERE id=?').run(now,id);row.last_used_at=now;}
   const {token_hash,...publicRow}=row;return publicRow;
  }
  private revision() {
    return (this.db.query('SELECT revision FROM meta WHERE id=1').get() as {revision:number}).revision;
  }

  get epoch() {
    return (this.db.query('SELECT epoch FROM meta WHERE id=1').get() as {epoch:string}).epoch;
  }

  /** Give the database a new identity so clients holding the old one reset on their next sync. */
  rotateEpoch() {
    return (this.db.query('UPDATE meta SET epoch=? WHERE id=1 RETURNING epoch').get(crypto.randomUUID()) as {epoch:string}).epoch;
  }

  private advanceRevision() {
    return (this.db.query('UPDATE meta SET revision=revision+1 WHERE id=1 RETURNING revision').get() as {revision:number}).revision;
  }

  private records(since: number, liveOnly = false): RecordValue[] {
    const rows = this.db.query('SELECT * FROM records WHERE revision>? AND (?=0 OR deleted=0) ORDER BY id')
      .all(since, Number(liveOnly)) as {id:string;puzzle:string;revision:number;operation_id:string;device_id:string;deleted:number;entry:string|null}[];
    return rows.map(r => ({
      id:r.id, puzzle:r.puzzle, revision:r.revision, operationId:r.operation_id, deviceId:r.device_id,
      deleted:!!r.deleted, entry:r.entry ? JSON.parse(r.entry) : null,
    }));
  }

  private workspaces(since: number, liveOnly = false): WorkspaceRecord[] {
    const rows = this.db.query('SELECT * FROM workspaces WHERE revision>? AND (?=0 OR deleted=0) ORDER BY rowid')
      .all(since, Number(liveOnly)) as {id:string;revision:number;deleted:number;data:string|null}[];
    return rows.map(r => ({id:r.id, revision:r.revision, deleted:!!r.deleted, workspace:r.data ? JSON.parse(r.data) : null}));
  }

  private guides(since: number, liveOnly = false): GuideRow[] {
    const rows = this.db.query('SELECT * FROM guides WHERE revision>? AND (?=0 OR deleted=0) ORDER BY rowid')
      .all(since, Number(liveOnly)) as {id:string;revision:number;deleted:number;data:string|null}[];
    return rows.map(r => ({id:r.id, revision:r.revision, deleted:!!r.deleted, guide:r.data ? JSON.parse(r.data) : null}));
  }

  private guideAssets(since: number, liveOnly = false): GuideAssetRow[] {
    const rows = this.db.query('SELECT * FROM guide_assets WHERE revision>? AND (?=0 OR deleted=0) ORDER BY rowid')
      .all(since, Number(liveOnly)) as {id:string;revision:number;deleted:number;data:string|null}[];
    return rows.map(r => ({id:r.id, revision:r.revision, deleted:!!r.deleted, asset:r.data ? JSON.parse(r.data) : null}));
  }

  private settings(since: number, liveOnly = false): SettingsRow[] {
    const rows = this.db.query('SELECT * FROM settings WHERE revision>? AND (?=0 OR deleted=0) ORDER BY rowid')
      .all(since, Number(liveOnly)) as {id:string;revision:number;deleted:number;data:string|null}[];
    return rows.map(r => ({id:r.id, revision:r.revision, deleted:!!r.deleted, settings:r.data ? JSON.parse(r.data) : null}));
  }

  private changes(since: number, liveOnly = false): SyncChange[] {
    return [
      ...this.records(since, liveOnly).map(({revision, ...row}) => ({table:'records' as const, rev:revision, ...row})),
      ...this.workspaces(since, liveOnly).map(({revision, ...row}) => ({table:'workspaces' as const, rev:revision, ...row})),
      ...this.guides(since, liveOnly).map(({revision, ...row}) => ({table:'guides' as const, rev:revision, ...row})),
      ...this.guideAssets(since, liveOnly).map(({revision, ...row}) => ({table:'guide_assets' as const, rev:revision, ...row})),
      ...this.settings(since, liveOnly).map(({revision, ...row}) => ({table:'settings' as const, rev:revision, ...row})),
    ];
  }

  snapshot(): Snapshot {
    return this.db.transaction(() => ({version:1 as const, revision:this.revision(), records:this.records(-1)})).deferred();
  }

  list(table?: SyncTable, id?: string) {
    return this.db.transaction(() => this.changes(-1, true)
      .filter(row => (!table || row.table === table) && (!id || row.id === id))).deferred();
  }

  private previousOperation(id: string) {
    return this.db.query('SELECT request,receipt FROM operations WHERE id=?').get(id) as {request:string;receipt:string}|null;
  }

  private applyOperation(operation: Operation | WorkspaceSyncOp | GuideSyncOp | GuideAssetSyncOp | SettingsSyncOp): Receipt {
    const request = canonical(operation);
    const previous = this.previousOperation(operation.id);
    if (previous) {
      if (previous.request !== request) throw new InvalidOperation('operation identity reused with different payload');
      return JSON.parse(replayReceipt(previous.receipt)) as Receipt;
    }

    let receipt: Receipt;
    try {
      // Bun uses a savepoint for a transaction nested inside the immediate batch.
      receipt = this.db.transaction(() => {
        const revision = !('table' in operation) ? this.writeRecord(operation)
          : operation.table === 'guides' ? this.writeGuide(operation)
          : operation.table === 'guide_assets' ? this.writeGuideAsset(operation)
          : operation.table === 'settings' ? this.writeSettings(operation) : this.writeWorkspace(operation);
        return {version:1 as const, operationId:operation.id, status:'accepted' as const, revision};
      })();
    } catch (error) {
      if (!(error instanceof InvalidOperation)) throw error;
      receipt = {
        version:1, operationId:operation.id, status:'rejected', revision:this.revision(),
        reason:error.message, dependents:error.dependents,
      };
    }
    this.db.query('INSERT INTO operations VALUES(?,?,?)').run(operation.id, request, canonical(receipt));
    return receipt;
  }

  private writeRecord(operation: Operation): number {
    const rows = this.records(-1, true);
    const id = operation.kind === 'put' ? operation.entry.id : operation.entryId;
    const puzzle = operation.kind === 'put' ? operation.entry.puzzle : operation.puzzle;
    if (operation.kind === 'delete') {
      const current = rows.find(row => row.id === id);
      if (!current) return this.revision();
      if (current.puzzle !== puzzle) throw new InvalidOperation('mismatched entry puzzle');
    }
    const decision = decide(rows.map(row => row.entry!), operation);
    if (!decision.accepted) throw new InvalidOperation(decision.reason, decision.dependents);
    const revision = this.advanceRevision();
    this.db.query(`
      INSERT INTO records VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        puzzle=excluded.puzzle, revision=excluded.revision, operation_id=excluded.operation_id,
        device_id=excluded.device_id, deleted=excluded.deleted, entry=excluded.entry
    `).run(id, puzzle, revision, operation.id, operation.deviceId, Number(operation.kind === 'delete'),
      operation.kind === 'put' ? canonical(operation.entry) : null);
    if (this.failAfterWrite) {
      this.failAfterWrite = false;
      throw new Error('injected transaction failure');
    }
    return revision;
  }

  private writeWorkspace(op: WorkspaceSyncOp): number {
    if (op.kind === 'del' && !this.db.query('SELECT 1 FROM workspaces WHERE id=? AND deleted=0').get(op.rowId))
      return this.revision();
    const revision = this.advanceRevision();
    this.db.query(`
      INSERT INTO workspaces VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        revision=excluded.revision, deleted=excluded.deleted, data=excluded.data
    `).run(op.rowId, revision, Number(op.kind === 'del'), op.kind === 'put' ? canonical(op.fields) : null);
    // Deleting a workspace deletes its guides in the same transaction.
    if (op.kind === 'del') {
      const guides = this.db.query('SELECT id FROM guides WHERE workspace_id=? AND deleted=0 ORDER BY rowid').all(op.rowId) as {id:string}[];
      for (const {id} of guides) this.dropGuide(id);
    }
    return revision;
  }

  /** Last writer wins: the settings row holds one device-independent value per setting. */
  private writeSettings(op: SettingsSyncOp): number {
    if (op.kind === 'del' && !this.db.query('SELECT 1 FROM settings WHERE id=? AND deleted=0').get(op.rowId))
      return this.revision();
    const revision = this.advanceRevision();
    this.db.query(`
      INSERT INTO settings VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        revision=excluded.revision, deleted=excluded.deleted, data=excluded.data
    `).run(op.rowId, revision, Number(op.kind === 'del'), op.kind === 'put' ? canonical(op.fields) : null);
    return revision;
  }

  /** Tombstones a live guide, then its live assets. */
  private dropGuide(id: string) {
    const revision = this.advanceRevision();
    this.db.query('UPDATE guides SET revision=?, deleted=1, data=NULL WHERE id=?').run(revision, id);
    const assets = this.db.query('SELECT id FROM guide_assets WHERE guide_id=? AND deleted=0 ORDER BY rowid').all(id) as {id:string}[];
    for (const asset of assets)
      this.db.query('UPDATE guide_assets SET revision=?, deleted=1, data=NULL WHERE id=?').run(this.advanceRevision(), asset.id);
    return revision;
  }

  private writeGuideAsset(op: GuideAssetSyncOp): number {
    // The row may be a tombstone: a deleted asset id keeps its guide.
    const current = this.db.query('SELECT guide_id, deleted FROM guide_assets WHERE id=?').get(op.rowId) as {guide_id:string|null; deleted:number}|null;
    if (op.kind === 'del') {
      if (!current || current.deleted) return this.revision();
    } else {
      if (!this.db.query('SELECT 1 FROM guides WHERE id=? AND deleted=0').get(op.fields.guideId)) throw new InvalidOperation('missing guide');
      if (current?.guide_id && current.guide_id !== op.fields.guideId) throw new InvalidOperation('asset guide is immutable');
    }
    const revision = this.advanceRevision();
    this.db.query(`
      INSERT INTO guide_assets VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        revision=excluded.revision, deleted=excluded.deleted, guide_id=excluded.guide_id, data=excluded.data
    `).run(op.rowId, revision, Number(op.kind === 'del'), op.kind === 'put' ? op.fields.guideId : current?.guide_id ?? null,
      op.kind === 'put' ? canonical(op.fields) : null);
    return revision;
  }

  private writeGuide(op: GuideSyncOp): number {
    // The row may be a tombstone: a deleted guide id keeps its workspace.
    const current = this.db.query('SELECT workspace_id, deleted FROM guides WHERE id=?').get(op.rowId) as {workspace_id:string|null; deleted:number}|null;
    if (op.kind === 'del') {
      if (!current || current.deleted) return this.revision();
      return this.dropGuide(op.rowId);
    } else {
      if (!this.db.query('SELECT 1 FROM workspaces WHERE id=? AND deleted=0').get(op.fields.workspaceId))
        throw new InvalidOperation('missing workspace');
      if (current?.workspace_id && current.workspace_id !== op.fields.workspaceId) throw new InvalidOperation('guide workspace is immutable');
    }
    const revision = this.advanceRevision();
    this.db.query(`
      INSERT INTO guides VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        revision=excluded.revision, deleted=excluded.deleted, workspace_id=excluded.workspace_id, data=excluded.data
    `).run(op.rowId, revision, 0, op.fields.workspaceId, canonical(op.fields));
    return revision;
  }

  mutate(raw: unknown): Receipt {
    const operation = decodeOperation(raw);
    return this.db.transaction(() => this.applyOperation(operation)).immediate();
  }

  private decodeSyncOperation(raw: unknown) {
    let op;
    try { op = decodeSyncOp(raw); }
    catch (error) { throw new InvalidOperation((error as Error).message); }
    if (op.table !== 'records') return op;
    let puzzle = '3x3x3';
    if (op.kind === 'del' && op.puzzle === undefined) {
      const previous = this.previousOperation(op.id);
      const row = this.db.query('SELECT puzzle FROM records WHERE id=?').get(op.rowId) as {puzzle:string}|null;
      // Preserve the canonical v1 request when replaying a delete whose puzzle was inferred.
      puzzle = (previous ? JSON.parse(previous.request).puzzle : undefined) ?? row?.puzzle ?? puzzle;
    }
    return toRecordOperation(op, puzzle, false);
  }

  sync(raw: unknown): SyncResponse {
    const {since, ops, epoch} = (raw ?? {}) as {since:unknown; ops:unknown; epoch?:unknown};
    if (epoch !== undefined && typeof epoch !== 'string') throw new InvalidSyncRequest('invalid epoch');
    try { revision(since); }
    catch (error) { throw new InvalidSyncRequest((error as Error).message); }
    if (!Array.isArray(ops)) throw new InvalidSyncRequest('invalid operations');
    return this.db.transaction(() => {
      const serverEpoch = this.epoch;
      // A checkpoint is only meaningful against the database that issued it. A request without an epoch
      // (a baseline or a legacy client) resets only when it claims a checkpoint.
      const reset = since > this.revision() || (epoch === undefined ? since > 0 : epoch !== serverEpoch);
      const rejected: SyncResponse['rejected'] = [];
      for (const rawOp of ops) {
        const id = typeof rawOp?.id === 'string' ? rawOp.id : null;
        try {
          const receipt = this.db.transaction(() => {
            const operation = this.decodeSyncOperation(rawOp);
            return this.applyOperation(operation);
          })();
          if (receipt.status === 'rejected') rejected.push({id, reason:receipt.reason, dependents:receipt.dependents});
        } catch (error) {
          if (!(error instanceof InvalidOperation)) throw error;
          rejected.push({id, reason:error.message});
        }
      }
      return {rev:this.revision(), epoch:serverEpoch, changes:this.changes(reset ? -1 : since, reset), rejected, ...(reset ? {reset:true as const} : {})};
    }).immediate();
  }
  getVisitors():number{return (this.db.query('SELECT count FROM visitors WHERE id=1').get() as {count:number}).count;}
  recordVisit():number{return (this.db.query('UPDATE visitors SET count=count+1 WHERE id=1 RETURNING count').get() as {count:number}).count;}
  backup(path:string){this.db.query('VACUUM INTO ?').run(path);}
  close(){this.db.close();}
}
