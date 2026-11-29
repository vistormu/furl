import {Database} from 'bun:sqlite';
import {decodeOperation,canonical,type Entry,type Operation,type Receipt,type Snapshot,type RecordValue} from '../src/storage/codec';
import {decodeWorkspaceOperation,type WorkspaceReceipt,type WorkspaceSnapshot} from '../src/storage/workspace-codec';
import {decide,replayReceipt} from '../src/storage/domain';
export class Store{
  db:Database;failAfterWrite=false;
  constructor(path:string){this.db=new Database(path,{create:true,strict:true});const existing=this.db.query('SELECT name FROM sqlite_master WHERE type="table" AND name="meta"').get();if(existing&&(this.db.query('SELECT version FROM meta').get() as {version:number}).version!==1){this.db.close();throw new Error('unsupported database version');}this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS meta(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, revision INTEGER NOT NULL); INSERT OR IGNORE INTO meta VALUES(1,1,0); CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,puzzle TEXT NOT NULL,revision INTEGER NOT NULL,operation_id TEXT NOT NULL,device_id TEXT NOT NULL,deleted INTEGER NOT NULL,entry TEXT); CREATE TABLE IF NOT EXISTS operations(id TEXT PRIMARY KEY,request TEXT NOT NULL,receipt TEXT NOT NULL); CREATE TABLE IF NOT EXISTS visitors(id INTEGER PRIMARY KEY CHECK(id=1), count INTEGER NOT NULL); INSERT OR IGNORE INTO visitors VALUES(1,0); CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,deleted INTEGER NOT NULL,data TEXT);');if((this.db.query('SELECT version FROM meta').get() as {version:number}).version!==1)throw new Error('unsupported database version');}
  snapshot():Snapshot{return this.db.transaction(()=>{const meta=this.db.query('SELECT revision FROM meta').get() as {revision:number};const rows=this.db.query('SELECT * FROM records ORDER BY id').all() as {id:string;puzzle:'3x3x3';revision:number;operation_id:string;device_id:string;deleted:number;entry:string|null}[];return {version:1,revision:meta.revision,records:rows.map(r=>({id:r.id,puzzle:r.puzzle,revision:r.revision,operationId:r.operation_id,deviceId:r.device_id,deleted:!!r.deleted,entry:r.entry?JSON.parse(r.entry):null}))} as Snapshot;}).deferred();}
  mutate(raw:unknown):Receipt{
    const operation=decodeOperation(raw),request=canonical(operation);
    return this.db.transaction(()=>{
      const old=this.db.query('SELECT request,receipt FROM operations WHERE id=?').get(operation.id) as {request:string;receipt:string}|null;
      if(old){if(old.request!==request)throw new Error('operation identity reused with different payload');return JSON.parse(replayReceipt(old.receipt)) as Receipt;}
      const snapshot=this.snapshot(),library=snapshot.records.filter(r=>!r.deleted).map(r=>r.entry!),decision=decide(library,operation);
      let receipt:Receipt;
      if(!decision.accepted)receipt={version:1,operationId:operation.id,status:'rejected',revision:snapshot.revision,reason:decision.reason,dependents:decision.dependents};
      else{
        const revision=snapshot.revision+1,id=operation.kind==='put'?operation.entry.id:operation.entryId,puzzle=operation.kind==='put'?operation.entry.puzzle:operation.puzzle;
        this.db.query('INSERT INTO records VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET puzzle=excluded.puzzle, revision=excluded.revision, operation_id=excluded.operation_id, device_id=excluded.device_id, deleted=excluded.deleted, entry=excluded.entry').run(id,puzzle,revision,operation.id,operation.deviceId,operation.kind==='delete'?1:0,operation.kind==='put'?canonical(operation.entry):null);
        this.db.query('UPDATE meta SET revision=? WHERE id=1').run(revision);
        if(this.failAfterWrite){this.failAfterWrite=false;throw new Error('injected transaction failure');}
        receipt={version:1,operationId:operation.id,status:'accepted',revision};
      }
      this.db.query('INSERT INTO operations VALUES(?,?,?)').run(operation.id,request,canonical(receipt));return receipt;
    }).immediate();
  }
  workspaceSnapshot():WorkspaceSnapshot{
    return this.db.transaction(()=>{
      const rows=this.db.query('SELECT id,revision,deleted,data FROM workspaces ORDER BY rowid').all() as {id:string;revision:number;deleted:number;data:string|null}[];
      const revision=rows.reduce((max,r)=>Math.max(max,r.revision),0);
      return {version:1 as const,revision,records:rows.map(r=>({id:r.id,revision:r.revision,deleted:!!r.deleted,workspace:r.data?JSON.parse(r.data):null}))};
    }).deferred();
  }
  mutateWorkspace(raw:unknown):WorkspaceReceipt{
    const operation=decodeWorkspaceOperation(raw);
    return this.db.transaction(()=>{
      const maxRow=this.db.query('SELECT COALESCE(MAX(revision),0) AS rev FROM workspaces').get() as {rev:number};
      const revision=maxRow.rev+1;
      if(operation.kind==='put'){
        this.db.query('INSERT INTO workspaces VALUES(?,?,0,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, deleted=0, data=excluded.data').run(operation.workspace.id,revision,canonical(operation.workspace));
      }else{
        this.db.query('INSERT INTO workspaces VALUES(?,?,1,NULL) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, deleted=1, data=NULL').run(operation.id,revision);
      }
      return {version:1 as const,status:'accepted' as const,revision};
    }).immediate();
  }
  getVisitors():number{return (this.db.query('SELECT count FROM visitors WHERE id=1').get() as {count:number}).count;}
  recordVisit():number{return (this.db.query('UPDATE visitors SET count=count+1 WHERE id=1 RETURNING count').get() as {count:number}).count;}
  backup(path:string){this.db.query('VACUUM INTO ?').run(path);}
  close(){this.db.close();}
}
