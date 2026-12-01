/** Live preview budgets are independent of the full-resolution photo export. */
export function livePerformance(mobile=false){
 return Object.freeze({mobile,previewWidth:mobile?360:720,previewHeight:mobile?480:960,
  screenWidth:mobile?360:720,screenHeight:mobile?480:960,inferenceEdge:mobile?256:512,
  fps:30,pixelRatio:mobile?1:1.5,shadows:!mobile});
}
export function devicePerformance(){
 return livePerformance(!!globalThis.navigator?.userAgentData?.mobile || !!globalThis.matchMedia?.('(pointer: coarse)').matches);
}
/** A static or unchanged source must not trigger another canvas copy / GPU upload. */
export function screenStamp(source,frozen){return {source,revision:source?.boothFrame??0,frozen};}
export function screenChanged(previous,next){return !previous||previous.source!==next.source||previous.revision!==next.revision||previous.frozen!==next.frozen;}
