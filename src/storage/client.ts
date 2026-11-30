import {decodeEntry,decodeOperation,decodeReceipt,decodeSnapshot,canonical,uuid,puzzleKey,type Entry,type Operation,type Receipt,type Snapshot,type Draft,type RecordValue} from './codec';
import {decide,validate,incomingDraft,checkpoint} from './domain';
export type Outgoing={operation:Operation;status:'pending'|'acknowledged'|'rejected';receipt?:Receipt;error?:string};
export type LocalState={version:1;deviceId:string;revision:number;records:RecordValue[];outbox:Outgoing[];draft:Draft|null;activeId:string|null};
export function projection(state:LocalState){let library=state.records.filter(r=>!r.deleted).map(r=>r.entry!);const blocked:{operationId:string;reason:string}[]=[];
  for(const row of state.outbox)if(row.status!=='rejected'){const decision=decide(library,row.operation);if(decision.accepted)library=decision.entries;else blocked.push({operationId:row.operation.id,reason:decision.reason});}
  return {library,blocked};
}
function validateState(value:LocalState){if(value.version!==1)throw new Error('unsupported local version');uuid(value.deviceId);decodeSnapshot({version:1,revision:value.revision,records:value.records},false);for(const row of value.outbox){decodeOperation(row.operation,false);if(!['pending','acknowledged','rejected'].includes(row.status))throw new Error('invalid outbox state');if(row.receipt)decodeReceipt(row.receipt,row.operation.id);}if(value.draft){if(value.draft.version!==1)throw new Error('unsupported draft version');decodeEntry(value.draft.entry,true,false);}return value;}
export class StorageClient{
  db!:IDBDatabase;abortNext=false;onQueued?:()=>void;onSynced?:()=>void;
  private again=false;
  private flight:Promise<{synced:boolean;error?:string}>|null=null;
  private timer?:ReturnType<typeof setInterval>;
  private deliver=()=>{void this.sync();};
  private foreground=()=>{if(document.visibilityState==='visible')this.deliver();};
  constructor(readonly name:string,readonly base='',readonly automatic=true){}
  async open(){this.db=await new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open(this.name,1);request.onupgradeneeded=()=>{request.result.createObjectStore('local');};request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('database upgrade blocked'));});
    try{await this.change(state=>state);}catch(error){this.db.close();throw error;}
    if(this.automatic){window.addEventListener('online',this.deliver);document.addEventListener('visibilitychange',this.foreground);this.timer=setInterval(this.foreground,15000);this.deliver();}
    return this;
  }
  close(){if(this.timer)clearInterval(this.timer);window.removeEventListener('online',this.deliver);document.removeEventListener('visibilitychange',this.foreground);this.db.close();}
  private change<T>(operation:(state:LocalState)=>T):Promise<T>{return new Promise((resolve,reject)=>{
    const tx=this.db.transaction('local','readwrite'),store=tx.objectStore('local'),request=store.get('state');let result:T;
    request.onsuccess=()=>{try{const state=request.result?validateState(request.result as LocalState):{version:1 as const,deviceId:crypto.randomUUID(),revision:0,records:[],outbox:[],draft:null,activeId:null};result=operation(state);store.put(state,'state');if(this.abortNext){this.abortNext=false;tx.abort();}}catch(error){tx.abort();reject(error);}};
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error??new Error('local transaction aborted'));tx.onerror=()=>reject(tx.error??new Error('local transaction failed or aborted'));
  });}
  private async queued<T>(operation:(state:LocalState)=>T):Promise<T>{const result=await this.change(operation);this.onQueued?.();if(this.automatic)this.deliver();return result;}
  async read():Promise<LocalState>{return new Promise((resolve,reject)=>{const tx=this.db.transaction('local','readonly'),request=tx.objectStore('local').get('state');request.onsuccess=()=>{try{resolve(validateState(request.result));}catch(e){reject(e);}};request.onerror=()=>reject(request.error);});}
  async clearDraft(){await this.change(state=>{state.draft=null;});}
  async view(){return projection(await this.read());}
  async saveDraft(entry:Entry){const decoded=decodeEntry(entry,true);await this.change(state=>{state.draft={version:1,entry:decoded};state.activeId=decoded.id;});}
  async saveEntry(entry:Entry){const decoded=decodeEntry(entry);return this.queued(state=>{
    const operation:Operation={version:1,id:crypto.randomUUID(),deviceId:state.deviceId,kind:'put',entry:decoded};const decision=decide(projection(state).library,operation);if(!decision.accepted)throw new Error(decision.reason);
    state.outbox.push({operation,status:'pending'});state.activeId=decoded.id;if(state.draft?.entry.id===entry.id&&canonical(state.draft.entry)===canonical(decoded))state.draft=null;return operation.id;
  });}
  async deleteEntry(id:string,puzzle='3x3x3'){uuid(id);puzzleKey(puzzle);return this.queued(state=>{const operation:Operation={version:1,id:crypto.randomUUID(),deviceId:state.deviceId,kind:'delete',entryId:id,puzzle};const decision=decide(projection(state).library,operation);if(!decision.accepted)throw new Error(`${decision.reason}: ${decision.dependents.join(',')}`);state.outbox.push({operation,status:'pending'});return operation.id;});}
  async retryRejected(operationId:string){return this.queued(state=>{const at=state.outbox.findIndex(row=>row.operation.id===operationId);if(at<0)throw new Error('missing recovery');const old=state.outbox[at]!;if(old.status!=='rejected')return old.operation.id;const operation={...old.operation,id:crypto.randomUUID()};const decision=decide(projection(state).library,operation);if(!decision.accepted)throw new Error(decision.reason);state.outbox.splice(at,1);state.outbox.push({operation,status:'pending'});return operation.id;});}
  async apply(raw:unknown){const snapshot=decodeSnapshot(raw,false),integrity=validate(snapshot.records.filter(r=>!r.deleted).map(r=>r.entry!));if(!integrity.valid)throw new Error('invalid remote library');
    return this.change(state=>{
      const nextCheckpoint=checkpoint(snapshot.revision,state.revision);
      if(nextCheckpoint>state.revision){
        const received=new Map(snapshot.records.map(record=>[record.id,record]));
        for(const oldRecord of state.records){const record=received.get(oldRecord.id);if(!record||record.revision<oldRecord.revision)throw new Error('incomplete or regressive snapshot');}
        const old=new Map(state.records.map(r=>[r.id,r]));
        for(const record of snapshot.records)if(record.revision>(old.get(record.id)?.revision??0)){state.draft=incomingDraft(state.draft,record.id,record.deviceId===state.deviceId);if(record.deleted&&state.activeId===record.id){state.activeId=null;state.draft=null;}}
        state.records=snapshot.records;state.revision=nextCheckpoint;
      }
      const committedOperations=new Set(state.records.map(r=>r.operationId));
      state.outbox=state.outbox.filter(row=>!(row.status==='acknowledged'&&row.receipt?.status==='accepted'&&row.receipt.revision<=state.revision)&&!committedOperations.has(row.operation.id));
    });
  }
  async pull(){const response=await fetch(`${this.base}/sync/snapshot`,{cache:'no-store'});if(!response.ok)throw new Error(`snapshot transport ${response.status}`);await this.apply(await response.json());this.onSynced?.();}
  sync():Promise<{synced:boolean;error?:string}>{
    if(this.flight){this.again=true;return this.flight;}
    this.flight=(async()=>{let result;do{this.again=false;result=await this.deliverPending();}while(this.again&&result.synced);return result;})().finally(()=>{this.flight=null;});return this.flight;
  }
  private async deliverPending(){
    for(const row of (await this.read()).outbox)if(row.status==='pending'){
      try{
        const response=await fetch(`${this.base}/sync/mutations`,{method:'POST',headers:{'content-type':'application/json'},body:canonical(row.operation)});
        if(!response.ok){let detail='';try{const body=await response.json() as {error?:string};if(body?.error)detail=`: ${body.error}`;}catch{}throw new Error(`save transport ${response.status}${detail}`);}
        const receipt=decodeReceipt(await response.json(),row.operation.id);
        await this.change(state=>{const current=state.outbox.find(r=>r.operation.id===row.operation.id);if(current){current.receipt=receipt;current.status=receipt.status==='accepted'?'acknowledged':'rejected';delete current.error;}});
      }catch(error){await this.change(state=>{const current=state.outbox.find(r=>r.operation.id===row.operation.id);if(current)current.error=String(error);});return {synced:false,error:String(error)};}
    }
    try{await this.pull();return {synced:true};}catch(error){return {synced:false,error:String(error)};}
  }
}
