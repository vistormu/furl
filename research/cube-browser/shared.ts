export const slots = {
  CORNERS: ['UFR','URB','UBL','ULF','DRF','DFL','DLB','DBR'],
  EDGES: ['UF','UR','UB','UL','DF','DR','DB','DL','FR','FL','BR','BL'],
  CENTERS: ['U','L','F','R','B','D'],
} as const;
export type Orbit = keyof typeof slots;
export const orbits = Object.keys(slots) as Orbit[];
export const widths: Record<Orbit,number> = {CORNERS:3,EDGES:2,CENTERS:4};
export type Snapshot = Record<Orbit,{pieces:number[];orientation:number[]}>;
export type Move = `${'U'|'R'|'F'|'D'|'L'|'B'}${''|"'"|'2'}`;
export const sequence = ['R','U',"R'","U'"] satisfies Move[];
export function parse(text:string):Move[] {
  const words = text.trim() ? text.trim().split(/\s+/) : [];
  if(words.some(w=>!(/^[URFDLB](2|')?$/).test(w))) throw new Error('research parser supports face turns only');
  return words as Move[];
}
export const inverse = (m:Move):Move => m.endsWith('2') ? m : m.endsWith("'") ? m[0] as Move : `${m}'` as Move;
export function affected(s:Snapshot) {
  return orbits.flatMap(o=>s[o].pieces.flatMap((piece,position)=>
    piece!==position||s[o].orientation[position]!==0 ? [{orbit:o,position,piece,orientation:s[o].orientation[position]!}] : []));
}
export function validSnapshot(s:Snapshot) {
  for(const o of orbits) {
    const data=s[o], n=slots[o].length;
    if(data.pieces.length!==n || new Set(data.pieces).size!==n || data.pieces.some(p=>!Number.isInteger(p)||p<0||p>=n) || data.orientation.length!==n || data.orientation.some(t=>!Number.isInteger(t)||t<0||t>=widths[o])) throw new Error(`invalid ${o} state`);
  }
  return s;
}
