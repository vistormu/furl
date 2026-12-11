import {PUZZLES,getPuzzle} from '../domain/builtin.ts';
import {defaultCatalog,resolveWorkspaceMoves,validateMoves,type PuzzleDefinition,type PuzzleState} from '../domain/puzzles.ts';
import {compileSequence} from '../domain/sequence.ts';
import {createPlaybackState,editValid,scrub,type PlaybackState} from '../domain/playback.ts';
import type {LocalBinding} from '../domain/sequence.ts';
import type {Move} from '../domain/sequence-types.ts';
import {z} from 'zod';
import {inputs,sections,settings,type Tool} from './contract.ts';
type Session = {id:string,puzzleId:string,revision:string,state:PuzzleState,start:PuzzleState,moves:readonly Move[],playback:PlaybackState,expression:string,bindings:LocalBinding[],touched:number};
type Receipt = {payload:string,outcome:Record<string,unknown>};
class Failure extends Error {constructor(readonly detail:Record<string,unknown>){super(String(detail.message));}}
const fail = (code:string,message:string,fields={}) : never => {throw new Failure({code,message,...fields});};
/** Physical setup and main turns of a compiled sequence (a `---` line splits them; setup is empty without one). */
const physical=(p:PuzzleDefinition,compiled:{moves:Move[];setup:Move[]})=>({
 setup:resolveWorkspaceMoves(p,p.defaultPrimitives,p.defaultView,compiled.setup),
 main:resolveWorkspaceMoves(p,p.defaultPrimitives,p.defaultView,compiled.moves),
});
const canonical = (v:unknown):string => JSON.stringify(v,(_k,x)=>x && typeof x==='object' && !Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
export class PrivateStore {
 sessions = new Map<string,Session>();
 receipts = new Map<string,Receipt>();
 constructor(private now=()=>Date.now(),private budget=64*1024*1024) {}
 sweep(){for(const [id,s] of this.sessions) if(this.now()-s.touched>=3600000)this.sessions.delete(id);}
 clear(){this.sessions.clear();this.receipts.clear();}
 call(name:Tool,raw:unknown):Record<string,unknown>{
  try {
   const parsed=inputs[name].safeParse(raw);
   if(!parsed.success) return {contract_version:1,error:{code:'invalid_input',message:'input does not match tool schema'}};
   const a=parsed.data as any;
   if(name==='evaluate_sequences')return {contract_version:1,result:this.evaluate(a)};
   this.sweep();
   const payload=canonical({name,args:a});
   const prior=a.request_id && this.receipts.get(a.request_id);
   if(prior){if(prior.payload!==payload)fail('request_id_reused','request id has a different payload');return prior.outcome;}
   // Work on a copy: state and receipts commit together after quota validation.
   const old=this.sessions;
   this.sessions=new Map(old);
   let outcome:Record<string,unknown>;
   try {outcome={contract_version:1,result:this.execute(name,a)};}catch(e){this.sessions=old;throw e;}
   const receipts=new Map(this.receipts);
   if(a.request_id)receipts.set(a.request_id,{payload,outcome});
   if(Buffer.byteLength(canonical({sessions:[...this.sessions],receipts:[...receipts]}))>this.budget){this.sessions=old;fail('scratch_limit','connection scratch budget exceeded');}
   this.receipts=receipts;
   return outcome;
  }catch(e){if(e instanceof Failure)return {contract_version:1,error:e.detail};throw e;}
 }
 // read-only: no copy, no touch, no receipt. every candidate starts from the same state.
 evaluate(a:any){
  let p:PuzzleDefinition,start:PuzzleState;
  if(a.target!==undefined){
   const s=this.sessions.get(a.target);
   if(!s||this.now()-s.touched>=3600000)return fail('unknown_id','unknown private target');
   p=getPuzzle(s.puzzleId)!;start=s.state;
  }else{
   p=getPuzzle(a.puzzle)??fail('unknown_id','unknown puzzle');start=p.solvedState();
   if(a.setup!==undefined){
    const r=this.run(p,start,a.setup);
    if(r.error)fail(r.diagnostics?'invalid_sequence':'blocked_turn','setup '+(r.diagnostics?'compilation failed':'is blocked by the puzzle'),r.diagnostics?{diagnostics:r.diagnostics}:{index:r.index,move:r.move,reason:r.reason});
    start=r.state!;
   }
  }
  const f=a.filter??{};
  const results=(a.sequences as string[]).map((sequence,index)=>{
   const r=this.run(p,start,sequence);
   if(r.error)return {index,sequence,ok:false,error:r.error};
   const an=p.analyzeEffect(r.state!);
   // a closed cycle moves cycle.length pieces; an open path (its last slot is no piece's home) moves one fewer and is reported apart
   const group=(open:boolean)=>{const m=new Map<string,number[]>();for(const c of an.cycles)if(!!c.open===open)m.set(c.orbit,[...(m.get(c.orbit)??[]),c.cycle.length-(open?1:0)]);return [...m].map(([orbit,l])=>({orbit,lengths:l.sort((x,y)=>y-x)}));};
   const count=(prefix:string[])=>an.orientationChanges.filter(e=>prefix.some(x=>e.change.startsWith(x))).length;
   return {index,sequence,ok:true,turns:r.turns,solved:an.identity,movedPieces:an.affected.length,
    cycles:group(false),paths:group(true),
    twists:count(['twist']),flips:count(['flip']),centerRotations:count(['quarter','half']),blockRotations:count(['rotate'])};
  }).filter(r=>(!f.okOnly||r.ok)&&(!f.solvedOnly||r.solved===true)&&(f.maxMovedPieces===undefined||(r.ok&&r.movedPieces!<=f.maxMovedPieces)));
  return {total:a.sequences.length,matched:results.length,results};
 }
 run(p:PuzzleDefinition,from:PuzzleState,expression:string):{error?:string;diagnostics?:unknown;index?:number;move?:Move;reason?:string;state?:PuzzleState;turns?:number}{
  const compiled=compileSequence({id:'',expression,locals:[]},[],{catalog:defaultCatalog(p)});
  if(!compiled.ok){const d=compiled.errors[0];return {error:'invalid sequence'+(d?`: ${d.message} at ${d.start}-${d.end}`:''),diagnostics:compiled.errors};}
  // setup turns play first, so a turn in setup or main is checked against the state it really meets; `index` counts both
  const {setup,main}=physical(p,compiled);
  const valid=validateMoves(p,[...setup,...main],from);
  if(!valid.ok)return {error:`blocked turn ${valid.index}: ${valid.reason}`,index:valid.index,move:valid.move,reason:valid.reason};
  return {state:p.applyMoves(p.applyMoves(from,setup),main),turns:main.length};
 }
 meta(s:Session){return {target:s.id,workspace_id:s.id,puzzle_id:s.puzzleId,active_entry_id:null,revision:s.revision};}
 execute(name:Tool,a:any):unknown {
  if(name==='list_targets')return {targets:a.kind==='live'?[]:[...this.sessions.values()].map(s=>({...this.meta(s),label:getPuzzle(s.puzzleId)!.name,kind:'private',access:'edit',connection:'connected'})),next_cursor:null};
  if(name==='describe_puzzle'){
   const puzzles=a.puzzle_id?[getPuzzle(a.puzzle_id)??fail('unknown_id','unknown puzzle')]:PUZZLES;
   return {puzzles:puzzles.map(p=>({id:p.id,name:p.name,orbits:Object.entries(p.solvedState()).map(([id,o])=>({id,slots:o.pieces.map((_,i)=>i),pieces:o.pieces.map(i=>id+":"+i)})),views:p.views,legal_moves:p.legalMoves,primitives:p.defaultPrimitives,mirror_planes:p.mirrorPlanes.map(({id,label})=>({id,label})),settings_schema:z.toJSONSchema(settings)})),next_cursor:null};
  }
  if(name==='create_session'){
   const p=getPuzzle(a.source.puzzle_id)??fail('unknown_id','unknown puzzle');
   const s:Session={id:crypto.randomUUID(),puzzleId:p.id,revision:crypto.randomUUID(),state:p.solvedState(),start:p.solvedState(),moves:[],playback:createPlaybackState(),expression:'',bindings:[],touched:this.now()};
   this.sessions.set(s.id,s);return this.meta(s);
  }
  const original=this.sessions.get(a.target)??fail('unknown_id','unknown private target');
  const s={...original,touched:this.now()};this.sessions.set(s.id,s);
  const p=getPuzzle(s.puzzleId)!;
  if(name==='inspect_cube')return this.inspect(s,p,a);
  if(a.expected_revision!==s.revision)fail('revision_conflict','target revision changed',{revision:s.revision});
  if(name==='close_session'){this.sessions.delete(s.id);return {target:s.id,closed:true,receipt:{request_id:a.request_id}};}
  const compiled=compileSequence({id:s.id,expression:a.expression,locals:a.bindings??[]},[],{catalog:defaultCatalog(p)});
  if(!compiled.ok)return fail('invalid_sequence','sequence compilation failed',{diagnostics:compiled.errors});
  // the setup sets the playback start; playback then steps through the main turns only. `index` counts setup then main turns
  const {setup,main:moves}=physical(p,compiled);
  const valid=validateMoves(p,[...setup,...moves],s.state);
  if(!valid.ok)fail('blocked_turn','puzzle blocks this turn',{index:valid.index,move:valid.move,reason:valid.reason});
  s.start=p.applyMoves(s.state,setup);s.state=p.applyMoves(s.start,moves);s.moves=moves;s.expression=a.expression;s.bindings=a.bindings??[];
  s.playback=scrub(editValid(s.playback,moves.length),moves.length);s.revision=crypto.randomUUID();
  return {...this.meta(s),receipt:{request_id:a.request_id},turns:moves.length};
 }
 inspect(s:Session,p:PuzzleDefinition,a:any){
  const out:Record<string,unknown>={...this.meta(s)};
  const pieces=Object.entries(s.state).flatMap(([orbit,o])=>o.pieces.map((piece,slot)=>({id:`${orbit}:${piece}`,orbit,slot,orientation:o.orientation[slot]!}))).filter(x=>(!a.orbit||x.orbit===a.orbit)&&(!a.piece||x.id===a.piece)&&(a.slot===undefined||x.slot===a.slot));
  for(const section of a.sections??sections){
   if(section==='position')out.position={solved:p.analyzeEffect(s.state).identity,orbits:s.state};
   if(section==='pieces')out.pieces=pieces;
   if(section==='stickers')out.stickers=pieces.flatMap(piece=>['U','D','L','R','F','B'].map(face=>p.describeSticker(`${piece.id}/${face}`)).filter(x=>x!==null).filter(x=>!a.sticker||x.id===a.sticker).map(x=>({id:x.id,piece_id:piece.id,label:x.ariaLabel,color:x.colorHex,location:{slot:piece.slot,orientation:piece.orientation,face:x.face}})));
   if(section==='selection')out.selection={piece:null,sticker:null};
   if(section==='view')out.view={camera_pose:p.views.find(v=>v.id===p.defaultView)!.direction,notation_frame:p.defaultView,physical_rotation:null};
   if(section==='playback')out.playback={step:s.playback.cursor,length:s.playback.length,direction:1,playing:false,pending_turn:null};
   if(section==='settings')out.settings={workspace:{name:p.defaultWorkspaceName,background:p.defaultBackground,default_view:p.defaultView,primitives:p.defaultPrimitives},editor:{inverse:false,simplify:false,mirror:null,analytics:false,speed:1}};
   if(section==='editor')out.editor={expression:s.expression,bindings:s.bindings,diagnostics:[],displayed_revision:s.revision};
  }
  return out;
 }
}
