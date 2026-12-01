/** Live preview budgets are independent of the full-resolution photo export. */
export function livePerformance(mobile=false){
 return Object.freeze({mobile,previewWidth:mobile?540:720,previewHeight:mobile?720:960,
  screenWidth:mobile?540:720,screenHeight:mobile?720:960,inferenceEdge:mobile?256:512,
  fps:30,shadows:!mobile});
}
export function devicePerformance(){
 return livePerformance(!!globalThis.navigator?.userAgentData?.mobile || !!globalThis.matchMedia?.('(pointer: coarse)').matches);
}
/** A static or unchanged source must not trigger another canvas copy / GPU upload. */
export function screenStamp(source,frozen){return {source,revision:source?.boothFrame??0,frozen};}
export function screenChanged(previous,next){return !previous||previous.source!==next.source||previous.revision!==next.revision||previous.frozen!==next.frozen;}

/** Size the model canvas in physical display pixels; camera analysis has its own budget. */
export function modelDrawingSize(cssWidth,cssHeight,devicePixelRatio=1,maxDimension=16384){
 const ratio=Number.isFinite(devicePixelRatio)&&devicePixelRatio>0?devicePixelRatio:1;
 const width=Math.max(1,cssWidth),height=Math.max(1,cssHeight);
 const scale=Math.min(ratio,maxDimension/width,maxDimension/height);
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
