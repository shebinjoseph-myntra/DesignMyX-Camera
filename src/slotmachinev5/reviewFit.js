/** Reserve the measured controls first; only the display Polaroid changes size. */
export function reviewPrintWidth({viewportHeight,contentWidth,occupiedHeight,aspect,maxWidth=360}){
 const available=Math.max(0,viewportHeight-occupiedHeight-8);
 return Math.max(0,Math.min(maxWidth,contentWidth,available*aspect));
}
