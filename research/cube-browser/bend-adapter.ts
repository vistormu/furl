import {orbits,slots,widths,type Snapshot,type Move,validSnapshot} from './shared';
export type RawState = {$:'State';[key:string]:string|number};
export type BendCore = {solved:()=>RawState;[name:string]:(s:RawState)=>RawState};
export const field=(o:string,i:number,j:number)=>`${o==='CENTERS'?'m':o[0]!.toLowerCase()}${i}s${j}`;
export function decode(raw:RawState):Snapshot {
  if(raw.$!=='State') throw new Error('invalid bend constructor');
  const result={} as Snapshot;
  for(const o of orbits) {
    const pieces:number[]=[],orientation:number[]=[],n=widths[o];
    for(let i=0;i<slots[o].length;i++) {
      const values=Array.from({length:n},(_,j)=>raw[field(o,i,j)]);
      if(values.some(v=>typeof v!=='number'||!Number.isInteger(v)||v<0)) throw new Error('invalid bend field');
      const tokens=values as number[], id=Math.floor(tokens[0]!/4);
      if(tokens.some(v=>Math.floor(v/4)!==id)) throw new Error('inconsistent piece identity');
      const twist=tokens.findIndex(v=>v%4===0);
      if(twist<0||tokens.some((v,j)=>v%4!==(j-twist+n)%n)) throw new Error('inconsistent piece orientation');
      pieces.push(id); orientation.push(twist);
    }
    result[o]={pieces,orientation};
  }
  return validSnapshot(result);
}
export function encode(snapshot:Snapshot):RawState {
  validSnapshot(snapshot);
  const raw:RawState={$:'State'};
  for(const o of orbits) for(let i=0;i<slots[o].length;i++) for(let j=0;j<widths[o];j++) {
    raw[field(o,i,j)]=snapshot[o].pieces[i]!*4+(j-snapshot[o].orientation[i]!+widths[o])%widths[o];
  }
  return raw;
}
export function turn(core:BendCore,state:RawState,move:Move):RawState {
  const suffix=move.endsWith("'")?'_inverse':'';
  const f=core[move[0]!.toLowerCase()+suffix];
  if(!f) throw new Error(`missing bend move ${move}`);
  const next=f(state);
  return move.endsWith('2')?f(next):next;
}
