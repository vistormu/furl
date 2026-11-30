import * as w from '../agent/wire';
import {PrivateStore} from './store';
import {inputs,type Tool} from './contract';
export class LiveClient {
 private socket?:WebSocket;
 private credential?:{grant_id:string;secret:string};
 private ready?:Promise<void>;
 private pending=new Map<string,{resolve:(v:any)=>void;timer:ReturnType<typeof setTimeout>;command:w.Command}>();
 access:w.Access='observe';
 connection:'connected'|'disconnected'='disconnected';
 constructor(private url:string,private code:string) {
  const u=new URL(url);if(u.protocol!=='wss:'&&!(u.protocol==='ws:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw new Error('live relay requires tls outside loopback');
 }
 connect():Promise<void>{
  if(this.ready)return this.ready;
  this.ready=new Promise((resolve,reject)=>{
   const s=new WebSocket(this.url);this.socket=s;let welcomed=false;
   const timer=setTimeout(()=>{s.close();reject(new Error('live connection timed out'));},w.commandTimeoutMs);
   s.onopen=()=>s.send(w.encodeFrame({v:1,type:'hello',auth:this.credential?{kind:'grant',...this.credential}:{kind:'code',code:this.code}}));
   s.onmessage=e=>{
    const parsed=typeof e.data==='string'?w.decodeRelayToAgent(e.data):null;
    if(!parsed?.ok){s.close(w.closeCodes.badFrame);return;}
    const f=parsed.frame as any;
    if(f.type==='welcome'){welcomed=true;clearTimeout(timer);if(f.secret)this.credential={grant_id:f.grant_id,secret:f.secret};this.code='';this.access=f.access;this.connection=f.device==='online'?'connected':'disconnected';resolve();}
    if(f.type==='device')this.connection=f.state==='online'?'connected':'disconnected';
    if(f.type==='reply'){
     const p=this.pending.get(f.id);if(!p)return;this.pending.delete(f.id);clearTimeout(p.timer);
     const checked=w.decodeReply(f);p.resolve(checked.ok?checked.frame:{ok:false,error:checked.error});
    }
    if(f.type==='error'&&!welcomed){clearTimeout(timer);reject(new Error('live authentication rejected'));}
    if(f.type==='revoked'){this.credential=undefined;this.connection='disconnected';}
   };
   s.onclose=()=>{clearTimeout(timer);this.ready=undefined;this.connection='disconnected';if(!welcomed)reject(new Error('live connection closed'));for(const p of this.pending.values()){clearTimeout(p.timer);p.resolve({ok:false,error:{code:w.isWriteOp(p.command.op)?'outcome_unknown':'target_unavailable',message:'live connection closed',...('workspace_id' in p.command?{workspace_id:p.command.workspace_id}:{})}});}this.pending.clear();};
   s.onerror=()=>{if(!welcomed)reject(new Error('live connection failed'));};
  });return this.ready;
 }
 async call(command:w.Command,requestId?:string):Promise<any>{
  const parsed=w.command.safeParse(command);
  if(!parsed.success)return {ok:false,error:{code:'invalid_input',message:'input cannot be represented by the live wire schema'}};
  try{await this.connect();}catch{return {ok:false,error:{code:'target_unavailable',message:'live connection unavailable'}};}
  const id=requestId??crypto.randomUUID();
  if(this.pending.has(id))return {ok:false,error:{code:'invalid_input',reason:'duplicate_id',message:'request already in flight'}};
  let frame:string;
  try{frame=w.encodeFrame({type:'command',id,...command});}catch{return {ok:false,error:{code:'invalid_input',message:'command frame too large'}};}
  if(this.socket?.readyState!==WebSocket.OPEN)return {ok:false,error:{code:'target_unavailable',message:'live connection unavailable'}};
  return new Promise(resolve=>{
   const timer=setTimeout(()=>{this.pending.delete(id);resolve({ok:false,error:{code:w.isWriteOp(command.op)?'outcome_unknown':'target_unavailable',reason:'timeout',message:'live reply timed out',...('workspace_id' in command?{workspace_id:command.workspace_id}:{})}});},w.commandTimeoutMs);
   this.pending.set(id,{resolve,timer,command});
   try{this.socket!.send(frame);}catch{clearTimeout(timer);this.pending.delete(id);resolve({ok:false,error:{code:'target_unavailable',message:'live command could not be sent'}});}
  });
 }
 close(){this.socket?.close();}
}
export class ToolRouter {
 constructor(readonly store=new PrivateStore(),readonly live?:LiveClient){}
 async call(name:string,raw:unknown):Promise<any>{
  const schemas=this.live?liveInputs:inputs;
  if(!Object.hasOwn(schemas,name))return {contract_version:1,error:{code:'invalid_input',message:'unknown tool'}};
  const parsed=(schemas as Record<string,z.ZodType>)[name]!.safeParse(raw);if(!parsed.success)return {contract_version:1,error:{code:'invalid_input',message:'input does not match tool schema'}};
  const a=parsed.data as any;
  if(name==='list_targets'){
   const local=this.store.call('list_targets',a) as any;
   if(!this.live||a.kind==='private')return local;
   const r=await this.live.call({op:'list_targets'});if(!r.ok)return a.kind==='live'?{contract_version:1,error:r.error}:local;
   return {contract_version:1,result:{targets:[...local.result.targets,...r.result.workspaces.map((x:any)=>({...x,target:x.workspace_id,label:x.name,kind:'live',access:this.live!.access,connection:this.live!.connection}))],views:r.result.views,next_cursor:null}};
  }
  if(this.live&&a.target&&!this.store.sessions.has(a.target)&&['inspect_cube','describe_puzzle','list_sequences','read_sequence',...w.writeOps].includes(name)){
   const {target,request_id,...args}=a;const command=w.command.safeParse({op:name,workspace_id:target,...args});
   if(!command.success)return {contract_version:1,error:{code:'invalid_input',message:'input cannot be represented by the live wire schema'}};
   const r=await this.live.call(command.data,request_id);
   if(!r.ok)return {contract_version:1,error:r.error};
   if(name==='describe_puzzle'){const local=this.store.call('describe_puzzle',{puzzle_id:r.result.puzzle_id}) as any;return {contract_version:1,result:{...r.result,...local.result,target}};}
   return {contract_version:1,result:{...r.result,target}};
  }
  if(w.isWriteOp(name)||name==='list_sequences'||name==='read_sequence')return {contract_version:1,error:{code:'unknown_id',message:'unknown live target'}};
  if(name==='describe_puzzle'&&a.target)return {contract_version:1,error:{code:'unknown_id',message:'unknown live target'}};
  return this.store.call(name as Tool,a);
 }
}

import {z} from 'zod';
import {outputs,liveInputs,results as privateResults} from './contract';
export {liveInputs};
const liveError=z.object({contract_version:z.literal(1),error:z.union([w.wireError,z.object({code:z.string(),message:z.string()}).passthrough()])});
const envelope=(schema:z.ZodType)=>z.union([z.object({contract_version:z.literal(1),result:schema}),liveError]);
export const liveOutputs:Record<string,z.ZodType>={...outputs,...Object.fromEntries(w.writeOps.map(op=>[op,envelope(w.results[op].extend({target:z.string()}))])),
 list_targets:envelope(z.object({targets:z.array(z.union([privateResults.list_targets.shape.targets.element,z.object({target:z.string(),workspace_id:z.string(),puzzle_id:z.string(),active_entry_id:z.string().nullable(),name:z.string(),label:z.string(),kind:z.literal('live'),access:w.access,connection:z.enum(['connected','disconnected'])})])),views:w.results.list_targets.shape.views.optional(),next_cursor:z.null()})),
 inspect_cube:envelope(z.union([privateResults.inspect_cube,w.results.inspect_cube.extend({target:z.string()})])),
 describe_puzzle:envelope(z.union([privateResults.describe_puzzle,w.results.describe_puzzle.extend({target:z.string(),puzzles:privateResults.describe_puzzle.shape.puzzles,next_cursor:z.null()})])),
 list_sequences:envelope(w.results.list_sequences.extend({target:z.string()})),
 read_sequence:envelope(w.results.read_sequence.extend({target:z.string()})),
};
