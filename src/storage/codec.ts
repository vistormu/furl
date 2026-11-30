import {getPuzzle} from '../domain/builtin.ts';
export type Binding={kind:'local';name:string;expression:string}|{kind:'saved';name:string;targetId:string};
export type Entry={version:1;id:string;puzzle:string;notation:1;name:string|null;expression:string;bindings:Binding[]};
export type Operation={version:1;id:string;deviceId:string;kind:'put';entry:Entry}|{version:1;id:string;deviceId:string;kind:'delete';entryId:string;puzzle:string};
export type Receipt={version:1;operationId:string;status:'accepted';revision:number}|{version:1;operationId:string;status:'rejected';revision:number;reason:string;dependents:string[]};
export type RecordValue={id:string;puzzle:string;revision:number;operationId:string;deviceId:string;deleted:boolean;entry:Entry|null};
export type Snapshot={version:1;revision:number;records:RecordValue[]};
export type Draft={version:1;entry:Entry};
const identifier=/^[\p{L}_][\p{L}\p{Nd}_-]*$/u;
export function uuid(value:unknown):asserts value is string{if(typeof value!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/).test(value))throw new Error('invalid UUID');}
/**
 * A library is a puzzle id (the shared library) or `<puzzleId>:<workspaceUuid>` (one workspace's own library). New writes must
 * name a puzzle this build knows (`known`); stored data may name one it no longer ships, which is kept but not shown, so a removed
 * puzzle never makes the whole library unreadable.
 */
export function puzzleKey(value:unknown,known=true):asserts value is string{
  if(typeof value!=='string')throw new Error('unsupported puzzle');
  const [base,scope,...rest]=value.split(':');
  if((known?!getPuzzle(base!):!/^[a-z0-9][a-z0-9-]*$/.test(base!))||rest.length)throw new Error('unsupported puzzle');
  if(scope!==undefined)uuid(scope);
}
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)throw new Error('invalid object');return value as Record<string,unknown>;}
function fields(value:Record<string,unknown>,names:string[]){if(Object.keys(value).sort().join(',')!==names.sort().join(','))throw new Error('invalid fields');}
function text(value:unknown,maximum=32768):asserts value is string{if(typeof value!=='string'||value.length>maximum)throw new Error('invalid text');}
function revision(value:unknown):asserts value is number{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw new Error('invalid revision');}
export function decodeEntry(raw:unknown,draft=false,known=true):Entry{
  const e=object(raw);fields(e,['version','id','puzzle','notation','name','expression','bindings']);
  if(e.version!==1||e.notation!==1)throw new Error('unsupported version');puzzleKey(e.puzzle,known);uuid(e.id);text(e.expression);if(e.name!==null)text(e.name,512);
  if(!Array.isArray(e.bindings)||e.bindings.length>1000)throw new Error('binding envelope');const names=new Set<string>();
  for(const rawBinding of e.bindings){const b=object(rawBinding);text(b.name,256);if(!draft&&(!identifier.test(b.name)||names.has(b.name)))throw new Error('invalid binding name');names.add(b.name);
    if(b.kind==='local'){fields(b,['kind','name','expression']);text(b.expression);}else if(b.kind==='saved'){fields(b,['kind','name','targetId']);uuid(b.targetId);}else throw new Error('invalid binding');
  }
  return structuredClone(e) as Entry;
}
export function decodeOperation(raw:unknown,known=true):Operation{
  const o=object(raw);if(o.version!==1)throw new Error('unsupported version');uuid(o.id);uuid(o.deviceId);
  if(o.kind==='put'){fields(o,['version','id','deviceId','kind','entry']);return {version:1,id:o.id,deviceId:o.deviceId,kind:'put',entry:decodeEntry(o.entry,false,known)};}
  if(o.kind==='delete'){fields(o,['version','id','deviceId','kind','entryId','puzzle']);uuid(o.entryId);puzzleKey(o.puzzle,known);return o as Operation;}
  throw new Error('invalid operation');
}
export function decodeSnapshot(raw:unknown,known=true):Snapshot{
  const s=object(raw);fields(s,['version','revision','records']);if(s.version!==1)throw new Error('unsupported version');revision(s.revision);if(!Array.isArray(s.records)||s.records.length>10000)throw new Error('snapshot envelope');const ids=new Set<string>();
  for(const rawRecord of s.records){const r=object(rawRecord);fields(r,['id','puzzle','revision','operationId','deviceId','deleted','entry']);uuid(r.id);uuid(r.operationId);uuid(r.deviceId);revision(r.revision);puzzleKey(r.puzzle,known);if(r.revision>s.revision||typeof r.deleted!=='boolean'||ids.has(r.id))throw new Error('invalid snapshot record');ids.add(r.id);
    if(r.deleted){if(r.entry!==null)throw new Error('invalid tombstone');}else{const e=decodeEntry(r.entry,false,known);if(e.id!==r.id||e.puzzle!==r.puzzle)throw new Error('mismatched entry');}
  }
  return structuredClone(s) as Snapshot;
}
export function decodeReceipt(raw:unknown,operationId:string):Receipt{
  const r=object(raw);if(r.version!==1||r.operationId!==operationId)throw new Error('invalid receipt');revision(r.revision);
  if(r.status==='accepted'){fields(r,['version','operationId','status','revision']);return r as Receipt;}
  if(r.status==='rejected'){fields(r,['version','operationId','status','revision','reason','dependents']);text(r.reason,512);if(!Array.isArray(r.dependents))throw new Error('invalid rejection');r.dependents.forEach(uuid);return r as Receipt;}
  throw new Error('invalid receipt');
}
export function canonical(value:unknown):string{return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);}
