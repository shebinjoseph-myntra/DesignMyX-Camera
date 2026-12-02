const clamp=value=>Math.max(-1,Math.min(1,value));
/** Relative pitch/roll, calibrated to how the guest is holding the phone. */
export function mapDeviceTilt(event,origin,screenAngle=0){
 if(!Number.isFinite(event.beta)||!Number.isFinite(event.gamma))return null;
 const angle=((screenAngle%360)+360)%360;
 const neutral=!origin||origin.angle!==angle?{beta:event.beta,gamma:event.gamma,angle}:origin;
 // Shortest angular distance avoids a jump when pitch crosses -180/180.
 const beta=((event.beta-neutral.beta+540)%360)-180,gamma=event.gamma-neutral.gamma;
 const radians=angle*Math.PI/180;
 const x=clamp((gamma*Math.cos(radians)+beta*Math.sin(radians))/25);
 const y=clamp((beta*Math.cos(radians)-gamma*Math.sin(radians))/25);
 return {origin:neutral,x:.5+x*.5,y:.5+y*.5};
}
export function motionPermissionNeeded(env=globalThis){return typeof env.DeviceOrientationEvent?.requestPermission==='function';}
export async function requestMotionAccess(env=globalThis){
 try{return !motionPermissionNeeded(env)||await env.DeviceOrientationEvent.requestPermission()==='granted';}catch{return false;}
}
