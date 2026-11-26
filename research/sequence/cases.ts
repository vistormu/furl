import {expandChecked,resolveChecked,envelope} from './boundary';
import coreModule from './generated/core.mjs';
import boundsModule from './generated/bounds.mjs';
import resolveModule from './generated/resolve.mjs';
export type Move={$:'Spin'|'Unspin'|'Swap'|'Unswap'};
export type Direction={$:'Forward'|'Backward'};
export type Expr={$:'Empty'}|{$:'Atom';move:Move}|{$:'Then';first:Expr;second:Expr}|{$:'Inverse';body:Expr}|{$:'Repeat';count:number;body:Expr}|{$:'Conjugate';by:Expr;body:Expr}|{$:'Commutator';left:Expr;right:Expr};
type Moves={$:'End'}|{$:'Next';move:Move;tail:Moves};
type Transform={a:{$:string};b:{$:string};c:{$:string};d:{$:string}};
type Puzzle={$:'Quarter'|'Third'};
export type Expansion={$:'Expanded';moves:Moves}|{$:'Limited';reason:{$:string}};
export type Key={$:'LocalKey'|'SavedKey';id:number};
export type Source={$:'Blank'}|{$:'Single';move:Move}|{$:'Pair'|'Conj'|'Comm';first?:Source;second?:Source;by?:Source;body?:Source;left?:Source;right?:Source}|{$:'Negated'|'Times';body:Source;count?:number}|{$:'Reference';key:Key};
export type Bindings={$:'NoBindings'}|{$:'Binding';key:Key;value:Source;tail:Bindings};
export type Resolution={$:'Resolved';expr:Expr}|{$:'Failed';reason:{$:string}};
const core=coreModule as {expand:(e:Expr,d:Direction)=>Moves;evaluate:(e:Expr,d:Direction,p:Puzzle)=>Transform;run:(w:Moves,p:Puzzle)=>Transform;reverse_moves:(w:Moves)=>Moves};
const bounds=boundsModule as {bounded:(e:Expr,d:Direction,work:number,depth:number,output:number)=>Expansion};
const resolver=resolveModule as {resolve:(s:Source,b:Bindings,work:number,depth:number)=>Resolution};
const f:Direction={$:'Forward'},b:Direction={$:'Backward'};
const spin:Move={$:'Spin'},swap:Move={$:'Swap'};
const atom=(move:Move):Expr=>({$:'Atom',move});
const invertToken=(m:string)=>({Spin:'Unspin',Unspin:'Spin',Swap:'Unswap',Unswap:'Swap'}[m]!);
const inverse=(words:string[])=>words.toReversed().map(invertToken);
const eq=(actual:unknown,expected:unknown,message:string)=>{if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(`${message}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);};
function words(w:Moves):string[]{const result:string[]=[];let steps=0;while(w.$==='Next'){if(++steps>200000)throw new Error('test output unexpectedly huge');result.push(w.move.$);w=w.tail;}if(w.$!=='End')throw new Error('invalid moves');return result;}
function reference(e:Expr):string[]{
  switch(e.$){
    case 'Empty':return [];
    case 'Atom':return [e.move.$];
    case 'Then':return [...reference(e.first),...reference(e.second)];
    case 'Inverse':return inverse(reference(e.body));
    case 'Repeat':return Array.from({length:e.count},()=>reference(e.body)).flat();
    case 'Conjugate':return [...reference(e.by),...reference(e.body),...inverse(reference(e.by))];
    case 'Commutator':return [...reference(e.left),...reference(e.right),...inverse(reference(e.left)),...inverse(reference(e.right))];
  }
}
function expectedEffect(words:string[],p:Puzzle):number[]{
  const order=p.$==='Quarter'?4:3;
  return [0,1,2,3].map(start=>{let position=start;for(const m of words){if(m==='Swap'||m==='Unswap'){if(position<2)position=1-position;}else if(position<order)position=(position+(m==='Spin'?1:order-1))%order;}return position;});
}
const effect=(t:Transform)=>[t.a,t.b,t.c,t.d].map(p=>'ABCD'.indexOf(p.$));
const env=(items:[Key,Source][]):Bindings=>items.reduceRight<Bindings>((tail,[key,value])=>({$:'Binding',key,value,tail}),{$:'NoBindings'});
const key=(id:number,saved=false):Key=>({$:saved?'SavedKey':'LocalKey',id});
const ref=(k:Key):Source=>({$:'Reference',key:k});
const single=(move:Move):Source=>({$:'Single',move});
const resolutionWords=(result:Resolution)=>{if(result.$!=='Resolved')throw new Error(`resolution failed: ${result.reason.$}`);return words(core.expand(result.expr,f));};
const reason=(r:Expansion|Resolution)=>r.$==='Limited'||r.$==='Failed'?r.reason.$:'success';
const assertResolved=(s:Source,bindings:Bindings,expected:string[])=>eq(resolutionWords(resolver.resolve(s,bindings,20000,128)),expected,'resolved expression');

export function runCases(){
  const conjugate:Expr={$:'Conjugate',by:{$:'Then',first:atom(spin),second:atom(swap)},body:atom(spin)};
  const comm:Expr={$:'Commutator',left:atom(spin),right:atom(swap)};
  const fixtures:[Expr,string[]][]=[
    [{$:'Empty'},[]],[atom(spin),['Spin']],
    [{$:'Then',first:atom(spin),second:atom(swap)},['Spin','Swap']],
    [{$:'Inverse',body:{$:'Then',first:atom(spin),second:atom(swap)}},['Unswap','Unspin']],
    [{$:'Repeat',count:3,body:atom(spin)},['Spin','Spin','Spin']],
    [{$:'Repeat',count:0,body:atom(spin)},[]],
    [conjugate,['Spin','Swap','Spin','Unswap','Unspin']],
    [comm,['Spin','Swap','Unspin','Unswap']],
    [{$:'Inverse',body:comm},['Swap','Spin','Unswap','Unspin']],
  ];
  let seed=0x12345678;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  function expression(depth:number):Expr {
    if(depth===0)return atom(random()%2?spin:swap);
    switch(random()%7){
      case 0:return {$:'Empty'};
      case 1:return atom(random()%2?spin:swap);
      case 2:return {$:'Then',first:expression(depth-1),second:expression(depth-1)};
      case 3:return {$:'Inverse',body:expression(depth-1)};
      case 4:return {$:'Repeat',count:random()%5,body:expression(depth-1)};
      case 5:return {$:'Conjugate',by:expression(depth-1),body:expression(depth-1)};
      default:return {$:'Commutator',left:expression(depth-1),right:expression(depth-1)};
    }
  }
  const samples=[...fixtures,...Array.from({length:200},()=>{const e=expression(5);return [e,reference(e)] as [Expr,string[]];})];
  for(const [e,expected] of samples)for(const d of [f,b]){
    const desired=d.$==='Forward'?expected:inverse(expected);
    const expanded=core.expand(e,d);
    eq(words(expanded),desired,'expanded primitive order');
    eq(words(core.reverse_moves(expanded)),inverse(desired),'expanded inverse');
    const limited=bounds.bounded(e,d,100000,128,10000);
    if(limited.$!=='Expanded')throw new Error(`normal case limited: ${limited.reason.$}`);
    eq(words(limited.moves),desired,'bounded expansion');
    for(const p of [{$:'Quarter'},{$:'Third'}] as Puzzle[]){
      eq(effect(core.evaluate(e,d,p)),expectedEffect(desired,p),'direct evaluator');
      eq(effect(core.run(expanded,p)),expectedEffect(desired,p),'expanded evaluator');
      const forward=effect(core.run(expanded,p)),backward=effect(core.run(core.reverse_moves(expanded),p));
      eq(forward.map(position=>backward[position]),[0,1,2,3],'inverse restores all positions');
    }
    for(const output of [0,1,5,16]){
      const limited=bounds.bounded(e,d,100000,128,output);
      if(limited.$==='Expanded'){eq(words(limited.moves),desired,'small successful budget');if(desired.length>output)throw new Error('output budget exceeded');}
      else eq(limited.reason.$,'OutputLimit','only output should exhaust');
    }
  }
  // These constants rule out a move implementation that silently does nothing.
  eq(effect(core.evaluate(atom(spin),f,{$:'Quarter'})),[1,2,3,0],'quarter-turn fixture');
  eq(effect(core.evaluate(atom(spin),f,{$:'Third'})),[1,2,0,3],'third-turn fixture');
  eq(effect(core.evaluate({$:'Repeat',count:3,body:atom(spin)},f,{$:'Third'})),[0,1,2,3],'third-turn order');
  if(JSON.stringify(effect(core.evaluate({$:'Repeat',count:3,body:atom(spin)},f,{$:'Quarter'})))==='[0,1,2,3]')throw new Error('quarter-turn confused with third-turn');

  const pair:Source={$:'Pair',first:ref(key(0)),second:{$:'Pair',first:ref(key(0,true)),second:{$:'Negated',body:ref(key(0))}}};
  const bindings=env([[key(0),single(spin)],[key(0,true),single(swap)]]);
  assertResolved(pair,bindings,['Spin','Swap','Unspin']);
  assertResolved(pair,env([[key(0),single(swap)],[key(0,true),single(swap)]]),['Swap','Swap','Unswap']);
  assertResolved({$:'Pair',first:ref(key(0)),second:ref(key(0))},bindings,['Spin','Spin']);
  assertResolved(ref(key(1,true)),env([[key(1,true),{$:'Times',count:2,body:ref(key(0,true))}],[key(0,true),single(spin)]]),['Spin','Spin']);
  eq(reason(resolver.resolve(ref(key(0)),env([[key(0,true),single(spin)]]),100,128)),'MissingReference','namespaces stay distinct');
  eq(reason(resolver.resolve(ref(key(0)),env([[key(0),ref(key(0))]]),100,128)),'ReferenceCycle','direct cycle');
  eq(reason(resolver.resolve(ref(key(0)),env([[key(0),ref(key(0,true))],[key(0,true),ref(key(0))]]),100,128)),'ReferenceCycle','mixed cycle');
  eq(reason(resolver.resolve(pair,bindings,0,128)),'ResolveWork','resolver work');
  eq(reason(resolver.resolve(pair,bindings,20000,1)),'ResolveDepth','resolver depth');
  let graph=env([[key(0,true),single(spin)]]);
  for(let i=1;i<=30;i++)graph={$:'Binding',key:key(i,true),value:{$:'Pair',first:ref(key(i-1,true)),second:ref(key(i-1,true))},tail:graph};
  eq(reason(resolver.resolve(ref(key(30,true)),graph,20000,128)),'ResolveWork','acyclic exponential reference graph');
  eq(reason(bounds.bounded(atom(spin),f,0,128,10000)),'WorkLimit','expansion work');
  eq(reason(bounds.bounded(atom(spin),f,100000,0,10000)),'DepthLimit','expansion depth');
  eq(reason(bounds.bounded(atom(spin),f,100000,128,0)),'OutputLimit','expansion output');
  eq(reason(bounds.bounded({$:'Repeat',count:1000000000,body:{$:'Empty'}},f,100000,128,0)),'WorkLimit','empty repetition');
  let deep:Expr=atom(spin);for(let i=0;i<1000;i++)deep={$:'Inverse',body:deep};
  eq(reason(bounds.bounded(deep,f,100000,128,10000)),'DepthLimit','deep expression');
  let exponential:Expr=atom(spin);for(let i=0;i<30;i++)exponential={$:'Repeat',count:2,body:exponential};
  eq(reason(bounds.bounded(exponential,f,100000,128,10000)),'OutputLimit','nested exponential repetition');
  // Validate foreign values before entering the proved Bend definitions.
  eq(reason(expandChecked(atom(spin),f,100000,128,10000)),'success','checked expansion');
  eq(resolutionWords(resolveChecked(pair,bindings,20000,128)),['Spin','Swap','Unspin'],'checked resolution');
  const mustReject=(operation:()=>unknown)=>{let rejected=false;try{operation();}catch{rejected=true;}if(!rejected)throw new Error('invalid foreign input accepted');};
  for(const count of [-1,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])mustReject(()=>expandChecked({$:'Repeat',count,body:atom(spin)},f,100,128,100));
  mustReject(()=>expandChecked({$:'Atom'},f,100,128,100));
  mustReject(()=>expandChecked({$:'Alien'},f,100,128,100));
  mustReject(()=>expandChecked(atom(spin),{$:'Elsewhere'},100,128,100));
  mustReject(()=>expandChecked(atom(spin),f,envelope.work+1,128,100));
  let getterCalled=false;const accessor={get $(){getterCalled=true;return 'Empty';}};
  mustReject(()=>expandChecked(accessor,f,100,128,100));eq(getterCalled,false,'accessor was not invoked');
  const cyclic:{ $:string; body?:unknown }={$:'Inverse'};cyclic.body=cyclic;mustReject(()=>expandChecked(cyclic,f,100,128,100));
  mustReject(()=>resolveChecked(ref(key(0)),env([[key(0),single(spin)],[key(0),single(swap)]]),100,128));
  const many:Array<[Key,Source]>=Array.from({length:envelope.bindings+1},(_,id)=>[key(id),single(spin)]);
  mustReject(()=>resolveChecked(ref(key(0)),env(many),100,128));
  eq(resolutionWords(resolveChecked(ref(key(4294967296)),env([[key(0),single(swap)],[key(4294967296),single(spin)]]),100,128)),['Spin'],'natural IDs do not wrap at 32 bits');
  const shared=atom(spin);eq(reason(expandChecked({$:'Then',first:shared,second:shared},f,100,128,100)),'success','shared acyclic input accepted');
  const budgets:number[][]=[];
  for(const count of [100,1000,10000,100000]){
    const timings:number[]=[];
    for(let i=0;i<3;i++){
      const start=performance.now();
      const result=bounds.bounded({$:'Repeat',count,body:atom(spin)},f,count*3+10,128,count);
      if(result.$!=='Expanded')throw new Error('benchmark unexpectedly limited');
      eq(words(result.moves).length,count,'benchmark length');timings.push(performance.now()-start);
    }
    budgets.push([count,...timings]);
  }
  return {expressions:samples.length,directions:2,puzzles:2,referenceChecks:10,budgetChecks:8,expansionMilliseconds:budgets};
}
