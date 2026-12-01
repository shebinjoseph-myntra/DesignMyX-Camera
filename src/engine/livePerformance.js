/** Live preview budgets are independent of the full-resolution photo export. */
export function livePerformance(mobile=false){
 return Object.freeze({mobile,previewWidth:mobile?540:720,previewHeight:mobile?720:960,
  screenWidth:mobile?540:720,screenHeight:mobile?720:960,inferenceEdge:mobile?256:512,
  fps:30,pixelRatio:mobile?2:1.5,minPixelRatio:mobile?1.5:1,shadows:!mobile});
}
export function devicePerformance(){
 return livePerformance(!!globalThis.navigator?.userAgentData?.mobile || !!globalThis.matchMedia?.('(pointer: coarse)').matches);
}
/** A static or unchanged source must not trigger another canvas copy / GPU upload. */
export function screenStamp(source,frozen){return {source,revision:source?.boothFrame??0,frozen};}
export function screenChanged(previous,next){return !previous||previous.source!==next.source||previous.revision!==next.revision||previous.frozen!==next.frozen;}

// Intentional 30 fps pacing is healthy, not a signal to lower the display resolution.
export function isSlowFrame(seconds,profile){return seconds>(profile.mobile?1/profile.fps*1.35:.026);}
export function lowerPixelRatio(ratio,profile){return Math.max(profile.minPixelRatio,ratio-.25);}
