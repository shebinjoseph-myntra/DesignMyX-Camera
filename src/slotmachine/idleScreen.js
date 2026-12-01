import { cropRect } from "../slotbooth/logic.js";

/** The approved concept's bright ribbons fill the screen until the camera starts. */
export function createIdleScreen(ar = 16 / 10) {
  const canvas = document.createElement("canvas");
  canvas.boothFrame = 0;
  canvas.width = 1280; canvas.height = Math.round(1280 / ar);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f4c8ee";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const image = new Image();
  image.onload = () => {
    const r = cropRect(image.naturalWidth, image.naturalHeight, ar);
    ctx.drawImage(image, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
    canvas.boothFrame++;
  };
  image.src = import.meta.env.BASE_URL + "booth-screen-ribbons.png";
  return canvas;
}
