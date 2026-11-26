import {compileLibrary,words,type Data,type Turn} from './api';
import {solved,applyTurn,snapshot,execute} from './puzzle';
import {CubeView,interpolated} from './render';
import {runCases} from './cases';
const element=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const source=element<HTMLTextAreaElement>('source'),next=element<HTMLButtonElement>('next'),previous=element<HTMLButtonElement>('previous'),animate=element<HTMLButtonElement>('animate'),step=element<HTMLInputElement>('step');
const view=new CubeView(element<HTMLCanvasElement>('cube'));
const fault=new URLSearchParams(location.search).get('fault');
let state=solved(),moves:Turn[]=[],cursor=0,valid=false,revision=0,busy=false;
function update(){
  element('cursor').textContent=`${cursor} / ${moves.length}`;step.max=String(moves.length);step.value=String(cursor);step.disabled=!valid||busy;
  next.disabled=!valid||busy||cursor===moves.length;previous.disabled=!valid||busy||cursor===0;animate.disabled=next.disabled;element<HTMLButtonElement>('reset').disabled=!valid;
}
function render(){view.render(snapshot(state));update();}
function read(){
  revision++;busy=false;
  const result=compileLibrary([{id:0,text:source.value,locals:{setup:'F'},links:{saved:1}},{id:1,text:"$setup R $setup'",locals:{setup:'U'},links:{}}],0);
  if(result.$==='Compiled'){
    moves=words(result.moves as Data);cursor=0;state=solved();valid=true;element('error').textContent='';element('status').textContent='ready';element('status').dataset.stale='false';
  }else{
    valid=false;element('status').textContent='preview out of date';element('status').dataset.stale='true';
    const detail=result.detail as Data|undefined,diagnostic=detail?.diagnostic as Data|undefined,issue=diagnostic?.issue as Data|undefined;
    element('error').textContent=diagnostic?`${diagnostic.incomplete?'incomplete notation':'invalid notation'}: ${issue!.$} at ${diagnostic.start}–${diagnostic.end}`:'unresolved or invalid sequence reference';
  }
  render();
}
function seek(target:number){if(!valid||!Number.isInteger(target)||target<0||target>moves.length)return;revision++;busy=false;while(cursor<target){state=applyTurn(state,moves[cursor]!);cursor++;}while(cursor>target){const move=moves[cursor-1]!;state=applyTurn(state,{...move,reversed:!move.reversed});cursor--;}render();}
function animateNext(){
  if(!valid||busy||cursor===moves.length)return;
  const request=revision,move=moves[cursor]!,before=snapshot(state),afterState=applyTurn(state,move),after=snapshot(afterState),start=performance.now();busy=true;update();
  function tick(now:number){if(request!==revision)return;const progress=Math.max(0,Math.min(1,(now-start)/180));view.render(after,interpolated(before,after,move,progress));if(progress<1)requestAnimationFrame(tick);else{state=afterState;cursor++;busy=false;render();}}
  requestAnimationFrame(tick);
}
source.oninput=read;next.onclick=()=>{if(fault!=='click')seek(cursor+1);};previous.onclick=()=>seek(cursor-1);animate.onclick=animateNext;
element('reset').onclick=()=>seek(0);step.oninput=()=>seek(Number(step.value));element('camera').onclick=()=>{view.cameraAngle();render();};
Object.assign(window,{research:{
  runCases,
  snapshot:()=>snapshot(state),report:()=>view.report(),pixels:()=>view.pixelCount(),state:()=>({cursor,length:moves.length,valid,busy,revision}),
  frame:(index:number,progress:number)=>{const before=execute(moves.slice(0,index)),move=moves[index]!,after=applyTurn(before,move);const visualMove=fault==='axis'?{...move,reversed:!move.reversed}:move;view.render(snapshot(after),interpolated(snapshot(before),snapshot(after),visualMove,progress));return view.report();},
}});
read();
