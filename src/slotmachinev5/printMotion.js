import * as THREE from 'three';
import {paperFeed} from '../slotmachine/captureMotion.js';
import {smoothStage} from './stageMotion.js';
export const PRINT_MOTION=Object.freeze({delay:.12,feed:1.35,settle:.16,lift:.95,freezeMs:280,printMs:2700});
export function printPhase(elapsed){
  const t=Math.max(0,elapsed),releaseAt=PRINT_MOTION.feed+PRINT_MOTION.settle;
  return {feed:paperFeed(t/PRINT_MOTION.feed),release:smoothStage((t-releaseAt)/PRINT_MOTION.lift),released:t>=releaseAt};
}
/** Camera-facing handoff sheet; the slot feed and final DOM card share the same image. */
export function paperTargetVertices(camera,aspect,segments,options={}){
  const screenWidth=options.screenWidth ?? .77;
  const screenY=options.screenY ?? (.065+camera.aspect*screenWidth/(2*aspect));
  camera.updateMatrixWorld();
  const depth=Math.max(4,camera.position.z-3),height=2*depth*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const width=height*camera.aspect*screenWidth,cardHeight=width/aspect;
  const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
  const forward=new THREE.Vector3();camera.getWorldDirection(forward);
  const center=camera.position.clone().addScaledVector(forward,depth).addScaledVector(up,(.5-screenY)*height);
  const tilt=THREE.MathUtils.degToRad(-1),r=right.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up,Math.sin(tilt)),u=up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(right,-Math.sin(tilt));
  const points=new Float32Array((segments+1)*2*3);
  for(let j=0;j<=segments;j++)for(let side=0;side<2;side++){
    const p=center.clone().addScaledVector(r,(side-.5)*width).addScaledVector(u,(.5-j/segments)*cardHeight);
    points.set([p.x,p.y,p.z],(j*2+side)*3);
  }
  return points;
}
