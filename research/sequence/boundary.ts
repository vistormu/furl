import boundsModule from './generated/bounds.mjs';
import resolveModule from './generated/resolve.mjs';
import type {Expr,Direction,Source,Bindings,Resolution,Expansion} from './cases';

// Research envelope only. These are not adopted product limits.
export const envelope={nodes:20000,bindings:1000,work:1000000,depth:2048,output:100000};
type Kind='expr'|'source'|'bindings'|'key'|'move'|'direction';
type Raw=Record<string,unknown>;
function own(value:Raw,key:string):unknown {
  const descriptor=Object.getOwnPropertyDescriptor(value,key);
  if(!descriptor||!('value' in descriptor))throw new Error(`missing or accessor field: ${key}`);
  return descriptor.value;
}
function natural(value:unknown,maximum=Number.MAX_SAFE_INTEGER):asserts value is number {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>maximum)throw new Error('invalid natural number');
}
function validate(roots:{value:unknown;kind:Kind}[]) {
  const state=new WeakMap<object,Map<Kind,'visiting'|'done'>>();
  const stack=roots.map(root=>({...root,exit:false}));let nodes=0;
  while(stack.length){
    const entry=stack.pop()!,value=entry.value;
    if(typeof value!=='object'||value===null||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new Error('invalid tagged object');
    const raw=value as Raw,seen=state.get(value)??new Map<Kind,'visiting'|'done'>();
    if(entry.exit){seen.set(entry.kind,'done');continue;}
    if(seen.get(entry.kind)==='visiting')throw new Error('cyclic javascript input');
    if(seen.get(entry.kind)==='done')continue;
    if(++nodes>envelope.nodes)throw new Error('input node limit');
    seen.set(entry.kind,'visiting');state.set(value,seen);stack.push({...entry,exit:true});
    const tag=own(raw,'$');if(typeof tag!=='string')throw new Error('invalid constructor');
    const fields:Record<string,Kind|'nat'>={};
    switch(entry.kind){
      case 'move':if(!['Spin','Unspin','Swap','Unswap'].includes(tag))throw new Error('invalid move');break;
      case 'direction':if(!['Forward','Backward'].includes(tag))throw new Error('invalid direction');break;
      case 'key':if(!['LocalKey','SavedKey'].includes(tag))throw new Error('invalid key');fields.id='nat';break;
      case 'bindings':
        if(tag==='Binding')Object.assign(fields,{key:'key',value:'source',tail:'bindings'});
        else if(tag!=='NoBindings')throw new Error('invalid bindings');break;
      case 'expr':
        if(tag==='Atom')fields.move='move';
        else if(tag==='Then')Object.assign(fields,{first:'expr',second:'expr'});
        else if(tag==='Inverse')fields.body='expr';
        else if(tag==='Repeat')Object.assign(fields,{count:'nat',body:'expr'});
        else if(tag==='Conjugate')Object.assign(fields,{by:'expr',body:'expr'});
        else if(tag==='Commutator')Object.assign(fields,{left:'expr',right:'expr'});
        else if(tag!=='Empty')throw new Error('invalid expression');break;
      case 'source':
        if(tag==='Single')fields.move='move';
        else if(tag==='Pair')Object.assign(fields,{first:'source',second:'source'});
        else if(tag==='Negated')fields.body='source';
        else if(tag==='Times')Object.assign(fields,{count:'nat',body:'source'});
        else if(tag==='Conj')Object.assign(fields,{by:'source',body:'source'});
        else if(tag==='Comm')Object.assign(fields,{left:'source',right:'source'});
        else if(tag==='Reference')fields.key='key';
        else if(tag!=='Blank')throw new Error('invalid source');break;
    }
    if(Reflect.ownKeys(raw).length!==Object.keys(fields).length+1)throw new Error('unexpected input field');
    for(const [field,kind] of Object.entries(fields)){
      const child=own(raw,field);if(kind==='nat')natural(child);else stack.push({value:child,kind,exit:false});
    }
  }
}
function budgets(work:unknown,depth:unknown,output:unknown=0) {
  natural(work,envelope.work);natural(depth,envelope.depth);natural(output,envelope.output);
}
export function expandChecked(expr:unknown,direction:unknown,work:number,depth:number,output:number):Expansion {
  budgets(work,depth,output);validate([{value:expr,kind:'expr'},{value:direction,kind:'direction'}]);
  return (boundsModule as {bounded:(e:Expr,d:Direction,w:number,n:number,o:number)=>Expansion}).bounded(expr as Expr,direction as Direction,work,depth,output);
}
export function resolveChecked(source:unknown,bindings:unknown,work:number,depth:number):Resolution {
  budgets(work,depth);validate([{value:source,kind:'source'},{value:bindings,kind:'bindings'}]);
  const ids=new Set<string>();let list=bindings as Bindings,count=0;
  while(list.$==='Binding'){
    if(++count>envelope.bindings)throw new Error('binding count limit');
    const key=`${list.key.$}:${list.key.id}`;if(ids.has(key))throw new Error('duplicate binding identity');ids.add(key);list=list.tail;
  }
  return (resolveModule as {resolve:(s:Source,b:Bindings,w:number,d:number)=>Resolution}).resolve(source as Source,bindings as Bindings,work,depth);
}
