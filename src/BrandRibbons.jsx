import { useEffect, useState } from "react";

// Decorative bands use the event's signature, acid and Klein-blue palettes.
export default function BrandRibbons() {
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotion(!media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const text = Array(18).fill("designMYX ’26 ✳ ").join("");
  return <svg className="brand-ribbons" viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="myx-pink"><stop stopColor="#F6B8FF"/><stop offset=".38" stopColor="#FF33CC"/><stop offset=".7" stopColor="#FF2E78"/><stop offset="1" stopColor="#FF2424"/></linearGradient>
      <linearGradient id="myx-blue" x1="1" x2="0" y2="1"><stop stopColor="#A9D8FF"/><stop offset=".5" stopColor="#2F6BFF"/><stop offset="1" stopColor="#1027FF"/></linearGradient>
      <linearGradient id="myx-acid" x2="1" y2="1"><stop stopColor="#F4FF6B"/><stop offset=".5" stopColor="#7DFF3A"/><stop offset="1" stopColor="#00E0A0"/></linearGradient>
      <path id="pink-band" d="M -220 170 C 60 -120 330 -65 680 5 S 1330 150 1800 -70">{motion && <animate attributeName="d" values="M -220 170 C 60 -120 330 -65 680 5 S 1330 150 1800 -70;M -220 100 C 60 -80 330 25 680 60 S 1330 40 1800 -120;M -220 170 C 60 -120 330 -65 680 5 S 1330 150 1800 -70" dur="12s" repeatCount="indefinite"/>}</path>
      <path id="blue-band" d="M 1730 190 C 1420 210 1740 580 1520 810 S 650 1080 -180 875">{motion && <animate attributeName="d" values="M 1730 190 C 1420 210 1740 580 1520 810 S 650 1080 -180 875;M 1730 125 C 1500 270 1640 640 1460 850 S 650 1000 -180 930;M 1730 190 C 1420 210 1740 580 1520 810 S 650 1080 -180 875" dur="15s" repeatCount="indefinite"/>}</path>
      <path id="acid-band" d="M -170 360 C 155 560 -140 710 10 910 S 135 1080 340 1100">{motion && <animate attributeName="d" values="M -170 360 C 155 560 -140 710 10 910 S 135 1080 340 1100;M -170 280 C 70 600 -70 760 50 900 S 170 1050 340 1100;M -170 360 C 155 560 -140 710 10 910 S 135 1080 340 1100" dur="11s" repeatCount="indefinite"/>}</path>
    </defs>
    {[['pink-band','myx-pink',78,'pink'],['blue-band','myx-blue',82,'blue'],['acid-band','myx-acid',52,'acid']].map(([id, gradient, width, tone]) => <g key={id} className={`brand-band brand-band-${tone}`}>
      <use href={`#${id}`} fill="none" stroke={`url(#${gradient})`} strokeWidth={width + 2}/>
      <use href={`#${id}`} fill="none" stroke="#ffffff" strokeOpacity=".24" strokeWidth="1" transform={`translate(0,${-width / 2})`}/>
      <text dy={tone === 'acid' ? 10 : 14} fill={tone === 'blue' ? '#ffffff' : '#090909'} fontFamily="Archivo, Arial Black, sans-serif" fontWeight="900" fontSize={tone === 'acid' ? 29 : 42} letterSpacing="-1">
        <textPath href={`#${id}`} startOffset="-720">{text}{motion && <animate attributeName="startOffset" from="-720" to="0" dur={tone === 'blue' ? '16s' : '20s'} repeatCount="indefinite"/>}</textPath>
      </text>
    </g>)}
  </svg>;
}
