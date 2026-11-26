import * as THREE from 'three';
import {slots,orbits,type Snapshot,type Orbit,affected} from '../cube-browser/shared';
import {families,type Turn} from './api';
export type Pose={position:THREE.Vector3;quaternion:THREE.Quaternion};
const normal:Record<string,THREE.Vector3>={U:new THREE.Vector3(0,1,0),D:new THREE.Vector3(0,-1,0),R:new THREE.Vector3(1,0,0),L:new THREE.Vector3(-1,0,0),F:new THREE.Vector3(0,0,1),B:new THREE.Vector3(0,0,-1)};
const color:Record<string,number>={U:0xf4f4f0,D:0xf7dc43,F:0x299d5b,B:0x3e79cf,R:0xc8463f,L:0xeb913b};
const centerUp=(face:string)=>face==='U'?new THREE.Vector3(0,0,-1):face==='D'?new THREE.Vector3(0,0,1):new THREE.Vector3(0,1,0);
const position=(label:string)=>[...label].reduce((sum,c)=>sum.add(normal[c]!),new THREE.Vector3());
const basis=(a:THREE.Vector3,b:THREE.Vector3)=>new THREE.Matrix4().makeBasis(a,b,new THREE.Vector3().crossVectors(a,b));
export function targetPoses(s:Snapshot):Map<string,Pose>{
  const result=new Map<string,Pose>();
  for(const orbit of orbits)slots[orbit].forEach((destination,at)=>{
    const id=s[orbit].pieces[at]!,source=slots[orbit][id]!,orientation=s[orbit].orientation[at]!;
    let a:THREE.Vector3,b:THREE.Vector3,ta:THREE.Vector3,tb:THREE.Vector3;
    if(orbit==='CENTERS'){
      a=normal[source]!,b=centerUp(source);ta=normal[destination]!;tb=centerUp(destination).applyAxisAngle(ta,-Math.PI/2*orientation);
    }else{
      a=normal[source[0]!]!,b=normal[source[1]!]!;
      const width=destination.length,offset=(width-orientation)%width;
      ta=normal[destination[offset]!]!;tb=normal[destination[(offset+1)%width]!]!;
      // The zero marker occupies index -orientation in the slot frame.
    }
    const matrix=basis(ta,tb).multiply(basis(a,b).transpose());
    result.set(`${orbit}:${id}`,{position:position(destination),quaternion:new THREE.Quaternion().setFromRotationMatrix(matrix).normalize()});
  });
  return result;
}
export const axes:Record<string,{axis:THREE.Vector3;layers:number[];sign:number}>={};
for(const [name,axis,layers,sign]of [
  ['R','R',[1],-1],['L','R',[-1],1],['U','U',[1],-1],['D','U',[-1],1],['F','F',[1],-1],['B','F',[-1],1],
  ['Rw','R',[0,1],-1],['Lw','R',[-1,0],1],['Uw','U',[0,1],-1],['Dw','U',[-1,0],1],['Fw','F',[0,1],-1],['Bw','F',[-1,0],1],
  ['M','R',[0],1],['E','U',[0],1],['S','F',[0],-1],['x','R',[-1,0,1],-1],['y','U',[-1,0,1],-1],['z','F',[-1,0,1],-1],
] as const)axes[name]={axis:normal[axis]!,layers:[...layers],sign};
export function interpolated(before:Snapshot,after:Snapshot,move:Turn,progress:number):Map<string,Pose>{
  if(!Number.isFinite(progress)||progress<0||progress>1)throw new Error('invalid animation progress');
  if(progress===1)return targetPoses(after);
  const result=targetPoses(before),geometry=axes[families[move.family]!]!;
  const q=new THREE.Quaternion().setFromAxisAngle(geometry.axis,geometry.sign*(move.reversed?-1:1)*move.amount*Math.PI/2*progress);
  for(const pose of result.values())if(geometry.layers.includes(Math.round(pose.position.dot(geometry.axis)))){pose.position.applyQuaternion(q);pose.quaternion.premultiply(q);}
  return result;
}
export class CubeView{
  renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(34,1,0.1,100);
  pieces=new Map<string,THREE.Group>();highlights=new Map<string,THREE.LineSegments>();
  constructor(canvas:HTMLCanvasElement){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});this.renderer.setSize(420,420,false);this.renderer.setPixelRatio(1);this.renderer.setClearColor(0x17191c);
    this.camera.position.set(6,5,7);this.camera.lookAt(0,0,0);
    for(const orbit of orbits)slots[orbit].forEach((label,id)=>{
      const piece=new THREE.Group();piece.userData={identity:`${orbit}:${id}`,solved:position(label).toArray()};
      piece.add(new THREE.Mesh(new THREE.BoxGeometry(.94,.94,.94),new THREE.MeshBasicMaterial({color:0x202327})));
      for(const face of label){
        const sticker=new THREE.Mesh(new THREE.PlaneGeometry(.82,.82),new THREE.MeshBasicMaterial({color:color[face]!,side:THREE.DoubleSide}));
        sticker.position.copy(normal[face]!).multiplyScalar(.478);sticker.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal[face]!);piece.add(sticker);
        if(orbit==='CENTERS'){
          const up=centerUp(face),right=new THREE.Vector3().crossVectors(up,normal[face]!),origin=normal[face]!.clone().multiplyScalar(.482);
          const points=[origin.clone().addScaledVector(up,.23),origin.clone().addScaledVector(up,-.15),origin.clone().addScaledVector(up,.23),origin.clone().addScaledVector(up,.10).addScaledVector(right,.10),origin.clone().addScaledVector(up,.23),origin.clone().addScaledVector(up,.10).addScaledVector(right,-.10)];
          piece.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x101010})));
        }
      }
      const outline=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),new THREE.LineBasicMaterial({color:0xff00c8}));outline.visible=false;piece.add(outline);
      this.pieces.set(`${orbit}:${id}`,piece);this.highlights.set(`${orbit}:${id}`,outline);this.scene.add(piece);
    });
  }
  render(snapshot:Snapshot,poses=targetPoses(snapshot)){
    const changed=new Set(affected(snapshot).map(a=>`${a.orbit}:${a.piece}`));
    for(const [id,pose]of poses){const piece=this.pieces.get(id)!;piece.position.copy(pose.position);piece.quaternion.copy(pose.quaternion);piece.updateMatrixWorld(true);this.highlights.get(id)!.visible=changed.has(id);}
    this.renderer.render(this.scene,this.camera);
  }
  cameraAngle(){this.camera.position.set(-6,4,7);this.camera.lookAt(0,0,0);}
  report(){return [...this.pieces].map(([id,piece])=>({id,position:piece.position.toArray(),quaternion:piece.quaternion.toArray(),matrix:piece.matrixWorld.toArray(),highlight:this.highlights.get(id)!.visible}));}
  pixelCount(){const gl=this.renderer.getContext(),pixels=new Uint8Array(420*420*4);gl.readPixels(0,0,420,420,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let nonBackground=0;for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]!-23)+Math.abs(pixels[i+1]!-25)+Math.abs(pixels[i+2]!-28)>20)nonBackground++;return nonBackground;}
  dispose(){this.scene.traverse(object=>{if(object instanceof THREE.Mesh||object instanceof THREE.LineSegments){object.geometry.dispose();for(const material of Array.isArray(object.material)?object.material:[object.material])material.dispose();}});this.renderer.dispose();}
}
