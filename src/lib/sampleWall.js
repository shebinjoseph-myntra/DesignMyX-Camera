// Original vector placeholders: no real attendee photographs or local data are published.
export function sampleWall(){
  const palettes=[['#f6b8ff','#ff2e78'],['#a9d8ff','#1027ff'],['#d4ff00','#00a87c'],['#ff9adf','#8a3dff'],['#ffe600','#ff713c'],['#00e5ff','#2077c7']];
  return Array.from({length:216},(_,i)=>{
    const [a,b]=palettes[i%palettes.length];
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="540" viewBox="0 0 360 540"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path fill="#faf7f0" d="M0 0h360v540H0z"/><path fill="url(#g)" d="M18 18h324v412H18z"/><circle cx="180" cy="167" r="65" fill="#111" opacity=".8"/><path d="M55 430v-65a125 125 0 0 1 250 0v65" fill="#111" opacity=".8"/><path d="M-40 345Q180 455 410 285" stroke="${a}" stroke-width="42" fill="none"/><text x="180" y="480" text-anchor="middle" font-family="Arial,sans-serif" font-size="29" font-weight="900">designMYX ’26</text><text x="180" y="510" text-anchor="middle" font-family="monospace" font-size="11" fill="#777">SAMPLE CARD · WALL PREVIEW</text></svg>`;
    return {id:`sample-${i}`,name:`Sample ${String(i+1).padStart(2,'0')}`,url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)};
  });
}
