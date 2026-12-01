import * as THREE from 'three';
export const PODIUM_SCREEN_TOP = .81;
export function portraitFraming(housingWidth, bottom, aspect=9/16) {
  const visH=Math.max(7.8,(housingWidth+.34)/aspect*1.06),cx=-Math.sin(.16)*.53,az=0,el=.025;
  const d=visH/2/Math.tan(THREE.MathUtils.degToRad(24/2))+.45;
  const probe=new THREE.PerspectiveCamera(24,aspect,.1,100),point=new THREE.Vector3(0,bottom-.002,-1.05);
  let lo=-15,hi=15;
  for(let i=0;i<24;i++){
    const cy=(lo+hi)/2;probe.position.set(cx,cy+el*d,d);probe.lookAt(cx,cy,.2);probe.updateMatrixWorld();
    const y=point.clone().project(probe).y;
    if(y>1-2*PODIUM_SCREEN_TOP)lo=cy;else hi=cy;
  }
  return {visH,cx,cy:(lo+hi)/2,az,el};
}
