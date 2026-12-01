export const REST = Object.freeze({ lift: 0, z: 0, scale: 1, tilt: 0 });
export const COUNTDOWN = Object.freeze({ lift: .32, z: 0, scale: 1, tilt: -.018 });
export const REVEAL = Object.freeze({ lift: 5.2, z: -1.2, scale: .75, tilt: 0 });
export const smoothStage = t => { const q = Math.max(0, Math.min(1, t)); return q*q*q*(q*(q*6-15)+10); };
export function stageAt(from, to, progress) {
  const e = smoothStage(progress);
  return Object.fromEntries(Object.keys(REST).map(key => [key, from[key] + (to[key]-from[key])*e]));
}
/** Minimum resting foot clearance is zero; lifted/miniaturized poses clear the podium. */
export const footClearance = (pose, footY) => pose.lift + footY * (pose.scale - 1);
