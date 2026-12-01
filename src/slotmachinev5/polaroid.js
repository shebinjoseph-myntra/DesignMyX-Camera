import {loadCaptionFont,drawPolaroidCaption} from "../slotmachine/shared/polaroidCaption.js";
import { polaroidLayout, eventDateLabel } from "./polaroidLayout.js";

/** One rendered artifact feeds the physical print, reveal, download, QR link and wall. */
export async function composePolaroid(source, { title = "Myntra Design Conference 2026", eventDate = "2026-11-26" } = {}) {
  await loadCaptionFont();
  const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
  const { width: W, height: H, photo: box, bottom } = polaroidLayout({width:sw,height:sh});
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const paper = ctx.createLinearGradient(0,0,W,H); paper.addColorStop(0,"#fffefa"); paper.addColorStop(1,"#f4f2ec");
  ctx.fillStyle = paper; ctx.fillRect(0,0,W,H);
  // Keep every camera pixel, including the preview's ribbons; no crop, scale or photo filter.
  ctx.drawImage(source,box.x,box.y);
  const top = box.y+box.height;
  drawPolaroidCaption(ctx,{width:W,top,bottom,title,date:eventDateLabel(eventDate)});
  return canvas;
}
