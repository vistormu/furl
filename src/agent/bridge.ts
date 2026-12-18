// without a relay, browsers may log native handshake failures; retries back off to 60 s without application console output.
import {entrySource} from "../ui/helpers.ts";
import * as D from '../domain/index.ts';
import {compileGuideEmbeds} from '../domain/guide-embeds.ts';
import {guideTitleFromBody, type GuideRecord, loadWorkspaces, deleteWorkspace, putWorkspace, workspaceLibraryKey, projection, canonical, type Workspace, type StorageClient, type LocalState, type Entry} from '../storage/index.ts';
import {sections} from '../mcp/contract.ts';
import {admitCommand, canonicalBody, isWriteOp, observeCommand, opAccess, decodeRelayToBrowser, encodeFrame, browserPath, wireVersion, type ConnectionInfo, type Access, type RelayToBrowser, type BrowserToRelay, type Command, type WriteOp, type WireError} from './wire.ts';

export type WriteCommand = Extract<Command, {expected_revision:string}>;

async function guideRevision(guide:GuideRecord) {
  // A revision is stable across tabs and sync acknowledgements, including same-millisecond edits.
  const bytes=new TextEncoder().encode(JSON.stringify([guide.id,guide.updatedAt,guide.body]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}
const guideMetadata = async (guide:GuideRecord) => ({
  guide_id:guide.id,workspace_id:guide.workspaceId,title:guideTitleFromBody(guide.body)??'untitled',
  revision:await guideRevision(guide),
});
function guideEmbeds(body:string, workspace:Workspace, local:LocalState) {
  const library=projection(local).library.filter(entry=>entry.name!==null&&entry.puzzle===workspaceLibraryKey(workspace));
  return compileGuideEmbeds(body,workspace,library).map(embed=>({
    index:embed.index,kind:embed.kind,ok:embed.ok,diagnostics:embed.ok?[]:embed.diagnostics,
  }));
}
export type AgentActions = { execute(command:WriteCommand, entry?:Entry): Promise<void>|void };
export type LiveView = {
  actions?: AgentActions;
  workspace: Workspace; local: LocalState; entry?: Entry; expression: string;
  camera: number[]; position: D.PuzzleState; selected: string | null; labels: ReadonlyMap<string,string>;
  displayedRevision: string; valid: boolean; diagnostics: D.SequenceError[];
  playback: {step:number; length:number; direction:1|-1; playing:boolean; pending_turn:{index:number; move:D.Move}|null};
  editor: {inverse:boolean; simplify:D.SimplifyMode|null; mirror:string|null; analytics:boolean; speed:number};
};
const views = new Map<string, () => LiveView>();
export function registerAgentView(id: string, read: () => LiveView) {
  views.set(id, read); activeBridge?.presence();
  return () => { if (views.get(id) === read) { views.delete(id); activeBridge?.presence(); } };
}
const bindings = (e?: Entry) => (e?.bindings ?? []).map(b => b.kind === 'local' ? b : {kind:'library' as const, alias:b.name, entry_id:b.targetId});
/** Map wire names explicitly: wire-only keys must never enter the stored record. */
export function patchWorkspace(w:Workspace, patch:Extract<WriteCommand,{op:'update_settings'}>['patch']['workspace']):Workspace {
  return {...w, name:patch?.name??w.name, background:patch?.background??w.background,
    defaultView:patch?.default_view??w.defaultView, primitives:patch?.primitives??w.primitives};
}
function entrySync(local:LocalState,e:Entry) {
  const rows=local.outbox.filter(o=>o.operation.kind==='put'?o.operation.entry.id===e.id:o.operation.entryId===e.id);
  if(rows.some(o=>o.status==='rejected'))return 'rejected' as const;
  if(projection(local).blocked.some(b=>rows.some(o=>o.operation.id===b.operationId)))return 'blocked' as const;
  return rows.length?'pending' as const:'saved' as const;
}
function navigate(path:string){
  history.pushState(null,'',path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
function openGuide(path:string, mode:'read'|'edit') {
  navigate(path+(mode==='edit'?'?edit=1':''));
  if(mode==='edit')return;
  // The guide page selects edit for its untitled seed, even without the edit query.
  const watcher=new MutationObserver(()=>{
    if(location.pathname!==path){watcher.disconnect();clearTimeout(timeout);return;}
    const read=document.querySelector<HTMLButtonElement>('#guide-tab-read[aria-selected]');
    if(!read)return;
    watcher.disconnect();
    clearTimeout(timeout);
    if(read.getAttribute('aria-selected')==='false')read.click();
  });
  const timeout=setTimeout(()=>watcher.disconnect(),5000);
  watcher.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-selected']});
}
export class BrowserObserver {
  private receipts = new Map<string,{body:string; reply:BrowserToRelay}>();
  private writes = Promise.resolve();
  clearReceipts(){this.receipts.clear();}
  handle(raw:Record<string,unknown>):Promise<BrowserToRelay> {
    if (!isWriteOp(String(raw.op))) return this.observe(raw);
    const result = this.writes.then(()=>this.write(raw));
    this.writes = result.then(()=>{},()=>{});
    return result;
  }
  private revisions = new Map<string,{key:string; revision:string; displayed:string; displayToken?:string}>();
  constructor(readonly storage: Pick<StorageClient,'read'>, readonly tabId: string, readonly open = views, readonly workspaces = loadWorkspaces, readonly focused = () => document.hasFocus()) {}
  private async observe(raw: Record<string,unknown>, pendingWorkspace?:Workspace): Promise<BrowserToRelay> {
    const id = String(raw.id);
    const fail = (code: 'access_denied'|'invalid_input'|'unknown_id'|'target_unavailable', message:string, reason?: 'observe_grant'|'unknown_op'|'unsupported_in_v1'|'stale_cursor'|'no_open_view'): BrowserToRelay => ({type:'reply',id,ok:false,error:{code,message,...(reason ? {reason}:{}),...(typeof raw.workspace_id === 'string' ? {workspace_id:raw.workspace_id}: {})}});
    const op = String(raw.op);
    if (opAccess[op] === 'edit' && raw.access !== 'edit') return fail('access_denied','observe grant cannot write','observe_grant');
    const {type: _type,id:_id,request_id:_request,grant_id:_grant,access:_access,...args} = raw;
    if (!opAccess[op]) return fail('invalid_input','unknown operation','unknown_op');

    const parsed = observeCommand.safeParse(args);
    if (!parsed.success) return fail('invalid_input','invalid command');
    const a = parsed.data;
    if(a.op==='list_guides'||a.op==='read_guide'){
      const {guides}=await (this.storage as StorageClient).readGuides();
      if(a.op==='list_guides'){
        if(a.workspace_id!==undefined&&!this.workspaces().some(w=>w.id===a.workspace_id))
          return fail('unknown_id','workspace does not exist');
        const listed=guides.filter(g=>a.workspace_id===undefined||g.workspaceId===a.workspace_id);
        return {type:'reply',id,op:a.op,ok:true,result:{guides:await Promise.all(listed.map(async g=>({...await guideMetadata(g),updated_at:g.updatedAt}))),next_cursor:null}};
      }
      const guide=guides.find(g=>g.id===a.guide_id);
      if(!guide)return fail('unknown_id','guide does not exist');
      const local=await this.storage.read();
      const workspace=this.workspaces().find(w=>w.id===guide.workspaceId);
      if(!workspace)return fail('unknown_id','guide workspace does not exist');
      return {type:'reply',id,op:a.op,ok:true,result:{...await guideMetadata(guide),body:guide.body,
        updated_at:guide.updatedAt,embeds:guideEmbeds(guide.body,workspace,local)}};
    }
    // Await storage first; sample the live view only after the await, in one synchronous step.
    const stored = await this.storage.read();
    const workspaces = pendingWorkspace ? [pendingWorkspace] : this.workspaces();
    if (a.op === 'list_targets') return {type:'reply',id,op:a.op,ok:true,result:{workspaces:workspaces.map(w=>({workspace_id:w.id,name:w.name,puzzle_id:w.puzzleId,active_entry_id:this.open.get(w.id)?.().entry?.name ? this.open.get(w.id)!().entry!.id : null})),views:[...this.open.keys()].map(workspace_id=>({tab_id:this.tabId,workspace_id,focused:this.focused()})),next_cursor:null}};
    const w = workspaces.find(w=>w.id===a.workspace_id);
    if (!w) return fail('unknown_id','workspace does not exist');
    const live = this.open.get(w.id)?.();
    const local = live?.local ?? stored;
    const library = projection(local).library.filter(e=>e.puzzle===workspaceLibraryKey(w));
    const p = D.getPuzzle(w.puzzleId)!;
    const position = live?.position ?? p.solvedState();
    const settings = {workspace:{name:w.name,background:w.background,default_view:w.defaultView,primitives:w.primitives},editor:live?.editor ?? {inverse:false,simplify:null,mirror:null,analytics:false,speed:1}};
    const diagnostics = (live?.diagnostics ?? []).map(d=>({...d,owner:w.id}));
    const view = live && (({workspace,local,...view})=>view)(live);
    const outbox = local.outbox.filter(row=>(row.operation.kind==='put' ? row.operation.entry.puzzle : row.operation.puzzle)===workspaceLibraryKey(w));
    const fingerprint = canonical({settings,stickerColors:w.stickerColors,library,outbox,notationFrame:live?.workspace.defaultView,view:view && {...view,labels:[...view.labels],playback:{...view.playback,pending_turn:null}}});
    let r = this.revisions.get(w.id);
    if (!r || r.key!==fingerprint) {
      const revision = crypto.randomUUID();
      const displayToken = live?.displayedRevision;
      const displayed = live && !live.valid ? (r && r.displayToken === displayToken ? r.displayed : live.displayedRevision) : revision;
      r = {key:fingerprint,revision,displayed,displayToken};
      this.revisions.set(w.id,r);
    }
    const base = {workspace_id:w.id,puzzle_id:w.puzzleId,revision:r.revision};
    const sync = (e:Entry) => entrySync(local,e);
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
        if(s==='stickers') out.stickers=pieces.flatMap(piece=>['U','D','L','R','F','B'].map(face=>p.describeSticker(`${piece.id}/${face}`)).filter(x=>x!==null).filter(x=>!a.sticker||x.id===a.sticker).map(x=>({id:x.id,piece_id:piece.id,label:live?.labels.get(x.id)??x.ariaLabel,color:D.resolveStickerColor(x.face,x.colorHex,w.stickerColors),location:{slot:piece.slot,orientation:piece.orientation,face:x.face}})));
        if(s==='settings') out.settings=settings;
        if(s==='selection') out.selection={piece:live!.selected?p.describeSticker(live!.selected)?.pieceId??null:null,sticker:live!.selected};
        if(s==='playback') out.playback=live!.playback;
        if(s==='view') out.view={camera_pose:live!.camera,notation_frame:live!.workspace.defaultView,physical_rotation:null};
        if(s==='editor') out.editor={expression:live?.expression??'',bindings:bindings(live?.entry),diagnostics,valid:live?.valid??true,displayed_revision:r.displayed};
      }
      result=out;
    }
    return {type:'reply',id,op:a.op,ok:true,result} as BrowserToRelay;
  }
  private async write(raw:Record<string,unknown>):Promise<BrowserToRelay> {
    const id=String(raw.id), request_id=String(raw.request_id), key=JSON.stringify([raw.grant_id,request_id]);
    const fail=(error:WireError):BrowserToRelay=>({type:'reply',id,ok:false,error:{...error,...(typeof raw.workspace_id==='string'?{workspace_id:raw.workspace_id}:{})}});
    const {type,id:_id,request_id:_request,grant_id,access,...args}=raw;
    const admitted=admitCommand(args,access==='edit'?'edit':'observe');
    if(!admitted.ok)return fail(admitted.error);
    const a=admitted.command as Extract<Command,{op:WriteOp}>, body=canonicalBody(args), old=this.receipts.get(key);
    if(old){if(old.body!==body)return fail({code:'request_id_reused',message:'request id has another body'});const reply=structuredClone(old.reply) as any;reply.id=id;if(reply.result.receipt)reply.result.receipt.replayed=true;return reply;}
    const finish=(result:unknown):BrowserToRelay=>{
      const reply={type:'reply',id,op:a.op,ok:true,result} as BrowserToRelay;
      this.receipts.set(key,{body,reply});
      const keys=[...this.receipts.keys()].filter(k=>JSON.parse(k)[0]===grant_id);
      if(keys.length>1000)this.receipts.delete(keys[0]!);
      return reply;
    };
    if(a.op==='write_guide'||a.op==='delete_guide'||a.op==='open_guide'){
      const storage=this.storage as StorageClient;
      const run=async():Promise<BrowserToRelay>=>{
        const {guides}=await storage.readGuides();
        const guide=guides.find(g=>g.id===a.guide_id);
        if(a.guide_id!==undefined&&!guide)return fail({code:'unknown_id',message:'guide does not exist'});
        const path=guide&&'/guides/'+guide.id;
        if(a.op==='open_guide'){
          const mode=a.mode??'read';
          openGuide(path!,mode);
          // Opening has no caller-supplied receipt.
          return {type:'reply',id,op:a.op,ok:true,result:{guide_id:a.guide_id,mode,opened:true}};
        }
        if(a.expected_revision!==undefined){
          if(!guide)return fail({code:'invalid_input',message:'a new guide has no revision'});
          const revision=await guideRevision(guide);
          if(a.expected_revision!==revision)return fail({code:'revision_conflict',message:'guide changed',revision});
        }
        const receipt={request_id,replayed:false};
        if(a.op==='delete_guide'){
          try {
            if(!await storage.deleteGuide(a.guide_id))return fail({code:'unknown_id',message:'guide does not exist'});
          } catch {return fail({code:'target_unavailable',reason:'storage_failed',message:'local save failed'});}
          const reply=finish({guide_id:a.guide_id,deleted:true,receipt});
          if(globalThis.location?.pathname===path)navigate('/guides');
          return reply;
        }
        const title=guideTitleFromBody(a.body);
        if(title===null)return fail({code:'invalid_input',field:'body',message:'guide needs a leading # Title heading'});
        if(guide&&a.workspace_id!==undefined&&guide.workspaceId!==a.workspace_id)
          return fail({code:'invalid_input',message:'guide workspace is immutable'});
        const workspaceId=guide?.workspaceId??a.workspace_id;
        if(workspaceId===undefined)return fail({code:'invalid_input',message:'target is required when creating a guide'});
        const workspace=this.workspaces().find(w=>w.id===workspaceId);
        if(!workspace)return fail({code:'unknown_id',message:'workspace does not exist'});
        const embeds=guideEmbeds(a.body,workspace,await storage.read());
        const updated:GuideRecord={id:guide?.id??crypto.randomUUID(),workspaceId,body:a.body,
          updatedAt:Math.max(Date.now(),Math.min((guide?.updatedAt??0)+1,Number.MAX_SAFE_INTEGER))};
        const metadata=await guideMetadata(updated);
        try {await storage.saveGuide(updated);}
        catch {return fail({code:'target_unavailable',reason:'storage_failed',message:'local save failed'});}
        const reply=finish({...metadata,receipt,embeds});
        if(a.open)openGuide('/guides/'+updated.id,'read');
        return reply;
      };
      // Check and save under one lock for agent mutations, including writes routed to different tabs.
      return a.op==='open_guide'?run():navigator.locks.request('furl.agent_guides',run);
    }
    if(a.op==='create_workspace'){
      const puzzle=D.getPuzzle(a.puzzle_id);
      if(!puzzle)return fail({code:'invalid_input',message:'unknown puzzle'});
      const workspace_id=crypto.randomUUID(), name=a.name?.trim()||puzzle.defaultWorkspaceName;
      const workspace = {id:workspace_id,puzzleId:puzzle.id,name,background:puzzle.defaultBackground,defaultView:puzzle.defaultView,primitives:[...puzzle.defaultPrimitives]};
      const snapshot=await this.observe({id,op:'describe_puzzle',workspace_id},workspace);
      if(snapshot.type!=='reply'||!snapshot.ok)return snapshot;
      try { await putWorkspace(workspace); }
      catch { return fail({code:'target_unavailable',reason:'storage_failed',message:'local save failed'}); }
      const reply=finish({workspace_id,puzzle_id:puzzle.id,name,revision:(snapshot.result as {revision:string}).revision,active_entry_id:null});
      if(a.open)navigate('/workspace/'+workspace_id);
      return reply;
    }
    if(a.op==='delete_workspace'){
      const removed = deleteWorkspace(a.workspace_id);
      if (!removed) return fail({code:'unknown_id',message:'workspace does not exist'});
      try { await removed.committed; }
      catch { return fail({code:'target_unavailable',reason:'storage_failed',message:'local save failed'}); }
      this.revisions.delete(a.workspace_id);
      const path='/workspace/'+a.workspace_id;
      const reply=finish({workspace_id:a.workspace_id,deleted:true});
      if(globalThis.location?.pathname===path||globalThis.location?.pathname===path+'/settings')navigate('/collection');
      return reply;
    }
    // Live revision checks and action dispatch share a synchronous section.
    // Unopened workspaces re-read storage below before validating entry references.
    const stored=await this.storage.read();
    const snapshot=await this.observe({id,op:'inspect_cube',workspace_id:a.workspace_id,access:'observe'});
    if(snapshot.type!=='reply'||!snapshot.ok)return snapshot;
    const before=structuredClone((snapshot as any).result);
    if(!(a.op==='playback'&&a.action.kind==='pause')&&before.revision!==a.expected_revision)return fail({code:'revision_conflict',message:'workspace changed',revision:before.revision});
    const w=this.workspaces().find(w=>w.id===a.workspace_id)!;
    const live=this.open.get(w.id)?.(), local=live?.local??await this.storage.read();
    const all=projection(local).library, library=all.filter(e=>e.puzzle===workspaceLibraryKey(w));
    const needsView=a.op==='open_sequence'||a.op==='playback'||a.op==='write_sequence'&&a.destination.kind!=='entry'||a.op==='update_settings'&&(!!a.patch.editor||!!a.patch.view);
    if(needsView&&!live?.actions)return fail({code:'target_unavailable',reason:'no_open_view',message:'workspace has no open view'});
    let entry:Entry|undefined;
    if(a.op==='write_sequence'){
      const existing=a.destination.kind==='draft'?live?.entry:a.destination.kind==='entry'?library.find(e=>e.id===(a.destination as {id:string}).id):undefined;
      if(a.destination.kind!=='new'&&!existing)return fail({code:'unknown_id',message:'sequence does not exist'});
      entry={...(existing??{version:1,id:crypto.randomUUID(),puzzle:workspaceLibraryKey(w),notation:1,name:null,bindings:[]}),expression:a.expression};
      if(a.name!==undefined){
        if(a.destination.kind!=='new'&&!a.name.trim())return fail({code:'invalid_input',field:'name',message:'name must not be empty'});
        entry.name=a.name.trim()||null;
      }
      if(a.bindings){
        for(const b of a.bindings)if(b.kind==='library'&&!library.some(e=>e.id===b.entry_id))return fail({code:all.some(e=>e.id===b.entry_id)?'incompatible_puzzle':'unknown_id',entry_id:b.entry_id,message:'binding is outside workspace library'});
        entry.bindings=a.bindings.map(b=>b.kind==='local'?b:{kind:'saved',name:b.alias,targetId:b.entry_id});
      }
    }
    if(a.op==='open_sequence'||a.op==='delete_sequence'){
      entry=library.find(e=>e.id===a.entry_id);
      if(!entry)return fail({code:'unknown_id',entry_id:a.entry_id,message:'sequence does not exist'});
      if(a.op==='delete_sequence'){
        const dependent_ids=library.filter(e=>e.id!==entry!.id&&e.bindings.some(b=>b.kind==='saved'&&b.targetId===entry!.id)).map(e=>e.id);
        if(dependent_ids.length)return fail({code:'dependency_conflict',entry_id:entry.id,dependent_ids,message:'sequence is used by other entries'});
      }
    }
    if(a.op==='playback'&&a.action.kind==='seek'&&a.action.step>live!.playback.length)return fail({code:'invalid_input',reason:'out_of_range',message:'step is outside timeline'});
    if(a.op==='update_settings'){
      const p=D.getPuzzle(w.puzzleId)!, patch=a.patch, fields=Object.entries(patch).flatMap(([g,v])=>Object.keys(v??{}).map(k=>g+'.'+k));
      if(!fields.length)return fail({code:'invalid_input',reason:'empty_patch',message:'patch has no fields'});
      let field:string|undefined;
      const ws=patch.workspace;
      if(ws?.name!==undefined&&(!ws.name.trim()||ws.name.length>60))field='workspace.name';
      else if(ws?.background!==undefined&&!/^#[0-9a-f]{6}$/i.test(ws.background))field='workspace.background';
      else if(ws?.default_view!==undefined&&!p.views.some(v=>v.id===ws.default_view))field='workspace.default_view';
      else if(ws?.primitives&&(ws.primitives.length>40||ws.primitives.some((v,i,arr)=>!D.isPrimitiveSymbol(v.symbol)||!D.legalMove(p,v.move)||arr.findIndex(x=>x.symbol===v.symbol)!==i)))field='workspace.primitives';
      else if(patch.editor?.mirror!==undefined&&patch.editor.mirror!==null&&!D.getMirrorPlane(p,patch.editor.mirror,ws?.default_view??w.defaultView))field='editor.mirror';
      else if(patch.editor?.speed!==undefined&&!(D.PLAYBACK_SPEEDS as readonly number[]).includes(patch.editor.speed))field='editor.speed';
      else if(patch.view?.camera_pose)field='view.camera_pose';
      else if(patch.view?.selection){const sel=patch.view.selection;const sticker=sel.sticker?p.describeSticker(sel.sticker):null;const pieces=Object.entries(p.solvedState()).flatMap(([o,v])=>v.pieces.map(n=>o+':'+n));if(sel.piece&&(!sel.sticker||!pieces.includes(sel.piece))||sel.sticker&&(!sticker||sel.piece!==sticker.pieceId))field='view.selection';}
      if(field)return fail({code:'invalid_input',field,message:'invalid setting'});
    }
    try {
      if(live?.actions) await live.actions.execute(a,entry);
      else if(a.op==='write_sequence')await (this.storage as StorageClient).saveEntry(entry!);
      else if(a.op==='delete_sequence')await (this.storage as StorageClient).deleteEntry(entry!.id,entry!.puzzle);
      else if(a.op==='update_settings')await putWorkspace(patchWorkspace(w,a.patch.workspace));
    } catch {return fail({code:'target_unavailable',reason:'storage_failed',message:'local save failed'});}
    const savedLocal=this.open.get(w.id)?.().local??await this.storage.read();
    const after=await this.observe({id,op:'inspect_cube',workspace_id:w.id,access:'observe'}) as any;
    const now=after.result, current=this.open.get(w.id)?.();
    const base={workspace_id:w.id,puzzle_id:w.puzzleId,revision:now.revision,receipt:{request_id,replayed:false}};
    const save={local:entry?.name===null?'draft':'saved',sync:entry?.name===null?null:entry?entrySync(savedLocal,entry):'pending'};
    let result:unknown;
    if(a.op==='write_sequence'){
      const c=D.compileLibrary([...library.filter(e=>e.id!==entry!.id),entry!].map(entrySource),entry!.id,{catalog:D.buildCatalog(D.getPuzzle(w.puzzleId)!,w.primitives)});
      result={...base,entry_id:entry!.name?entry!.id:null,is_draft:!entry!.name,name:entry!.name,valid:current?.entry?.id===entry!.id?current.valid:c.ok,diagnostics:current?.entry?.id===entry!.id?current.diagnostics.map(d=>({...d,owner:w.id})):c.ok?[]:c.errors.map(d=>({...d,owner:w.id})),notation_version:1,cursor:current?{step:current.playback.step,length:current.playback.length}:null,save};
    }
    if(a.op==='open_sequence')result={...base,entry_id:entry!.id,name:entry!.name,playback:now.playback};
    if(a.op==='delete_sequence')result={...base,entry_id:entry!.id,save};
    if(a.op==='playback')result={...base,playback:now.playback};
    if(a.op==='update_settings')result={...base,settings:now.settings,applied:Object.entries(a.patch).flatMap(([g,v])=>Object.keys(v??{}).filter(k=>canonical(g==='view'?(before as any)[k]:(before.settings as any)[g][k])!==canonical(g==='view'?(now as any)[k]:(now.settings as any)[g][k])).map(k=>({field:g+'.'+k,scope:g==='workspace'?'workspace':'view'}))),save:a.patch.workspace?{local:'saved',sync:'pending'}:null};
    return finish(result);
  }

}

export type ConnectionsState = {connected:boolean; connections:ConnectionInfo[]; created?:Extract<RelayToBrowser,{type:"connection_created"}>; error?:string};
export class AgentBridge {
  state: ConnectionsState={connected:false,connections:[]};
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
      if(f.type==='connections'){this.state.connections=f.connections;this.changed();}
      if(f.type==='connection_created'){this.state.created=f;delete this.state.error;this.changed();}
      if(f.type==='error'){this.state.error=f.error.message;this.changed();}
    };
    socket.onerror=()=>{}; // reconnect on close; no application console output
    socket.onclose=()=>{this.observer.clearReceipts();this.state.connected=false;delete this.state.created;this.changed();if(!this.stopped){const schedule=this.schedule;this.retry=schedule(()=>this.connect(),this.retryDelay);this.retryDelay=Math.min(this.retryDelay*2,60000);}};
  }
  createConnection(access:Access,label?:string){delete this.state.error;this.send({type:'connection_create',id:crypto.randomUUID(),access,...(label?{label}:{})});this.changed();}
  revokeConnection(connection_id:string){this.send({type:'connection_revoke',id:crypto.randomUUID(),connection_id});}
  dismissCreated(){delete this.state.created;this.changed();}
  dispose(){this.dismissCreated();this.stopped=true;clearTimeout(this.retry);this.socket?.close();}
}
export let activeBridge:AgentBridge|undefined;
/** Local bearer for managing agent connections; never use the public sync identity. */
export function agentDeviceId(storage:Pick<Storage,'getItem'|'setItem'>=localStorage){
  const key='furl.agent_device_id';
  let id=storage.getItem(key);
  if(!id){id=crypto.randomUUID();storage.setItem(key,id);}
  return id;
}
export async function startAgentBridge(storage:StorageClient){
  const deviceId=await navigator.locks.request('furl.agent_device_id',()=>agentDeviceId());
  activeBridge=new AgentBridge(new BrowserObserver(storage,crypto.randomUUID()),deviceId);
  window.addEventListener('focus',activeBridge.presence);window.addEventListener('blur',activeBridge.presence);
}
