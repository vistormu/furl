import {randomUUID} from 'node:crypto';
import type {ServerWebSocket} from 'bun';
import * as w from '../src/agent/wire';
import type {LiveLink,LinkReply} from '../src/mcp/live';
import {ConnectionLimitError,type ConnectionRow,type ConnectionStore} from './store';
type Peer={kind:'browser';device?:string;tab?:string;focused?:boolean;open?:string[];stamp?:number};
type Socket=ServerWebSocket<Peer>;
export function createRelay(options:{now?:()=>number;timeoutMs?:number;onRevoke?:(id:string)=>void;connections:ConnectionStore}){
 const now=options.now??Date.now,tabs=new Set<Socket>(),revoked=new Set<string>(),writes=new Map<string,Map<string,string>>();let stamp=0;
 const pending=new Map<string,{socket:Socket;connection:string;request:string;op:string;workspace?:string;done:(r:any)=>void;revoke:()=>void}>();
 const send=(s:Socket,f:unknown)=>s.send(JSON.stringify(f));
 const online=(d:string)=>[...tabs].filter(t=>t.data.device===d);
 const info=(r:ConnectionRow)=>({connection_id:r.id,access:r.access,label:r.label,created_at:r.created_at,last_used_at:r.last_used_at});
 const connectionsChanged=(d:string)=>{for(const t of online(d))send(t,{type:'connections',connections:options.connections.listConnections(d).map(info)});};
 const failure=(code:string,reason:string,workspace?:string):any=>({ok:false,error:{code,reason,message:reason,...(workspace?{workspace_id:workspace}:{})}});
 function revokeConnection(id:string){options.onRevoke?.(id);revoked.add(id);if(revoked.size>1000)revoked.delete(revoked.values().next().value!);writes.delete(id);for(const p of [...pending.values()])if(p.connection===id)p.revoke();}
 function link(row:ConnectionRow):LiveLink{return {access:row.access,get connection(){return online(row.device_id).length?'connected':'disconnected';},async call(command,requestId=randomUUID()):Promise<LinkReply>{
  if(revoked.has(row.id))return failure('access_denied','revoked');
  const admitted=w.admitCommand(command,row.access);if(!admitted.ok)return {ok:false,error:admitted.error};
  const c=admitted.command as any;
  if([...pending.values()].some(p=>p.connection===row.id&&p.request===requestId))return failure('invalid_input','duplicate_id');
  const all=online(row.device_id).sort((a,b)=>Number(b.data.focused)-Number(a.data.focused)||(b.data.stamp??0)-(a.data.stamp??0));
  if(!all.length)return failure('target_unavailable','device_offline');
  const ranked=[...all].sort((a,b)=>Number(b.data.open?.includes(c.workspace_id)??false)-Number(a.data.open?.includes(c.workspace_id)??false)||Number(b.data.focused)-Number(a.data.focused)||(b.data.stamp??0)-(a.data.stamp??0));
  const pin=w.isWriteOp(c.op)?writes.get(row.id)?.get(requestId):undefined;
  const chosen=c.op==='list_targets'?all:[all.find(t=>t.data.tab===pin)??ranked[0]!];
  return new Promise(resolve=>{
   const ids:string[]=[],replies=new Map<Socket,any>();let remaining=chosen.length,finished=false;
   const finish=(override?:any)=>{if(finished)return;finished=true;clearTimeout(timer);for(const id of ids)pending.delete(id);
    if(override)return resolve(override);
    if(c.op!=='list_targets'){const r=replies.values().next().value;return resolve(r??failure(w.isWriteOp(c.op)?'outcome_unknown':'target_unavailable','timeout',c.workspace_id));}
    const good=chosen.map(t=>replies.get(t)).filter(r=>r?.ok);if(!good.length)return resolve(failure('target_unavailable','timeout'));
    const workspaces=new Map<string,unknown>();for(const r of good)for(const x of r.result.workspaces)if(!workspaces.has(x.workspace_id))workspaces.set(x.workspace_id,x);
    resolve({ok:true,op:c.op,result:{workspaces:[...workspaces.values()],views:good.flatMap(r=>r.result.views),next_cursor:null}});
   };
   const timer=setTimeout(()=>finish(),options.timeoutMs??w.commandTimeoutMs);
   for(const t of chosen){const id=randomUUID();ids.push(id);pending.set(id,{socket:t,connection:row.id,request:requestId,op:c.op,workspace:c.workspace_id,done:r=>{replies.set(t,r);if(--remaining===0)finish();},revoke:()=>finish(w.isWriteOp(c.op)?{ok:false,error:{code:'outcome_unknown',message:'connection revoked',workspace_id:c.workspace_id}}:failure('access_denied','revoked'))});
    if(w.isWriteOp(c.op)){let pins=writes.get(row.id);if(!pins){pins=new Map();writes.set(row.id,pins);}pins.set(requestId,t.data.tab!);if(pins.size>1000)pins.delete(pins.keys().next().value!);}
    try{send(t,{type:'command',id,...c,request_id:requestId,grant_id:row.id,access:row.access});}catch{pending.get(id)?.done(failure(w.isWriteOp(c.op)?'outcome_unknown':'target_unavailable','tab_closed',c.workspace_id));}
   }
  });
 }};}
 return {link,connectionsChanged,revokeConnection,sweep(){},upgrade(request:Request,server:{upgrade:(r:Request,o:{data:Peer})=>boolean}){
  const u=new URL(request.url);if(u.pathname!==w.browserPath)return null;
  const proto=request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim(),host=request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()??u.host;
  const valid=request.headers.get('origin')===(proto?`${proto}://${host}`:u.origin);
  if(server.upgrade(request,{data:{kind:'browser',...(!valid?{tab:'__bad_origin__'}:{})}}))return undefined;
  return new Response('websocket required',{status:400});
 },websocket:{open(s:Socket){if(s.data.tab==='__bad_origin__')s.close(w.closeCodes.badOrigin);},message(s:Socket,raw:string|Buffer){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>w.maxFrameBytes){s.close(w.closeCodes.badFrame);return;}
  const decoded=w.decodeBrowserFrame(raw);if(!decoded.ok){s.close(w.closeCodes.badFrame);return;}const f=decoded.frame;
  if(f.type==='hello'&&!s.data.device){s.data.device=f.device_id;s.data.tab=f.tab_id;s.data.stamp=++stamp;tabs.add(s);send(s,{type:'connections',connections:options.connections.listConnections(f.device_id).map(info)});return;}
  if(!s.data.device){s.close(w.closeCodes.badFrame);return;}
  if(f.type==='presence'){s.data.focused=f.focused;s.data.open=f.open_workspaces;s.data.stamp=++stamp;return;}
  if(f.type==='connection_create'){try{const created=options.connections.createConnection(s.data.device,f.access,f.label??null,now());send(s,{type:'connection_created',id:f.id,token:created.token,...info(created.row)});connectionsChanged(s.data.device);}catch(e){if(!(e instanceof ConnectionLimitError))throw e;send(s,{type:'error',id:f.id,error:{code:'invalid_input',reason:'connection_limit',message:'this device already has 10 connections. revoke one first.'}});}return;}
  if(f.type==='connection_revoke'){if(options.connections.revokeConnection(s.data.device,f.connection_id))revokeConnection(f.connection_id);send(s,{type:'ack',id:f.id});connectionsChanged(s.data.device);return;}
  if(f.type==='reply'){const p=pending.get(f.id);if(p?.socket===s){if(f.op!==undefined&&f.op!==p.op)return;if(f.ok&&p.op==='list_targets'&&!w.results.list_targets.safeParse(f.result).success)return;const checked=w.decodeReply({...f,op:p.op});pending.delete(f.id);p.done(checked.ok?checked.frame:{ok:false,error:checked.error});}return;}
  s.close(w.closeCodes.badFrame);
 },close(s:Socket){tabs.delete(s);for(const [id,p] of [...pending])if(p.socket===s){pending.delete(id);p.done(failure(w.isWriteOp(p.op)?'outcome_unknown':'target_unavailable','tab_closed',p.workspace));}}}};
}
