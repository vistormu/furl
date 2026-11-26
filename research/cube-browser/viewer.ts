import {affected,slots,type Snapshot,type Orbit} from './shared';
const colors:Record<string,string>={U:'#f4f4f0',D:'#f7dc43',F:'#299d5b',B:'#3e79cf',R:'#c8463f',L:'#eb913b'};
const directions:Record<string,number[]>={U:[0,1,0],D:[0,-1,0],R:[1,0,0],L:[-1,0,0],F:[0,0,1],B:[0,0,-1]};
const layout:Record<string,number[]>={U:[1,0],L:[0,1],F:[1,1],R:[2,1],B:[3,1],D:[1,2]};
const cell=(face:string,p:number[])=>{
  const [x,y,z]=p as [number,number,number];
  return ({U:[x+1,z+1],D:[x+1,1-z],F:[x+1,1-y],B:[1-x,1-y],R:[1-z,1-y],L:[z+1,1-y]} as Record<string,number[]>)[face]!;
};
export function draw(svg:SVGSVGElement,s:Snapshot) {
  const changed=new Set(affected(s).map(a=>`${a.orbit}:${a.position}`));
  const cells:string[]=[];
  for(const orbit of Object.keys(slots) as Orbit[]) slots[orbit].forEach((name,index)=>{
    const piece=s[orbit].pieces[index]!,orientation=s[orbit].orientation[index]!,source=slots[orbit][piece]!;
    const p=[...name].reduce((a,f)=>a.map((v,i)=>v+directions[f]![i]!),[0,0,0]);
    [...name].forEach((face,k)=>{
      const colorFace=orbit==='CENTERS'?source:source[(k+(orbit==='CORNERS'?orientation:-orientation)+name.length)%name.length]!;
      const [col,row]=cell(face,p) as [number,number], [lx,ly]=layout[face] as [number,number];
      const x=lx*112+col*34+4,y=ly*112+row*34+4;
      const isAffected=changed.has(`${orbit}:${index}`);
      cells.push(`<g data-slot="${orbit}:${index}:${k}" data-piece="${orbit}:${piece}" data-affected="${isAffected}" data-orientation="${orientation}"><rect x="${x}" y="${y}" width="31" height="31" fill="${colors[colorFace]}" stroke="${isAffected?'#ff00c8':'#343434'}" stroke-width="${isAffected?3:1}"/><text x="${x+15}" y="${y+19}" text-anchor="middle" font-size="10" fill="#101010">${source}</text>${orbit==='CENTERS'?`<path data-center-mark="${face}" d="M ${x+15} ${y+12} l 0 -8 m -3 3 l 3 -3 l 3 3" transform="rotate(${90*orientation},${x+15},${y+15})" stroke="#101010" fill="none"/>`:''}</g>`);
    });
  });
  svg.innerHTML=cells.join('');
}
