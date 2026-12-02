/** Fit the display Polaroid inside an allocated photo slot, leaving its controls untouched. */
export function reviewPrintWidth({viewportHeight,contentWidth,occupiedHeight,aspect,maxWidth=360}){
 const available=Math.max(0,viewportHeight-occupiedHeight-8);
 return Math.max(0,Math.min(maxWidth,contentWidth,available*aspect));
}
