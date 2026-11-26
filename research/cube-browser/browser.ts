import coreImport from './generated/core.mjs';
import * as geometry from './geometry';
import {decode,turn as bendTurn,type BendCore,type RawState} from './bend-adapter';
import {affected,inverse,sequence,type Snapshot,type Move} from './shared';
import {draw} from './viewer';
const core=coreImport as BendCore;
const element=<T extends HTMLElement|SVGSVGElement>(id:string)=>document.getElementById(id) as unknown as T;
const engine=element<HTMLSelectElement>('engine'),previous=element<HTMLButtonElement>('previous'),next=element<HTMLButtonElement>('next'),step=element<HTMLInputElement>('step');
const fault=new URLSearchParams(location.search).get('fault');
let cursor=0,raw:RawState=core.solved(),geometric=geometry.solved();
function snapshot():Snapshot {
  const s=engine.value==='bend'?decode(raw):geometry.snapshot(geometric);
  if(fault==='boundary'&&engine.value==='bend') s.CORNERS.orientation.fill(0);
  return s;
}
function render() {
  const s=snapshot();
  draw(element<SVGSVGElement>('cube'),s);
  element('effects').textContent=JSON.stringify(affected(s),null,2);
  element('cursor').textContent=`${cursor} / ${sequence.length}`;
  step.value=String(cursor); previous.disabled=cursor===0; next.disabled=cursor===sequence.length;
}
function seek(target:number) {
  try {
    if(!Number.isInteger(target)||target<0||target>sequence.length) throw new Error('invalid cursor');
    while(cursor!==target) {
      const forward=target>cursor;
      const move=forward?sequence[cursor]!:inverse(sequence[cursor-1]!);
      if(engine.value==='bend') raw=bendTurn(core,raw,move); else geometric=geometry.turn(geometric,move);
      cursor+=forward?1:-1;
    }
    render();
  } catch(error) {element('error').textContent=String(error);throw error;}
}
function reset(){cursor=0;raw=core.solved();geometric=geometry.solved();render();}
next.onclick=()=>{if(fault!=='click')seek(cursor+1);};
previous.onclick=()=>seek(cursor-1);
element('reset').onclick=reset;
step.oninput=()=>seek(Number(step.value));
engine.onchange=reset;
// Research inspection only; controller state stays inside this module.
function evaluateSequence(engine:string,moves:Move[]):Snapshot {
  if(engine==='bend') {
    let s=core.solved();for(const m of moves)s=bendTurn(core,s,m);return decode(s);
  }
  let s=geometry.solved();for(const m of moves)s=geometry.turn(s,m);return geometry.snapshot(s);
}
Object.assign(window,{research:{snapshot,seek,evaluateSequence}});
reset();
