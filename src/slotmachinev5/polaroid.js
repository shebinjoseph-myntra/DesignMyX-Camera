import {loadCaptionFont,drawPolaroidCaption} from "../slotmachine/shared/polaroidCaption.js";
import { cropRect } from "../slotbooth/logic.js";
import { polaroidLayout, eventDateLabel } from "./polaroidLayout.js";

/** One rendered artifact feeds the physical print, reveal, download, QR link and wall. */
export async function composePolaroid(source, { format = "portrait", title = "Myntra Design Conference 2026", eventDate = "2026-11-26" } = {}) {
  await loadCaptionFont();
  const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
  const { width: W, height: H, photo: box, bottom } = polaroidLayout({width:sw,height:sh});
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const paper = ctx.createLinearGradient(0,0,W,H); paper.addColorStop(0,"#fffefa"); paper.addColorStop(1,"#f4f2ec");
  ctx.fillStyle = paper; ctx.fillRect(0,0,W,H);
  // Fine photographic paper, rather than flecked watercolour stock.
  const pixels = ctx.getImageData(0,0,W,H);
  let seed = 37;
  for (let i=0;i<pixels.data.length;i+=4) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    const grain = (seed / 4294967296 - .5) * 2;
    for (let channel=0;channel<3;channel++) pixels.data[i+channel] += grain;
  }
  ctx.putImageData(pixels,0,0);
  const crop = cropRect(sw,sh,box.width/box.height);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.save();
  ctx.drawImage(source,crop.sx,crop.sy,crop.sw,crop.sh,box.x,box.y,box.width,box.height); ctx.restore();
  // The captured photo stays unchanged; gloss is confined to the window edges.
  ctx.save();
  ctx.strokeStyle="#00000026";ctx.lineWidth=2;ctx.strokeRect(box.x+1,box.y+1,box.width-2,box.height-2);
  ctx.strokeStyle="#ffffff70";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(box.x,box.y+box.height);ctx.lineTo(box.x,box.y);ctx.lineTo(box.x+box.width,box.y);ctx.stroke();ctx.restore();
  const top = box.y+box.height;
  drawPolaroidCaption(ctx,{width:W,top,bottom,title,date:eventDateLabel(eventDate)});
  return canvas;
}
