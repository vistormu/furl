// without a relay, browsers may log native handshake failures; retries back off to 60 s without application console output.
import {entrySource} from "../ui/helpers.ts";
import * as D from '../domain/index.ts';
import {loadWorkspaces, workspaceLibraryKey, projection, canonical, type Workspace, type StorageClient, type LocalState, type Entry} from '../storage/index.ts';
import {sections} from '../mcp/contract.ts';
import {command, opAccess, decodeRelayToBrowser, encodeFrame, browserPath, wireVersion, type Access, type RelayToBrowser, type BrowserToRelay} from './wire.ts';

export type LiveView = {
  workspace: Workspace; local: LocalState; entry?: Entry; expression: string;
  camera: number[]; position: D.PuzzleState; selected: string | null; labels: ReadonlyMap<string,string>;
  displayedRevision: string; valid: boolean; diagnostics: D.SequenceError[];
  playback: {step:number; length:number; direction:1|-1; playing:boolean; pending_turn:{index:number; move:D.Move}|null};
  editor: {inverse:boolean; simplify:boolean; analytics:boolean; speed:number};
};
const views = new Map<string, () => LiveView>();
export function registerAgentView(id: string, read: () => LiveView) {
  views.set(id, read); activeBridge?.presence();
  return () => { views.delete(id); activeBridge?.presence(); };
}
const bindings = (e?: Entry) => (e?.bindings ?? []).map(b => b.kind === 'local' ? b : {kind:'library' as const, alias:b.name, entry_id:b.targetId});
export class BrowserObserver {
  private revisions = new Map<string,{key:string; revision:string; displayed:string; displayToken?:string}>();
  constructor(readonly storage: Pick<StorageClient,'read'>, readonly tabId: string, readonly open = views, readonly workspaces = loadWorkspaces, readonly focused = () => document.hasFocus()) {}
  async handle(raw: Record<string,unknown>): Promise<BrowserToRelay> {
    const id = String(raw.id);
    const fail = (code: 'access_denied'|'invalid_input'|'unknown_id'|'target_unavailable', message:string, reason?: 'observe_grant'|'unknown_op'|'unsupported_in_v1'|'stale_cursor'|'no_open_view'): BrowserToRelay => ({type:'reply',id,ok:false,error:{code,message,...(reason ? {reason}:{}),...(typeof raw.workspace_id === 'string' ? {workspace_id:raw.workspace_id}: {})}});
    const op = String(raw.op);
    if (opAccess[op] === 'edit' && raw.access !== 'edit') return fail('access_denied','observe grant cannot write','observe_grant');
    const {type: _type,id:_id,request_id:_request,grant_id:_grant,access:_access,...args} = raw;
    if (!opAccess[op]) return fail('invalid_input','unknown operation','unknown_op');
    if (opAccess[op] === 'edit') return fail('invalid_input','writes are not supported','unsupported_in_v1');
    const parsed = command.safeParse(args);
    if (!parsed.success) return fail('invalid_input','invalid command');
    const a = parsed.data;
    // Await storage first; sample the live view only after the await, in one synchronous step.
    const stored = await this.storage.read();
    const workspaces = this.workspaces();
    if (a.op === 'list_targets') return {type:'reply',id,op:a.op,ok:true,result:{workspaces:workspaces.map(w=>({workspace_id:w.id,name:w.name,puzzle_id:w.puzzleId,active_entry_id:this.open.get(w.id)?.().entry?.name ? this.open.get(w.id)!().entry!.id : null})),views:[...this.open.keys()].map(workspace_id=>({tab_id:this.tabId,workspace_id,focused:this.focused()})),next_cursor:null}};
    const w = workspaces.find(w=>w.id===a.workspace_id);
    if (!w) return fail('unknown_id','workspace does not exist');
    const live = this.open.get(w.id)?.();
    const local = live?.local ?? stored;
    const library = projection(local).library.filter(e=>e.puzzle===workspaceLibraryKey(w));
    const p = D.getPuzzle(w.puzzleId)!;
    const position = live?.position ?? p.solvedState();
    const settings = {workspace:{name:w.name,background:w.background,default_view:w.defaultView,primitives:w.primitives},editor:live?.editor ?? {inverse:false,simplify:false,analytics:false,speed:1}};
    const diagnostics = (live?.diagnostics ?? []).map(d=>({...d,owner:w.id}));
    const view = live && (({workspace,local,...view})=>view)(live);
    const outbox = local.outbox.filter(row=>(row.operation.kind==='put' ? row.operation.entry.puzzle : row.operation.puzzle)===workspaceLibraryKey(w));
    const fingerprint = canonical({settings,library,outbox,notationFrame:live?.workspace.defaultView,view:view && {...view,labels:[...view.labels],playback:{...view.playback,pending_turn:null}}});
    let r = this.revisions.get(w.id);
    if (!r || r.key!==fingerprint) {
      const revision = crypto.randomUUID();
      const displayToken = live?.displayedRevision;
      const displayed = live && !live.valid ? (r && r.displayToken === displayToken ? r.displayed : live.displayedRevision) : revision;
      r = {key:fingerprint,revision,displayed,displayToken};
      this.revisions.set(w.id,r);
    }
    const base = {workspace_id:w.id,puzzle_id:w.puzzleId,revision:r.revision};
    const sync = (e:Entry) => {
      const rows = local.outbox.filter(o=>o.operation.kind==='put' && o.operation.entry.id===e.id);
      if (rows.some(o=>o.status==='rejected')) return 'rejected' as const;
      if (projection(local).blocked.some(b=>rows.some(o=>o.operation.id===b.operationId))) return 'blocked' as const;
      return rows.length ? 'pending' as const : 'saved' as const;
    };
    const compiled = (e:Entry) => D.compileLibrary(library.map(entrySource),e.id,{catalog:D.buildCatalog(p,w.primitives)});
    let result: unknown;
    if (a.op==='describe_puzzle') result={...base,notation_version:1,settings};
    if (a.op==='read_sequence') {
      const draft = a.entry.kind==='draft';
      const e = draft ? live?.entry : library.find(e=>e.id===(a.entry as {id:string}).id);
      if (!e) return fail('unknown_id','sequence does not exist');
      const c = compiled(e);
      result={...base,entry_id:e.name===null?null:e.id,is_draft:draft,name:e.name,expression:draft?live!.expression:e.expression,bindings:bindings(e),diagnostics:draft?diagnostics:c.ok?[]:c.errors.map(d=>({...d,owner:w.id})),notation_version:e.notation,sync:draft && !e.name?null:sync(e)};
    }
    if (a.op==='list_sequences') {
      let offset=0;
      if(a.cursor) {try {const c=JSON.parse(atob(a.cursor)); if(c.revision!==r.revision || c.workspace!==w.id || !Number.isInteger(c.offset) || c.offset<0) throw 0; offset=c.offset;} catch{return fail('invalid_input','cursor is stale','stale_cursor');}}
      const end=offset+(a.limit??100);
      result={...base,active:{entry_id:live?.entry?.name?live.entry.id:null,is_draft:!!live?.entry && !library.some(e=>JSON.stringify(e)===JSON.stringify(live.entry))},entries:library.slice(offset,end).map(e=>({id:e.id,name:e.name,status:compiled(e).ok?'valid':'invalid',sync:sync(e)})),next_cursor:end<library.length?btoa(JSON.stringify({revision:r.revision,workspace:w.id,offset:end})):null};
    }
    if (a.op==='inspect_cube') {
      const unavailable = live ? [] : ['selection','view','playback'];
      if(a.sections?.some(s=>unavailable.includes(s))) return fail('target_unavailable','workspace has no open view','no_open_view');
      const out:Record<string,unknown>={...base,active_entry_id:live?.entry?.name?live.entry.id:null,tab_id:live?this.tabId:null};
      if(!live && !a.sections) out.unavailable_sections=unavailable;
      const pieces=Object.entries(position).flatMap(([orbit,o])=>o.pieces.map((piece,slot)=>({id:`${orbit}:${piece}`,orbit,slot,orientation:o.orientation[slot]!}))).filter(x=>(!a.orbit||x.orbit===a.orbit)&&(!a.piece||x.id===a.piece)&&(a.slot===undefined||x.slot===a.slot));
      for(const s of a.sections??sections) {
        if(unavailable.includes(s)) continue;
        if(s==='position') out.position={solved:p.analyzeEffect(position).identity,orbits:position};
        if(s==='pieces') out.pieces=pieces;
        if(s==='stickers') out.stickers=pieces.flatMap(piece=>['U','D','L','R','F','B'].map(face=>p.describeSticker(`${piece.id}/${face}`)).filter(x=>x!==null).filter(x=>!a.sticker||x.id===a.sticker).map(x=>({id:x.id,piece_id:piece.id,label:live?.labels.get(x.id)??x.ariaLabel,color:x.colorHex,location:{slot:piece.slot,orientation:piece.orientation,face:x.face}})));
        if(s==='settings') out.settings=settings;
        if(s==='selection') out.selection={piece:live!.selected?p.describeSticker(live!.selected)?.pieceId??null:null,sticker:live!.selected};
        if(s==='playback') out.playback=live!.playback;
        if(s==='view') out.view={camera_pose:live!.camera,notation_frame:live!.workspace.defaultView,physical_rotation:[]};
        if(s==='editor') out.editor={expression:live?.expression??'',bindings:bindings(live?.entry),diagnostics,valid:live?.valid??true,displayed_revision:r.displayed};
      }
      result=out;
    }
    return {type:'reply',id,op:a.op,ok:true,result} as BrowserToRelay;
  }
}

export type PairingState = {connected:boolean; grants: Extract<RelayToBrowser,{type:'grants'}>['grants']; code?: Extract<RelayToBrowser,{type:'pair_code'}>; error?:string};
export class AgentBridge {
  state: PairingState={connected:false,grants:[]};
  listeners=new Set<()=>void>();
  private socket?: WebSocket;
  private retry?:ReturnType<typeof setTimeout>;
  private stopped=false;
  private retryDelay=2000;
  constructor(readonly observer:BrowserObserver, readonly deviceId:string, readonly socketFactory=(url:string)=>new WebSocket(url), readonly origin=location.href, readonly schedule:typeof setTimeout=setTimeout) { this.connect(); }
  private changed(){this.listeners.forEach(f=>f());}
  private send(frame:BrowserToRelay){if(this.socket?.readyState===1)this.socket.send(encodeFrame(frame));}
  presence=()=>this.send({type:'presence',focused:this.observer.focused(),open_workspaces:[...this.observer.open.keys()],active_workspace_id:[...this.observer.open.keys()][0]??null});
  private connect(){
    const url=new URL(browserPath,this.origin);url.protocol=url.protocol==='https:'?'wss:':'ws:';
    const socket=this.socket=this.socketFactory(url.href);
    socket.onopen=()=>{this.state.connected=true;this.send({type:'hello',v:wireVersion,device_id:this.deviceId,tab_id:this.observer.tabId});this.presence();this.changed();};
    socket.onmessage=event=>{const decoded=decodeRelayToBrowser(String(event.data));if(!decoded.ok){socket.close(4004);return;}const f=decoded.frame;this.retryDelay=2000;
      if(f.type==='command') void this.observer.handle(f).catch(():BrowserToRelay=>({type:'reply',id:f.id,ok:false,error:{code:'target_unavailable',message:'browser state could not be read'}})).then(reply=>{if(this.socket===socket && socket.readyState===1)socket.send(encodeFrame(reply));});
      if(f.type==='grants'){this.state.grants=f.grants;if(this.state.code && !f.pairings.some(p=>p.pairing_id===this.state.code!.pairing_id))delete this.state.code;this.changed();}
      if(f.type==='pair_code'){this.state.code=f;delete this.state.error;this.changed();}
      if(f.type==='error'){this.state.error=f.error.message;this.changed();}
    };
    socket.onerror=()=>{}; // reconnect on close; no application console output
    socket.onclose=()=>{this.state.connected=false;delete this.state.code;this.changed();if(!this.stopped){const schedule=this.schedule;this.retry=schedule(()=>this.connect(),this.retryDelay);this.retryDelay=Math.min(this.retryDelay*2,60000);}};
  }
  pair(access:Access){this.send({type:'pair_open',id:crypto.randomUUID(),access});}
  revoke(grant_id:string){this.send({type:'revoke',id:crypto.randomUUID(),grant_id});}
  dispose(){this.stopped=true;clearTimeout(this.retry);this.socket?.close();}
}
export let activeBridge:AgentBridge|undefined;
export async function startAgentBridge(storage:StorageClient){
  const local=await storage.read();
  activeBridge=new AgentBridge(new BrowserObserver(storage,crypto.randomUUID()),local.deviceId);
  window.addEventListener('focus',activeBridge.presence);window.addEventListener('blur',activeBridge.presence);
}
