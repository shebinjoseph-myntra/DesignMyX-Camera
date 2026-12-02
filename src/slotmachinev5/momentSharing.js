/** Web Share cannot select a target app. File sharing stays under the guest's control. */
export function canShareMoment(file,nav=globalThis.navigator){
 try{return !!nav?.share && !!nav?.canShare?.({files:[file]});}catch{return false;}
}
export function shareMoment(file,nav=globalThis.navigator){
 // Call directly from a tap with an already prepared file to retain user activation.
 return nav.share({files:[file]});
}
export function momentFile(output,capturedAt){
 return new File([output.blob],`my-moment-${capturedAt}.${output.extension}`,{type:output.blob.type});
}
