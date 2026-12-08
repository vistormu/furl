import * as w from '../agent/wire';
import {PrivateStore} from './store';
import {guideInputs,inputs,type Tool} from './contract';
export type LinkReply = {ok:true;op:string;result:any}|{ok:false;error:w.WireError};
export type LiveLink = {readonly access:w.Access;readonly connection:'connected'|'disconnected';call(command:w.Command,requestId?:string):Promise<LinkReply>};
const guideTools=Object.keys(guideInputs) as (keyof typeof guideInputs)[];
export const hostedTools:readonly string[]=['list_targets','describe_puzzle','inspect_cube','list_sequences','read_sequence','list_guides','read_guide',...w.writeOps,'create_session','apply_sequence','close_session','evaluate_sequences'];
export class ToolRouter {
 constructor(readonly store=new PrivateStore(),readonly live?:LiveLink){}
 async call(name:string,raw:unknown):Promise<any>{
  const schemas = this.live ? liveInputs : inputs;
  if(!Object.hasOwn(schemas,name))return {contract_version:1,error:{code:'invalid_input',message:'unknown tool'}};
  if(this.live&&w.isWriteOp(name)&&this.live.access==='observe')return {contract_version:1,error:{code:'access_denied',reason:'observe_grant',message:'observe grant cannot write'}};
  const parsed=(schemas as Record<string,z.ZodType>)[name]!.safeParse(raw);if(!parsed.success)return {contract_version:1,error:{code:'invalid_input',message:'input does not match tool schema'}};
  const a=parsed.data as any;
  // Hosted scratch handles remain distinguishable from live workspaces after restart.
  const prefix='private:';
  const hostedTarget=(s:any)=>({...s,target:prefix+s.target,...(s.workspace_id?{workspace_id:prefix+s.workspace_id}:{})});
  if(this.live && a.target?.startsWith(prefix)){
   const target=a.target.slice(prefix.length);
   if(name==='describe_puzzle'){
    const listed=this.store.call('list_targets',{}) as any;
    if(listed.error)return listed;
    const session=listed.result.targets.find((item:{target:string})=>item.target===target);
    if(!session)return {contract_version:1,error:{code:'unknown_id',message:'unknown private target'}};
    return this.store.call('describe_puzzle',{puzzle_id:session.puzzle_id});
   }
   if(!['inspect_cube','apply_sequence','close_session','evaluate_sequences'].includes(name))return {contract_version:1,error:{code:'unknown_id',message:'unknown live target'}};
   const reply=this.store.call(name as Tool,{...a,target}) as any;
   return reply.error||name==='evaluate_sequences'?reply:{...reply,result:hostedTarget(reply.result)};
  }
  if(this.live && Object.hasOwn(guideInputs,name)){
   const {target,request_id,...args}=a;
   if(name==='write_guide'&&a.guide_id===undefined&&target===undefined)
    return {contract_version:1,error:{code:'invalid_input',message:'target is required when creating a guide'}};
   const command=w.command.safeParse({op:name,...args,...(target===undefined?{}:{workspace_id:target})});
   if(!command.success)return {contract_version:1,error:{code:'invalid_input',message:'input cannot be represented by the live wire schema'}};
   const r=await this.live.call(command.data,request_id);
   return r.ok?{contract_version:1,result:r.result}:{contract_version:1,error:r.error};
  }
  if(this.live && name==='create_workspace'){
   const {request_id,...args}=a;
   const r=await this.live.call({op:name,...args},request_id);
   return r.ok?{contract_version:1,result:{...r.result,target:r.result.workspace_id}}:{contract_version:1,error:r.error};
  }
  if(this.live && name==='create_session'){
   const reply=this.store.call(name,a) as any;
   return reply.error?reply:{...reply,result:hostedTarget(reply.result)};
  }
  if(this.live && a.target!==undefined && name==='evaluate_sequences')return {contract_version:1,error:{code:'unknown_id',message:'unknown private target'}};
  if(this.live && (name==='apply_sequence'||name==='close_session'))return {contract_version:1,error:{code:'unknown_id',message:'unknown private target'}};
  if(name==='list_targets'){
   const local=this.store.call('list_targets',a.kind==='all'?{}:a) as any;
   if(this.live)local.result.targets=local.result.targets.map(hostedTarget);
   if(!this.live||a.kind==='private')return local;
   const r=await this.live.call({op:'list_targets'});if(!r.ok)return a.kind==='live'?{contract_version:1,error:r.error}:local;
   return {contract_version:1,result:{targets:[...local.result.targets,...r.result.workspaces.map((x:any)=>({...x,target:x.workspace_id,label:x.name,kind:'live',access:this.live!.access,connection:this.live!.connection}))],views:r.result.views,next_cursor:null}};
  }
  if(this.live&&a.target&&['inspect_cube','describe_puzzle','list_sequences','read_sequence',...w.writeOps].includes(name)){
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
export const liveOutputs:Record<string,z.ZodType>={...outputs,...Object.fromEntries(w.writeOps.filter(op=>!Object.hasOwn(guideInputs,op)).map(op=>[op,envelope(w.results[op].extend({target:z.string()}))])),
 ...Object.fromEntries(guideTools.map(op=>[op,envelope(w.results[op])])),
 list_targets:envelope(z.object({targets:z.array(z.union([privateResults.list_targets.shape.targets.element,z.object({target:z.string(),workspace_id:z.string(),puzzle_id:z.string(),active_entry_id:z.string().nullable(),name:z.string(),label:z.string(),kind:z.literal('live'),access:w.access,connection:z.enum(['connected','disconnected'])})])),views:w.results.list_targets.shape.views.optional(),next_cursor:z.null()})),
 inspect_cube:envelope(z.union([privateResults.inspect_cube,w.results.inspect_cube.extend({target:z.string()})])),
 describe_puzzle:envelope(z.union([privateResults.describe_puzzle,w.results.describe_puzzle.extend({target:z.string(),puzzles:privateResults.describe_puzzle.shape.puzzles,next_cursor:z.null()})])),
 list_sequences:envelope(w.results.list_sequences.extend({target:z.string()})),
 read_sequence:envelope(w.results.read_sequence.extend({target:z.string()})),
};
