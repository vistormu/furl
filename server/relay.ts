import {createHash, randomBytes, randomUUID} from 'node:crypto';
import type {ServerWebSocket} from 'bun';
import * as w from '../src/agent/wire';
type Peer = {kind:'browser'|'agent'; device?:string; tab?:string; grant?:string; focused?:boolean; open?:string[]; stamp?:number};
type Socket = ServerWebSocket<Peer>;
type Grant = {id:string; device:string; hash:string; access:w.Access; name:string|null; created:number; socket?:Socket; revoked?:boolean; writes?:Map<string,string>};
export function createRelay(options:{now?:()=>number;timeoutMs?:number}={}) {
 const now=options.now??Date.now, tabs=new Set<Socket>(), grants=new Map<string,Grant>();
 const codes=new Map<string,{device:string;access:w.Access;expires:number;id:string;used?:boolean}>();
 const failed=new Map<string,number[]>();
 const pending=new Map<string,{socket:Socket;agent:Socket;request:string;op:string;workspace?:string;done:(frame:any)=>void}>();
 const sweep=()=>{
  const time=now();
  for(const [key,c] of codes)if(c.expires<=time)codes.delete(key);
  for(const [ip,times] of failed){const recent=times.filter(t=>time-t<60000);if(recent.length)failed.set(ip,recent);else failed.delete(ip);}
  return {codes:codes.size,failed:failed.size};
 };
 let stamp=0;
 const send=(s:Socket,f:unknown)=>s.send(JSON.stringify(f));
 const online=(d:string)=>[...tabs].filter(t=>t.data.device===d);
 const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
 const broadcast=(d:string)=>{for(const t of online(d))send(t,{type:'grants',grants:[...grants.values()].filter(g=>g.device===d&&!g.revoked).map(g=>({grant_id:g.id,access:g.access,state:g.socket?'connected':'disconnected',client_name:g.name,created_at:g.created})),pairings:[...codes.values()].filter(c=>c.device===d&&!c.used&&c.expires>now()).map(c=>({pairing_id:c.id,access:c.access,expires_at:c.expires}))});};
 const state=(d:string)=>{for(const g of grants.values())if(g.device===d&&g.socket)send(g.socket,{type:'device',state:online(d).length?'online':'offline'});};
 const error=(s:Socket,reason:string)=>{send(s,{type:'error',error:{code:'access_denied',reason,message:'authentication rejected'}});s.close(w.closeCodes.badAuth);};
 const fail=(s:Socket,id:string,code:string,reason:string)=>send(s,{type:'reply',id,ok:false,error:{code,reason,message:reason}});
 function command(s:Socket,f:any){
  const g=grants.get(s.data.grant!);
  if(!g||g.revoked){fail(s,f.id,'access_denied','revoked');s.close(w.closeCodes.badAuth);return;}
  const admitted=w.admitCommand(f.args,g.access);
  if(!admitted.ok){send(s,{type:'reply',id:f.id,ok:false,error:admitted.error});return;}
  f={type:'command',id:f.id,...admitted.command};
  if([...pending.values()].some(p=>p.agent===s&&p.request===f.id))return fail(s,f.id,'invalid_input','duplicate_id');
  const all=online(g.device).sort((a,b)=>Number(b.data.focused)-Number(a.data.focused)||(b.data.stamp??0)-(a.data.stamp??0));
  if(!all.length)return fail(s,f.id,'target_unavailable','device_offline');
  const ranked=[...all].sort((a,b)=>Number(b.data.open?.includes(f.workspace_id)??false)-Number(a.data.open?.includes(f.workspace_id)??false)||Number(b.data.focused)-Number(a.data.focused)||(b.data.stamp??0)-(a.data.stamp??0));
  const pinned=w.isWriteOp(f.op)?g.writes?.get(f.id):undefined;
  const chosen=f.op==='list_targets'?all:[all.find(t=>t.data.tab===pinned)??ranked[0]!];
  const replies=new Map<Socket,any>();let remaining=chosen.length;let finished=false;
  const ids:string[]=[];
  const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);for(const id of ids)pending.delete(id);if(g.revoked||g.socket!==s)return;
   if(f.op!=='list_targets'){const r=replies.values().next().value;if(r)send(s,{...r,id:f.id});else send(s,{type:'reply',id:f.id,ok:false,error:{code:w.isWriteOp(f.op)?'outcome_unknown':'target_unavailable',reason:'timeout',message:'timeout',workspace_id:f.workspace_id}});return;}
   const good=chosen.map(t=>replies.get(t)).filter(r=>r?.ok);
   if(!good.length)return fail(s,f.id,'target_unavailable','timeout');
   const workspaces=new Map<string,unknown>();for(const r of good)for(const x of r.result.workspaces)if(!workspaces.has(x.workspace_id))workspaces.set(x.workspace_id,x);
   send(s,{type:'reply',id:f.id,op:f.op,ok:true,result:{workspaces:[...workspaces.values()],views:good.flatMap(r=>r.result.views),next_cursor:null}});
  };
  const timer=setTimeout(finish,options.timeoutMs??w.commandTimeoutMs);
  for(const t of chosen){const id=randomUUID();ids.push(id);pending.set(id,{socket:t,agent:s,request:f.id,op:f.op,workspace:f.workspace_id,done:r=>{replies.set(t,r);if(--remaining===0)finish();}});send(t,{...f,id,request_id:f.id,grant_id:g.id,access:g.access});if(w.isWriteOp(f.op)){g.writes??=new Map();if(!pinned||!all.some(t=>t.data.tab===pinned))g.writes.set(f.id,t.data.tab!);if(g.writes.size>1000)g.writes.delete(g.writes.keys().next().value!);}}
 }
 return {
  sweep,
  upgrade(request:Request,server:{upgrade:(r:Request,o:{data:Peer})=>boolean}){
   const u=new URL(request.url);if(u.pathname!==w.agentPath&&u.pathname!==w.browserPath)return null;
   const kind=u.pathname===w.browserPath?'browser':'agent';
   // origin rejection uses the wire close code after upgrade.
   const proto=request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
   const host=request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()??u.host;
   const origin=proto?`${proto}://${host}`:u.origin;
   const valid=kind==='browser'?request.headers.get('origin')===origin:!request.headers.has('origin');
   if(server.upgrade(request,{data:{kind,...(!valid?{tab:'__bad_origin__'}:{})}}))return undefined;
   return new Response('websocket required',{status:400});
  },
  websocket:{
   open(s:Socket){if(s.data.tab==='__bad_origin__')s.close(w.closeCodes.badOrigin);},
   message(s:Socket,raw:string|Buffer){
    if(typeof raw!=='string'||Buffer.byteLength(raw)>w.maxFrameBytes){s.close(w.closeCodes.badFrame);return;}
    const decoded=s.data.kind==='browser'?w.decodeBrowserFrame(raw):w.decodeAgentEnvelope(raw);
    if(!decoded.ok){s.close(w.closeCodes.badFrame);return;}const f=decoded.frame as any;
    // Preserve the immediate expiry diagnostic while removing expired records.
    const expiredCode=f.type==='hello'&&f.auth?.kind==='code'?codes.get(hash(f.auth.code)):undefined;
    sweep();
    if(s.data.kind==='browser'){
     if(f.type==='hello'&&!s.data.device){s.data.device=f.device_id;s.data.tab=f.tab_id;s.data.stamp=++stamp;tabs.add(s);broadcast(f.device_id);if(online(f.device_id).length===1)state(f.device_id);return;}
     if(!s.data.device){s.close(w.closeCodes.badFrame);return;}
     if(f.type==='presence'){s.data.focused=f.focused;s.data.open=f.open_workspaces;s.data.stamp=++stamp;return;}
     if(f.type==='pair_open'){
      for(const [k,c] of codes)if(c.device===s.data.device)codes.delete(k);
      const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code='';for(const byte of randomBytes(8))code+=alphabet[byte%32];
      const c={device:s.data.device,access:f.access,expires:now()+w.codeTtlMs,id:randomUUID()};codes.set(hash(code),c);
      send(s,{type:'pair_code',id:f.id,code,pairing_id:c.id,access:c.access,expires_at:c.expires});broadcast(c.device);return;
     }
     if(f.type==='revoke'){const g=grants.get(f.grant_id);if(g?.device===s.data.device){g.revoked=true;g.writes?.clear();if(g.socket){send(g.socket,{type:'revoked',grant_id:g.id});g.socket.close(w.closeCodes.revoked);g.socket=undefined;}for(const [id,p] of pending)if(p.agent.data.grant===g.id)pending.delete(id);}send(s,{type:'ack',id:f.id});broadcast(s.data.device);return;}
     if(f.type==='reply'){const p=pending.get(f.id);if(p?.socket===s){
      if(f.op!==undefined&&f.op!==p.op)return;
      if(f.ok&&p.op==='list_targets'&&!w.results.list_targets.safeParse(f.result).success)return;
      pending.delete(f.id);p.done(f);}return;}
    }else{
     if(f.type==='hello'&&!s.data.grant){let g:Grant|undefined,secret:string|undefined;
      if(f.auth.kind==='code'){
       const ip=s.remoteAddress??'', recent=failed.get(ip)??[];
       const c=codes.get(hash(f.auth.code))??expiredCode;let reason=recent.length>=5?'bad_code':!c?'bad_code':c.used?'used_code':c.expires<=now()?'expired_code':null;
       if(reason){recent.push(now());failed.set(ip,recent);error(s,reason);return;}
       c!.used=true;secret=randomBytes(32).toString('base64url');g={id:randomUUID(),device:c!.device,hash:hash(secret),access:c!.access,name:f.auth.client_name??null,created:now()};grants.set(g.id,g);
      }else{g=grants.get(f.auth.grant_id);if(!g||g.hash!==hash(f.auth.secret)){error(s,'bad_grant');return;}if(g.revoked){error(s,'revoked');return;}}
      g.socket?.close(w.closeCodes.replaced);g.socket=s;s.data.grant=g.id;
      send(s,{v:1,type:'welcome',grant_id:g.id,access:g.access,device_id:g.device,device:online(g.device).length?'online':'offline',...(secret?{secret}:{})});broadcast(g.device);return;
     }
     if(f.type==='command'&&s.data.grant){command(s,f);return;}
    }
    s.close(w.closeCodes.badFrame);
   },
   close(s:Socket){if(tabs.delete(s)){for(const [id,p] of pending)if(p.socket===s){pending.delete(id);p.done({type:'reply',id,ok:false,error:{code:w.isWriteOp(p.op)?'outcome_unknown':'target_unavailable',reason:'tab_closed',message:'tab closed',workspace_id:p.workspace}});}if(s.data.device&&!online(s.data.device).length)state(s.data.device);}
    if(s.data.grant){const g=grants.get(s.data.grant);if(g?.socket===s){g.socket=undefined;broadcast(g.device);}for(const [id,p] of pending)if(p.agent===s)pending.delete(id);}
   },
  },
 };
}
