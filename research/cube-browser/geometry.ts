import { orbits, slots, type Orbit, type Move, type Snapshot, validSnapshot } from './shared';
type Vec = [number,number,number];
export type Piece = {orbit:Orbit;id:number;position:Vec;markers:Vec[]};
export type State = Piece[];
const directions:Record<string,Vec>={U:[0,1,0],D:[0,-1,0],R:[1,0,0],L:[-1,0,0],F:[0,0,1],B:[0,0,-1]};
const same=(a:Vec,b:Vec)=>a.every((v,i)=>v===b[i]);
const position=(name:string):Vec=>[...name].reduce<Vec>((v,f)=>v.map((x,i)=>x+directions[f]![i]!) as Vec,[0,0,0]);
// Clockwise as viewed from the outside: -90 degrees around the outward normal.
function rotate(v:Vec,axis:number,sign:number):Vec {
  const [x,y,z]=v;
  if(axis===0) return [x,sign*z,-sign*y];
  if(axis===1) return [-sign*z,y,sign*x];
  return [sign*y,-sign*x,z];
}
function frame(name:string):Vec[] {
  if(name.length>1) return [...name].map(f=>directions[f]!);
  const n=directions[name]!, axis=n.findIndex(x=>x!==0), sign=n[axis]!;
  let up:Vec = axis===1 ? [0,0,-sign] : [0,1,0];
  const markers:Vec[]=[];
  for(let i=0;i<4;i++) { markers.push(up); up=rotate(up,axis,sign); }
  return markers;
}
export function solved():State {
  return orbits.flatMap(orbit=>slots[orbit].map((name,id)=>({orbit,id,position:position(name),markers:frame(name)})));
}
export function turn(state:State,move:Move):State {
  const n=directions[move[0]!]!, axis=n.findIndex(x=>x!==0), sign=n[axis]!;
  const count=move.endsWith("'")?3:move.endsWith('2')?2:1;
  return state.map(piece=>{
    if(piece.position[axis]!==sign) return piece;
    let pos=piece.position, markers=piece.markers;
    for(let i=0;i<count;i++) {pos=rotate(pos,axis,sign); markers=markers.map(v=>rotate(v,axis,sign));}
    return {...piece,position:pos,markers};
  });
}
export function snapshot(state:State):Snapshot {
  const result={} as Snapshot;
  for(const orbit of orbits) {
    const pieces:number[]=[],orientation:number[]=[];
    for(const name of slots[orbit]) {
      const piece=state.find(p=>p.orbit===orbit&&same(p.position,position(name)));
      if(!piece) throw new Error(`missing piece at ${name}`);
      pieces.push(piece.id);
      const ori=frame(name).findIndex(v=>same(v,piece.markers[0]!));
      if(ori<0) throw new Error(`invalid orientation at ${name}`);
      // Cubing corner twist counts opposite to the face-name order.
      orientation.push(orbit==="CORNERS" ? (3-ori)%3 : ori);
    }
    result[orbit]={pieces,orientation};
  }
  return validSnapshot(result);
}
