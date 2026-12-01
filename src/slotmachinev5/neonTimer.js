import {createNeonDisplay} from '../slotmachine/neonDisplay.js';
/** Neon stays decorative at rest, then makes the short preparation delay explicit. */
export function createNeonTimer({reduced=false}={}){
 const base=createNeonDisplay({reduced}),canvas=document.createElement('canvas');canvas.width=canvas.height=384;
 const x=canvas.getContext('2d');
 return {canvas,setPattern:base.setPattern,draw(time,state){
  base.draw(time);x.clearRect(0,0,384,384);x.drawImage(base.canvas,0,0);
  if(state.mode==='countdown'){
   x.fillStyle='#140c1299';x.fillRect(0,0,384,320);x.textAlign='center';x.textBaseline='middle';x.font='500 164px ui-monospace,monospace';x.fillStyle='#fff4fa';x.fillText(state.label,192,159);
  }
  const shade=x.createLinearGradient(0,285,0,384);shade.addColorStop(0,'#140c1200');shade.addColorStop(.4,'#140c12f5');x.fillStyle=shade;x.fillRect(0,285,384,99);
  x.textAlign='center';x.textBaseline='middle';x.fillStyle='#f7c5e3';x.font='500 34px ui-monospace,monospace';
  const text=state.mode==='countdown'?'HOLD STILL':state.mode==='printing'?'PRINTING':state.mode==='printed'?'PRINT READY':state.seconds===0?'NO DELAY':`${state.seconds}s DELAY`;
  x.fillText(text,192,348);
 }};
}
