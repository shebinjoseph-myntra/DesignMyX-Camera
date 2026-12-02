/** Keep the native frame for editing/export; only the slot animation gets a display copy. */
export async function completeNativeCapture(captured,cfg,{wait,alive,onPhoto,onStage}){
 const photo={source:captured.source,width:captured.width,height:captured.height,capturedAt:Date.now()};
 alive();onPhoto(photo);
 if(cfg.renderPrint){
  await wait(cfg.freezeMs);alive();
  const canvas=await cfg.renderPrint(photo.source,photo.capturedAt);alive();
  const printed={...photo,canvas};
  onPhoto(printed);onStage('CAPTURED');cfg.onSound?.('print');cfg.onCapture?.(printed);
  await wait(cfg.printMs);alive();
 }else onStage('CAPTURED');
 onStage('DONE');
}
