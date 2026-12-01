/** One timing source keeps paper delivery, camera movement and the result hand-off in sync. */
export const CAPTURE_MOTION = Object.freeze({ freezeMs: 400, printMs: 3250, delay: 0.18, feed: 1.65, settle: 0.12, lift: 1, pullBack: 1.55 });

/** Rollers accelerate, feed steadily, then decelerate without a stop/start in the middle. */
export function paperFeed(progress) {
  const t = Math.max(0, Math.min(1, progress)), ramp = 0.16;
  if (t < ramp) return t * t / (2 * ramp * (1 - ramp));
  if (t > 1 - ramp) return 1 - (1 - t) ** 2 / (2 * ramp * (1 - ramp));
  return (t - ramp / 2) / (1 - ramp);
}
