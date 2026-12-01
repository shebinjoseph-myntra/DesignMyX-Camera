import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {validDelay,DELAYS} from './delayState.js';

/** Five tactile detents: the engraved label and moving thumb form one physical control. */
export function createDelaySwitch({add,parent,shape,x,y,z}){
 const pigment=hex=>new THREE.Color(hex).convertSRGBToLinear();
 const surround=new THREE.MeshStandardMaterial({color:pigment('#8d5f73'),metalness:.48,roughness:.36,envMapIntensity:.6});
 const yellow=new THREE.MeshPhysicalMaterial({color:pigment('#ffd34f'),metalness:.12,roughness:.27,clearcoat:.55,clearcoatRoughness:.2,envMapIntensity:.7});
 const trackX=x,travel=.30;
 add(new RoundedBoxGeometry(.49,.096,.022,4,.025),surround,trackX,y,z+.006,parent).name='delay-selector-machined-rim';
 add(new THREE.ShapeGeometry(shape(.445,.062,.03,.03)),new THREE.MeshBasicMaterial({color:0x30212c}),trackX,y,z+.02,parent).name='delay-selector-recess';
 const thumb=new THREE.Group();thumb.position.set(trackX-travel/2,y,z+.045);parent.add(thumb);
 add(new RoundedBoxGeometry(.105,.123,.06,4,.014),yellow,0,0,0,thumb).name='yellow-delay-selector-thumb';
 // Fine grip ribs catch the light and make the direction of travel evident.
 const grip=new THREE.MeshStandardMaterial({color:pigment('#b77b23'),metalness:.2,roughness:.46});
 for(const offset of [-.023,0,.023])add(new RoundedBoxGeometry(.006,.059,.006,2,.002),grip,offset,0,.031,thumb);
 const tickMat=new THREE.MeshBasicMaterial({color:0x72404f});
 for(let i=0;i<DELAYS.length;i++)add(new THREE.PlaneGeometry(.008,.015),tickMat,trackX-travel/2+travel*i/(DELAYS.length-1),y-.069,z+.018,parent);
 function labelPlane(width,height,px,py){
  const canvas=document.createElement('canvas');canvas.width=Math.round(width*1600);canvas.height=Math.round(height*1600);
  const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;texture.anisotropy=8;
  add(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}),px,py,z+.022,parent);
  return {canvas,texture,ctx:canvas.getContext('2d')};
 }
 const title=labelPlane(.32,.15,x-.425,y);
 title.ctx.fillStyle='#382432';title.ctx.textAlign='left';title.ctx.textBaseline='middle';title.ctx.font='600 96px Arial,sans-serif';
 title.ctx.fillText('SHUTTER',4,69);title.ctx.fillText('DELAY',4,175);title.texture.needsUpdate=true;
 const readout=labelPlane(.18,.12,x+.365,y);
 const hit=add(new THREE.PlaneGeometry(1.12,.22),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),x-.06,y,z+.09,parent);hit.name='shutter-delay-control-hit-target';
 let last=null,pressed=false;
 return {hit,setPressed(value){pressed=value;},update(value,dt,reduced){
  const seconds=validDelay(value),target=trackX-travel/2+travel*DELAYS.indexOf(seconds)/(DELAYS.length-1),ease=reduced?1:1-Math.exp(-dt*24);
  thumb.position.x+=(target-thumb.position.x)*ease;
  thumb.position.z+=((z+(pressed ? .032 : .045))-thumb.position.z)*ease;
  if(seconds===last)return;last=seconds;
  const {ctx,texture,canvas}=readout;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#382432';ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='600 132px Arial,sans-serif';ctx.fillText(`${seconds}s`,4,canvas.height/2);texture.needsUpdate=true;
 }};
}
