import domainModule from './generated/domain.mjs';
import {compileLibrary} from '../parser/api';
import {canonical,type Entry,type Operation,type Draft} from './codec';
type Data={$:string;[key:string]:unknown};
const domain=domainModule as Record<string,(...args:unknown[])=>Data>;
function ids(values:string[]){return values.reduceRight<Data>((tail,id)=>({$:'Ids',id,tail}),{$:'NoIds'});}
function entries(values:Entry[]){return values.reduceRight<Data>((tail,e)=>({$:'Documents',head:{$:'Document',id:e.id,puzzle:e.puzzle,payload:canonical(e),dependencies:ids(e.bindings.filter(b=>b.kind==='saved').map(b=>b.targetId))},tail}),{$:'NoDocuments'});}
function unpack(list:Data):Entry[]{const result:Entry[]=[];while(list.$==='Documents'){result.push(JSON.parse((list.head as Data).payload as string));list=list.tail as Data;}return result;}
export function candidate(library:Entry[],operation:Operation):Entry[]{const mutation=operation.kind==='put'?{$:'Put',document:(entries([operation.entry]).head)}:{$:'Delete',id:operation.entryId,puzzle:operation.puzzle};return unpack(domain.candidate!(mutation,entries(library)));}
export function validate(library:Entry[]):{valid:boolean;reason:string}{
  if(library.length===0)return {valid:true,reason:''};
  const sorted=[...library].sort((a,b)=>a.id.localeCompare(b.id));const map=new Map(sorted.map((e,i)=>[e.id,i]));
  try{
    const definitions=sorted.map((e,i)=>({id:i,text:e.expression,locals:Object.fromEntries(e.bindings.filter(b=>b.kind==='local').map(b=>[b.name,b.expression])),links:Object.fromEntries(e.bindings.filter(b=>b.kind==='saved').map(b=>{const target=map.get(b.targetId);if(target===undefined)throw new Error('MissingReference');const other=sorted[target]!;if(other.puzzle!==e.puzzle)throw new Error('CrossPuzzleReference');return [b.name,target];}))}));
    // Validate all saved definitions, not only the root edited on this device.
    for(const def of definitions){const result=compileLibrary(definitions,def.id);if(result.$!=='Compiled')return {valid:false,reason:JSON.stringify(result)};}
    return {valid:true,reason:''};
  }catch(error){return {valid:false,reason:String(error)};}
}
export function decide(library:Entry[],operation:Operation){
  const mutation=operation.kind==='put'?{$:'Put',document:entries([operation.entry]).head}:{$:'Delete',id:operation.entryId,puzzle:operation.puzzle};
  const next=candidate(library,operation),checked=validate(next),decision=domain.decide!(mutation,entries(library),checked.valid);
  const dependents:string[]=[];if(decision.$==='Reject'&&(decision.reason as Data).$==='InUse'){let used=(decision.reason as Data).dependents as Data;while(used.$==='Ids'){dependents.push(used.id as string);used=used.tail as Data;}}
  return {accepted:decision.$==='Publish',entries:decision.$==='Publish'?unpack(decision.documents as Data):library,reason:dependents.length?'InUse':checked.reason,dependents};
}
export function incomingDraft(draft:Draft|null,id:string,own:boolean):Draft|null{
  const value=draft?{$:'Draft',id:draft.entry.id,payload:canonical(draft)}:{$:'NoDraft'};
  const next=domain.incoming!(value,id,own);return next.$==='NoDraft'?null:JSON.parse(next.payload as string) as Draft;
}
export function isNewer(incoming:number,stored:number):boolean{return (domainModule as {newer:(a:number,b:number)=>boolean}).newer(incoming,stored);}
export function replayCommits():boolean{return (domainModule as {delivery_commits:(d:unknown)=>boolean}).delivery_commits({$:'Replay',receipt:''});}
