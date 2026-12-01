export const TIMER_OPTIONS = Object.freeze([0, 1, 2, 3, 4, 5, 10]);
export const validTimer = (value, fallback = 3) => TIMER_OPTIONS.includes(value) ? value : fallback;
export const validPlacement = value => value === 'floating' ? 'floating' : 'podium';
export function floatingPose(time, reduced = false) {
  return { lift: .22 + (reduced ? 0 : Math.sin(time * 1.35) * .055), tilt: reduced ? 0 : Math.sin(time * .8) * .007 };
}

/** Center the complete hovering cabinet rather than its former podium contact point. */
export function floatingFraming(base, top, bottom) {
  return {...base,cx:0,cy:(top+bottom)/2+floatingPose(0,true).lift-base.el*.6};
}
