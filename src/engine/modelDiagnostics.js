/** On-device readout only: no network requests or camera image access. */
export function modelDiagnostics(canvas,renderer){
 if(!new URLSearchParams(location.search).has('diagnostics'))return {update(){},destroy(){}};
 const gl=renderer.getContext(),attributes=gl.getContextAttributes();
 const depth=gl.getParameter(gl.DEPTH_BITS),samples=gl.getParameter(gl.SAMPLES);
 const panel=document.createElement('pre');
 panel.setAttribute('role','status');
 Object.assign(panel.style,{position:'fixed',left:'8px',right:'8px',bottom:'8px',zIndex:'3000',margin:'0',padding:'10px',background:'#090909ed',border:'1px solid #ff279f',borderRadius:'8px',color:'#fff',font:'11px/1.5 monospace',whiteSpace:'pre-wrap',pointerEvents:'none'});
 document.body.appendChild(panel);
 let since=performance.now(),frames=0;
 return {
  update(){
   frames++;const now=performance.now();if(now-since<1000)return;
   const box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
   panel.textContent=[`MODEL CHECK · ${__BUILD_REVISION__}`,`Display: ${Math.round(box.width)}×${Math.round(box.height)} CSS · DPR ${dpr}`,`Native target: ${Math.round(box.width*dpr)}×${Math.round(box.height*dpr)}`,`Canvas: ${canvas.width}×${canvas.height} · GPU: ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}`,`Antialias: ${attributes?.antialias?'yes':'no'} · samples: ${samples} · depth: ${depth}`,`Model: ${Math.round(frames*1000/(now-since))} fps`].join('\n');
   since=now;frames=0;
  },
  destroy(){panel.remove();}
 };
}
