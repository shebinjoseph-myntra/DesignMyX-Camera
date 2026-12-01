let fontReady;
export function loadCaptionFont() {
  if (!fontReady) fontReady = Promise.all([
    ['Booth Display','identity-2.ttf','900'], ['Booth Mono','identity-3.ttf','400']
  ].map(async ([family, file, weight]) => {
    const face = new FontFace(family, `url(${import.meta.env.BASE_URL}fonts/${file})`, { weight });
    await face.load(); document.fonts.add(face);
  })).catch(() => {});
  return fontReady;
}
export function drawPolaroidCaption(ctx, { width, top, bottom, title, date }) {
  const event = title.trim() || 'Myntra Design Conference 2026';
  const branded = /myntra design conference/i.test(event);
  const name = branded ? 'designMYX ’26' : event.replace(/\s+20\d{2}$/,'');
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#766773'; ctx.font = `400 ${Math.round(width * .016)}px "Booth Mono",monospace`;
  ctx.fillText('I WAS IN THE MYX', width / 2, top + bottom * .16);
  let size = width * .079;
  const font = () => `900 ${size}px "Booth Display","Arial Black",sans-serif`;
  ctx.font = font(); const available = width * .84;
  if (ctx.measureText(name).width > available) { size *= available / ctx.measureText(name).width; ctx.font = font(); }
  ctx.fillStyle = '#161218'; ctx.fillText(name, width / 2, top + bottom * .43);
  ctx.font = `400 ${Math.round(width * .015)}px "Booth Mono",monospace`;
  ctx.fillStyle = '#6d626b'; ctx.fillText(branded ? 'MYNTRA DESIGN CONFERENCE' : 'A MOMENT TO REMEMBER', width / 2, top + bottom * .65);
  const lineY = top + bottom * .83;
  const gradient = ctx.createLinearGradient(width * .15, 0, width * .85, 0);
  gradient.addColorStop(0, '#f6b8ff'); gradient.addColorStop(.5, '#ff33cc'); gradient.addColorStop(1, '#ff2424');
  ctx.fillStyle = gradient; ctx.fillRect(width * .18, lineY - 1, width * .16, 3); ctx.fillRect(width * .66, lineY - 1, width * .16, 3);
  ctx.fillStyle = '#766773'; ctx.font = `400 ${Math.round(width * .016)}px "Booth Mono",monospace`; ctx.fillText(date, width / 2, lineY);
  ctx.restore();
}
