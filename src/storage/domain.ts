import domainModule from '../generated/bend/storage/domain.mjs';

import {canonical,type Entry,type Operation,type Draft} from './codec';
type Data={$:string;[key:string]:unknown};
const domain=domainModule as Record<string,(...args:unknown[])=>Data>;
function ids(values:string[]){return values.reduceRight<Data>((tail,id)=>({$:'Ids',id,tail}),{$:'NoIds'});}
function entries(values:Entry[]){return values.reduceRight<Data>((tail,e)=>({$:'Documents',head:{$:'Document',id:e.id,puzzle:e.puzzle,payload:canonical(e),dependencies:ids(e.bindings.filter(b=>b.kind==='saved').map(b=>b.targetId))},tail}),{$:'NoDocuments'});}
function unpack(list:Data):Entry[]{const result:Entry[]=[];while(list.$==='Documents'){result.push(JSON.parse((list.head as Data).payload as string));list=list.tail as Data;}return result;}
export function candidate(library:Entry[],operation:Operation):Entry[]{const mutation=operation.kind==='put'?{$:'Put',document:(entries([operation.entry]).head)}:{$:'Delete',id:operation.entryId,puzzle:operation.puzzle};return unpack(domain.candidate!(mutation,entries(library)));}
export function validate(library:Entry[]):{valid:boolean;reason:string}{
  const valid=(domainModule as {valid_library:(d:Data)=>boolean}).valid_library(entries(library));
  return {valid,reason:valid?'':'MissingReference'};
}
export function decide(library:Entry[],operation:Operation){
  const mutation=operation.kind==='put'?{$:'Put',document:entries([operation.entry]).head}:{$:'Delete',id:operation.entryId,puzzle:operation.puzzle};
  const decision=domain.decide!(mutation,entries(library),true);
  const dependents:string[]=[];if(decision.$==='Reject'&&(decision.reason as Data).$==='InUse'){let used=(decision.reason as Data).dependents as Data;while(used.$==='Ids'){dependents.push(used.id as string);used=used.tail as Data;}}
  return {accepted:(domainModule as {delivery_commits:(d:Data)=>boolean}).delivery_commits(domain.delivery!(false,'',decision)),entries:decision.$==='Publish'?unpack(decision.documents as Data):library,reason:dependents.length?'InUse':decision.$==='Publish'?'':'MissingReference',dependents};
}
export function incomingDraft(draft:Draft|null,id:string,own:boolean):Draft|null{
  const value=draft?{$:'Draft',id:draft.entry.id,payload:canonical(draft)}:{$:'NoDraft'};
  const next=domain.incoming!(value,id,own);return next.$==='NoDraft'?null:JSON.parse(next.payload as string) as Draft;
}
export function isNewer(incoming:number,stored:number):boolean{return (domainModule as {newer:(a:number,b:number)=>boolean}).newer(incoming,stored);}
export function replayReceipt(receipt:string):string{
  const result=domain.delivery!(true,receipt,{$:'Reject',reason:{$:'InvalidLibrary'}});
  if(result.$!=='Replay')throw new Error('invalid replay decision');
  return result.receipt as string;
}
export function checkpoint(received:number,stored:number):number{return (domainModule as {snapshot_checkpoint:(a:number,b:number)=>number}).snapshot_checkpoint(received,stored);}
