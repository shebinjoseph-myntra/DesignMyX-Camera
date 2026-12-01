import {waitForShutter} from "./shutterClock.js";
import {createRibbonPreviewCache,drawOccludedRibbon,drawPreviewRibbonSnapshot} from "./ribbonPreview.js";
import {sourceSize,cameraConstraints,maximizeCameraResolution,previewDimensions,containRect} from "./photoSource.js";
import {devicePerformance} from "./livePerformance.js";
import {createWorkerSegmenter} from "./segmenterWorker.js";
import {refinePersonMask,maskIsFresh} from "./personMask.js";
// Camera + face tags + 3D ribbon + compositing engine.
// Imperative on purpose (rAF loop, WebGL, MediaPipe) — React owns the UI around it and drives it through the returned API.
import * as THREE from "three";
import { canCaptureVideo } from "./cameraState.js";
import { captureDimensions } from "./captureDimensions.js";
import { FaceDetector, ImageSegmenter, HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export const GRADS=[
  ["#f6b8ff","#ff33cc","#ff2e78","#ff2424"],
  ["#a9d8ff","#2f6bff","#1027ff","#0a0f8f"],
  ["#00e5ff","#7cff4f","#ffe600","#ff3fa0"],
  ["#ffd36b","#ffa23e","#ff5c5c","#ff2e78"],
  ["#ffffff","#d9d9d9","#9a9a9a","#4a4a4a"]
];

export function createBooth(els, ui){
  const performanceProfile=devicePerformance();
  const lightweightAR=ui.lightweightAR?.()===true;
  const nativeFrame=ui.nativeFrame?.()===true;
  let displayedRibbons=false,displayedMask=false,cameraFacing="user",previewPaused=false;
  const ribbonPreviewCache=createRibbonPreviewCache(15);
  const MP_VER="0.10.14";
  const WASM="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@"+MP_VER+"/wasm";
  // Candidate URLs, tried in order. Put files in ./models/ to self-host (first choice, works offline).
  const FACE_MODELS=[
    "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite",
    "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite"
  ];
  const SEG_MODELS=[
    "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite",
    "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite",
    "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite"
  ];
  const HAND_MODELS=[
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task",
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
  ];
  const PALETTE=["#ff5c93","#7b5cff","#2ad4c0","#ffa23e","#4aa8ff","#c45cff","#3ddc8c","#ff7a5c"];
  const stage=els.stage, video=els.video, overlay=els.overlay;
  const scene=els.scene, sctx=scene.getContext("2d");
  const ribbonCanvas=els.ribbonCanvas;
  const personC=document.createElement("canvas"), pctx2=personC.getContext("2d");
  const maskCanvas=document.createElement("canvas"), mctx=maskCanvas.getContext("2d");
  const countEl=els.count, countNum=els.countNum, flash=els.flash;
  const nameEditor=els.nameEditor, nameInput=els.nameInput;
  const cap=els.cap, cctx=cap.getContext("2d");
  const setStatus=(state,text)=>ui.status&&ui.status(state,text);
  const setFoot=(cls,msg)=>ui.foot&&ui.foot(cls,msg);
  const setSeg=(msg)=>ui.seg&&ui.seg(msg);
  const emitState=()=>ui.state&&ui.state({running,busy,starting});
  const todayStr=new Date().toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"}).toUpperCase();
  let starting=false, destroyed=false, visionStartTimer=null, visionStartFrame=null, startupEpoch=0;

  let stream=null, running=false, busy=false, stillProcessing=false, rafId=null, captureEpoch=0;
  let handLandmarker=null, lastHands=[], segKind="selfie";
  // ribbons live in two layers: BACK (behind the person) and FRONT (flowing across the body, never across faces).
  // Which ribbons go in front depends on how much of the body is in frame (see updateBodyMode).
  let frontN=0, bodyExt=0, frontTarget=0, frontVote=0;
  const backC=document.createElement("canvas"), backX=backC.getContext("2d");
  const frontC=document.createElement("canvas"), frontX=frontC.getContext("2d");
  const frontCutC=document.createElement("canvas"), frontCutX=frontCutC.getContext("2d");
  const handsC=document.createElement("canvas"), handsX=handsC.getContext("2d");
  let detector=null, segmenter=null, modelLoading=null, lastVideoTime=-1, colorIx=0;
  let segEnabled=true, haveMask=false, maskUpdatedAt=-Infinity, maskHistory=null, maskRegion=null, maskLatency=0, lastSegAt=-Infinity;
  const COUNT_FROM=3, TICK_MS=1000; // 3-second countdown

  let tracks=[];          // {id,x,y,w,h,name,color,missed}
  const tagEls=new Map(); // id -> element
  let nextId=1, editingId=null;

  // ---------- frames ----------
  let frames=[], activeFrame=ui.ribbonsEnabled?.()===false?"none":"designmyx";
  const DMYX_GRAD=["#f6b8ff","#ff33cc","#ff2e78","#ff2424"];
  // Keyed designMYX title frame (black removed → transparent) as a ready-to-use PNG overlay.
  const DMYX_IMG="designmyx-frame.png"; // sibling file (keep next to this HTML)
  // ---- gradient presets (from the designMYX colour system) ----

  /* =====================================================================
     Faithful designMYX ribbon renderer — ported from the ribbon tool:
     a flat strip swept along a 3D spine with parallel-transport frames,
     a GLSL shader doing the gradient ramp + scrolling text tile +
     iridescence/shading/fog, and the tool's hero camera pose.
     (Open Sora face used in place of the licensed Owners XXWide.)
  ===================================================================== */
  const TAU=Math.PI*2, DEG=Math.PI/180;
  const params={ undulate:1, twist:1, loop:12, speed:1 };
  let rbT=0, rbLast=performance.now();

  const vertexShader=`
    attribute float aT;
    varying vec2 vUv; varying float vT; varying vec3 vN; varying vec3 vViewPos;
    void main(){ vUv=uv; vT=aT;
      vec4 mv=modelViewMatrix*vec4(position,1.0); vViewPos=mv.xyz;
      vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }`;
  const fragmentShader=`
    #define TAU 6.28318530718
    uniform sampler2D uMap;
    uniform float uTileLen,uOffset,uGradCycles,uGradShift;
    uniform vec3 uC0,uC1,uC2,uC3;
    uniform vec3 uBg,uText,uBackBg,uBackText,uEdge;
    uniform float uBgRamp,uTextRamp,uBackBgRamp,uBackTextRamp,uEdgeRamp,uEdgeOn,uEdgeW;
    uniform float uIri,uIriMul,uShade,uGloss,uFogNear,uFogFar,uBackReadable,uFogAlpha;
    uniform vec3 uLight;
    varying vec2 vUv; varying float vT; varying vec3 vN; varying vec3 vViewPos;
    vec3 ramp(float x){ x=1.0-abs(fract(x*0.5)*2.0-1.0);
      vec3 c=mix(uC0,uC1,smoothstep(0.0,0.34,x));
      c=mix(c,uC2,smoothstep(0.34,0.67,x));
      return mix(c,uC3,smoothstep(0.67,1.0,x)); }
    void main(){
      bool front=gl_FrontFacing;
      vec3 rc=ramp(vT*uGradCycles*2.0+vUv.y*0.25+uGradShift);
      vec3 bg = front? mix(uBg,rc,uBgRamp) : mix(uBackBg,rc,uBackBgRamp);
      vec3 ink= front? mix(uText,rc,uTextRamp) : mix(uBackText,rc,uBackTextRamp);
      float u=vUv.x/uTileLen - uOffset;
      if(!front && uBackReadable>0.5) u=-u;
      float m=texture2D(uMap, vec2(u,vUv.y)).a;
      vec3 col=mix(bg,ink,m);
      float d=min(vUv.y,1.0-vUv.y);
      float edge=uEdgeOn*(1.0-smoothstep(uEdgeW,uEdgeW+fwidth(vUv.y)*1.5,d));
      col=mix(col,mix(uEdge,rc,uEdgeRamp),edge);
      vec3 N=normalize(vN)*(front?1.0:-1.0);
      vec3 V=normalize(-vViewPos);
      float lam=max(dot(N,uLight),0.0);
      col*=mix(1.0,0.28+0.9*lam,uShade);
      float ndv=clamp(abs(dot(N,V)),0.0,1.0);
      float fres=pow(1.0-ndv,4.0);
      vec3 iri=0.5+0.5*cos(TAU*(vec3(0.0,0.33,0.67)+ndv*1.3+vT*2.0));
      col=mix(col,iri*iri,clamp(fres*uIri*uIriMul*1.4,0.0,1.0));
      col+=pow(max(dot(N,normalize(uLight+V)),0.0),60.0)*uGloss;
      float fogF=smoothstep(uFogNear,uFogFar,-vViewPos.z);
      col=mix(col,vec3(0.0),fogF);
      gl_FragColor=vec4(col, mix(1.0,1.0-fogF,uFogAlpha));
    }`;

  // ---- spine recipes (ported) ----
  const RTYPES={
    wave:{ up:[0,1,0],
      path:(s,p,w,phi,o)=>o.set((s-0.5)*p.length, p.amp*w(TAU*p.freq*s,0), p.depth*w(TAU*p.freq*0.64*s+1,1.7)) },
    helix:{ up:[0,1,0], frame:'axis',
      path:(s,p,w,phi,o)=>{ const a=TAU*p.freq*(s-0.5)+phi; const r=p.amp*(1+0.15*p.depth*w(TAU*2*s,0));
        return o.set(r*Math.sin(a),(s-0.5)*p.length,r*Math.cos(a)); } },
  };

  // ---- styles (ported) ----
  const RSTYLES={
    white:{bg:['Solid','#ffffff'],text:['Solid','#0b0b0b'],backBg:['Gradient'],backText:['Solid','#0b0b0b'],edge:['Gradient']},
    gradBlack:{bg:['Gradient'],text:['Solid','#0b0b0b'],backBg:['Solid','#ffffff'],backText:['Gradient'],edge:['Solid','#ffffff']},
    gradWhite:{bg:['Gradient'],text:['Solid','#ffffff'],backBg:['Solid','#151515'],backText:['Gradient'],edge:['Off']},
    inkGrad:{bg:['Solid','#0b0b0b'],text:['Gradient'],backBg:['Gradient'],backText:['Solid','#0b0b0b'],edge:['Gradient']},
  };
  function applyStyle(d,st){ const s=RSTYLES[st]; for(const k of ['bg','text','backBg','backText','edge']){ d[k+'Mode']=s[k][0]; d[k+'Color']=s[k][1]||'#ffffff'; } d.edgeWidth=0.045; d.iridescence=1; }

  // the tool's hero scene (the key visual), base/unmodulated
  function heroDefs(){
    const base=(o)=>Object.assign({ type:'wave', textScale:0.62, tracking:0, stretch:1, gap:0.9,
      tiles:1, motion:'Travel', cycles:1, backReadable:false, scale:1,
      grad:[...GRADS[0]], gradRepeat:1, bank:0, twist:0.45, twistFreq:1.3, depth:1.4, amp:0.9, freq:1.1, width:2, length:30 }, o);
    const D=[
      base({ text:'DESIGN MYX26', width:2.7, length:31.3, amp:0.9, freq:1.1, depth:1.4, twist:0.45, twistFreq:1.3, tiles:-1, textScale:0.6, pos:{x:0,y:-3.2,z:0.5}, rot:{x:0,y:16.7,z:-1.1}, gradRepeat:0.8, _st:'white' }),
      base({ type:'helix', text:'FASHION THE FUTURE', length:16, width:1.35, amp:2.4, freq:3.4, depth:0.3, twist:0, twistFreq:1, tiles:2, backReadable:true, pos:{x:6.4,y:1,z:-3.5}, rot:{x:12.6,y:0,z:-21.8}, gradRepeat:1.5, _st:'gradBlack' }),
      base({ text:'DESIGNMYX 26 — FASHION THE FUTURE —', width:1.6, length:31, amp:0.8, freq:0.9, depth:2, twist:0.9, twistFreq:0.8, tiles:2, gap:0.5, pos:{x:-1,y:-1,z:-9}, rot:{x:0,y:0,z:13}, _st:'gradWhite' }),
      base({ text:'DESIGNMYX26', width:1.1, length:52, amp:0.6, freq:1.4, depth:1.5, twist:0.3, twistFreq:2, tiles:-1, pos:{x:0,y:1.25,z:-20}, rot:{x:0,y:0,z:6}, _st:'inkGrad' }),
      base({ text:'FASHION THE FUTURE', width:1.3, length:12, amp:0.3, freq:1, depth:0, twist:0.6, twistFreq:1, tiles:3, pos:{x:4.5,y:-2.4,z:7.5}, rot:{x:0,y:15,z:16}, _st:'gradBlack' }),
    ];
    D.forEach(d=>applyStyle(d,d._st));
    return D;
  }
  let baseDefs=heroDefs();
  // The one ribbon that flows in FRONT of the person (below the chin only): slim, so ~70% of the body stays visible, and it
  // drifts around slowly/randomly (see renderRibbons) to add depth. Everything else stays behind.
  function frontDef(){
    const d=Object.assign({ type:'wave', textScale:0.62, tracking:0, stretch:1, gap:0.6, tiles:2, motion:'Travel', cycles:1, backReadable:false, scale:1,
      grad:[...GRADS[0]], gradRepeat:1, bank:0, twist:0.8, twistFreq:1.1, depth:1.2, amp:0.55, freq:0.8, width:0.85, length:34,
      text:'DESIGNMYX 26 — FASHION THE FUTURE —', pos:{x:0,y:-2.0,z:5.5}, rot:{x:6,y:0,z:-4}, _st:'gradBlack' });
    applyStyle(d,d._st); return d;
  }

  // ---- configurable studio: modulate the hero scene ----
  const DEFAULT_CFG={ twist:1, amp:1, freq:1, width:1, speed:1, count:5, gradIx:0, text:"DESIGNMYX 26" };
  let cfg={...DEFAULT_CFG}; let textEdited=false;
  function defsFromCfg(c){
    const n=Math.max(1,Math.min(baseDefs.length, c.count|0));
    const out=[];
    for(let i=0;i<=n;i++){ const isFront=i===n;   // the extra last one is the single front ribbon
      const d=JSON.parse(JSON.stringify(isFront?frontDef():baseDefs[i])); d.isFront=isFront;
      d.amp*=c.amp; d.freq*=c.freq; d.width*=c.width;
      d.__i=i; d.grad=(GRADS[c.gradIx]||GRADS[0]).slice();
      if(textEdited && c.text) d.text=c.text;
      out.push(d);
    }
    return out;
  }

  // ---- text tile texture (white glyphs on transparent, repeat-wrapped) ----
  function ribbonTexture(def){
    const H=256, c=document.createElement("canvas"), x=c.getContext("2d");
    const size=(H*def.textScale)/0.72;
    const fontOf=(px)=>`800 ${px}px "Sora","Arial Black",sans-serif`;
    x.font=fontOf(size);
    const txt=(def.text||"DESIGNMYX 26").toUpperCase();
    const stretch=def.stretch*1.22; // widen toward the Owners XXWide proportion
    const gapPx=def.gap*size;
    let W=Math.ceil((x.measureText(txt).width+gapPx)*stretch);
    W=Math.max(8,Math.min(8192,W)); c.width=W; c.height=H;
    x.font=fontOf(size); x.fillStyle="#fff"; x.textBaseline="alphabetic";
    x.setTransform(stretch,0,0,1,(gapPx*stretch)/2,0);
    x.fillText(txt,0,H/2+(0.72*size)/2);
    const t=new THREE.CanvasTexture(c);
    t.wrapS=THREE.RepeatWrapping; t.wrapT=THREE.ClampToEdgeWrapping; t.anisotropy=8; t.needsUpdate=true;
    return { tex:t, aspect:c.width/c.height };
  }

  // ---- ribbon mesh ----
  // created lazily once three.js has loaded (it loads async, after this module runs)
  let _q,_b,_w,_n,_up;
  function ensureTmp(){ if(!_q){ _q=new THREE.Quaternion(); _b=new THREE.Vector3(); _w=new THREE.Vector3(); _n=new THREE.Vector3(); _up=new THREE.Vector3(); } }
  class Ribbon{
    constructor(def){
      this.def=def; this.root=new THREE.Group(); this.root.rotation.order='YXZ';
      this.material=new THREE.ShaderMaterial({ vertexShader, fragmentShader, side:THREE.DoubleSide, transparent:true, extensions:{derivatives:true}, uniforms:{
        uMap:{value:null}, uTileLen:{value:1}, uOffset:{value:0}, uGradCycles:{value:1}, uGradShift:{value:0},
        uC0:{value:new THREE.Color()}, uC1:{value:new THREE.Color()}, uC2:{value:new THREE.Color()}, uC3:{value:new THREE.Color()},
        uBg:{value:new THREE.Color()}, uBgRamp:{value:0}, uText:{value:new THREE.Color()}, uTextRamp:{value:0},
        uBackBg:{value:new THREE.Color()}, uBackBgRamp:{value:0}, uBackText:{value:new THREE.Color()}, uBackTextRamp:{value:0},
        uEdge:{value:new THREE.Color()}, uEdgeRamp:{value:0}, uEdgeOn:{value:1}, uEdgeW:{value:0.045},
        uIri:{value:0.9}, uIriMul:{value:1}, uShade:{value:0.55}, uGloss:{value:0.12},
        uFogNear:{value:30}, uFogFar:{value:80}, uFogAlpha:{value:0}, uBackReadable:{value:0},
        uLight:{value:new THREE.Vector3(-0.35,0.55,0.75).normalize()},
      }});
      this.mesh=new THREE.Mesh(new THREE.BufferGeometry(), this.material); this.mesh.frustumCulled=false;
      this.root.add(this.mesh);
      this.n=0; this.P=[]; this.T=[]; this.W=[]; this.len=null;
      this.setText(); this.applyColours(); this.applyTransform(); this.alloc();
    }
    dispose(){ this.material.uniforms.uMap.value?.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); if(this.root.parent) this.root.parent.remove(this.root); }
    setText(){ const u=this.material.uniforms; u.uMap.value?.dispose(); const {tex,aspect}=ribbonTexture(this.def); u.uMap.value=tex; this.aspect=aspect; this.setWidth(); }
    setWidth(){ this.material.uniforms.uTileLen.value=this.def.width*this.aspect; }
    applyColours(){ const d=this.def,u=this.material.uniforms;
      d.grad.forEach((c,i)=>u['uC'+i].value.set(c)); u.uGradCycles.value=d.gradRepeat;
      for(const [k,uk] of [['bg','uBg'],['text','uText'],['backBg','uBackBg'],['backText','uBackText'],['edge','uEdge']]){
        u[uk+'Ramp'].value=d[k+'Mode']==='Gradient'?1:0; u[uk].value.set(d[k+'Color']||'#ffffff'); }
      u.uEdgeOn.value=d.edgeMode==='Off'?0:1; u.uEdgeW.value=d.edgeWidth; u.uIriMul.value=d.iridescence; u.uBackReadable.value=d.backReadable?1:0; }
    applyTransform(){ const d=this.def,r=this.root; r.position.set(d.pos.x,d.pos.y,d.pos.z); r.rotation.set(d.rot.x*DEG,d.rot.y*DEG,d.rot.z*DEG); r.scale.setScalar(d.scale||1); r.updateMatrixWorld(); }
    motion(ph){ const d=this.def; const phi=d.motion==='Travel'?ph*d.cycles:d.motion==='Sway'?0.9*Math.sin(ph*d.cycles):0; const U=params.undulate; return {phi,w:(x,lag)=>U*Math.sin(x-phi-lag)}; }
    pointAt(s,ph,o){ const {phi,w}=this.motion(ph); return (RTYPES[this.def.type]||RTYPES.wave).path(s,this.def,w,phi,o); }
    estimateSegments(){ const a=new THREE.Vector3(),b=new THREE.Vector3(); let L=0; this.pointAt(0,0,a);
      for(let i=1;i<=64;i++){ this.pointAt(i/64,0,b); L+=a.distanceTo(b); a.copy(b); } return Math.min(1600,Math.max(120,Math.round(L*14))); }
    alloc(){ const n=this.estimateSegments()+1; this.n=n;
      const grow=(arr)=>{ while(arr.length<n) arr.push(new THREE.Vector3()); return arr; };
      this.P=grow(this.P); this.T=grow(this.T); this.W=grow(this.W); this.len=new Float32Array(n);
      const attr=(cnt,sz)=>new THREE.BufferAttribute(new Float32Array(cnt*sz),sz).setUsage(THREE.DynamicDrawUsage);
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',attr(n*2,3)); g.setAttribute('normal',attr(n*2,3)); g.setAttribute('uv',attr(n*2,2)); g.setAttribute('aT',attr(n*2,1));
      const idx=new (n*2>65535?Uint32Array:Uint16Array)((n-1)*6);
      for(let i=0,j=0;i<n-1;i++){ const a=2*i,c=a+1,b=a+2,d=a+3; idx[j++]=a;idx[j++]=b;idx[j++]=c;idx[j++]=b;idx[j++]=d;idx[j++]=c; }
      g.setIndex(new THREE.BufferAttribute(idx,1)); this.mesh.geometry.dispose(); this.mesh.geometry=g; }
    update(ph){ const {P,T,W,n,len,def}=this; if(!n) return;
      const type=RTYPES[def.type]||RTYPES.wave; const {phi,w}=this.motion(ph);
      for(let i=0;i<n;i++) type.path(i/(n-1),def,w,phi,P[i]);
      for(let i=0;i<n;i++){ T[i].subVectors(P[Math.min(i+1,n-1)],P[Math.max(i-1,0)]).normalize(); len[i]= i===0?0:len[i-1]+P[i].distanceTo(P[i-1]); }
      _up.fromArray(def.up||type.up);
      if((def.frame||type.frame)==='axis'){ for(let i=0;i<n;i++) W[i].copy(_up).addScaledVector(T[i],-T[i].dot(_up)).normalize(); }
      else { W[0].copy(_up).addScaledVector(T[0],-T[0].dot(_up)); if(W[0].lengthSq()<1e-6) W[0].set(0,0,1).addScaledVector(T[0],-T[0].z); W[0].normalize();
        for(let i=1;i<n;i++){ _q.setFromUnitVectors(T[i-1],T[i]); W[i].copy(W[i-1]).applyQuaternion(_q); W[i].addScaledVector(T[i],-T[i].dot(W[i])).normalize(); } }
      const g=this.mesh.geometry.attributes, pos=g.position.array, nor=g.normal.array, uv=g.uv.array, at=g.aT.array;
      const half=def.width/2, bank=def.bank*DEG, tw=def.twist*params.twist;
      for(let i=0;i<n;i++){ const s=i/(n-1); const th=bank+tw*Math.sin(TAU*def.twistFreq*s+0.5-phi-0.9);
        _b.crossVectors(T[i],W[i]); _w.copy(W[i]).multiplyScalar(Math.cos(th)).addScaledVector(_b,Math.sin(th)); _n.crossVectors(T[i],_w);
        const p=P[i], j=i*6;
        pos[j]=p.x-_w.x*half; pos[j+1]=p.y-_w.y*half; pos[j+2]=p.z-_w.z*half;
        pos[j+3]=p.x+_w.x*half; pos[j+4]=p.y+_w.y*half; pos[j+5]=p.z+_w.z*half;
        nor[j]=nor[j+3]=_n.x; nor[j+1]=nor[j+4]=_n.y; nor[j+2]=nor[j+5]=_n.z;
        uv[i*4]=uv[i*4+2]=len[i]; uv[i*4+1]=0; uv[i*4+3]=1; at[i*2]=at[i*2+1]=s; }
      for(const k of ['position','normal','uv','aT']) g[k].needsUpdate=true; }
  }

  // ---- 2D logo header (drawn on top of the 3D ribbons) ----
  function drawDmyxLogo(ctx,W,H){
    const pad=W*0.028; ctx.save(); ctx.textBaseline="alphabetic";
    const fs=H*0.052;
    ctx.font=`800 italic ${fs}px "Sora", sans-serif`;
    const lg=ctx.createLinearGradient(pad,0,pad+W*0.26,0); DMYX_GRAD.forEach((c,i)=>lg.addColorStop(i/3,c));
    ctx.shadowColor="rgba(0,0,0,.5)"; ctx.shadowBlur=W*0.01;
    ctx.fillStyle=lg; ctx.textAlign="left"; ctx.fillText("designMYX", pad, H*0.082);
    ctx.shadowBlur=0;
    const wm=ctx.measureText("designMYX").width;
    ctx.font=`700 ${fs*0.56}px "Space Mono", monospace`; ctx.fillStyle="#fff";
    ctx.fillText("26", pad+wm+W*0.008, H*0.082);
    ctx.textAlign="right"; ctx.font=`700 ${H*0.019}px "Space Mono", monospace`; ctx.fillStyle="rgba(255,255,255,.92)";
    ctx.shadowColor="rgba(0,0,0,.55)"; ctx.shadowBlur=W*0.006;
    ctx.fillText("FASHION THE FUTURE", W-pad, H*0.07);
    ctx.restore();
  }

  // ---- three.js scene / lifecycle ----
  const HERO_CAM={x:0,y:0.3,z:18}, HERO_TGT={x:0.5,y:0,z:0};
  const lensFov=(mm)=>2*Math.atan(12/mm)/DEG;
  let R3D=null, ribbonDefs=defsFromCfg(cfg);
  function initRibbon3D(){
    if(R3D) return R3D;
    ensureTmp();
    try{
      const renderer=new THREE.WebGLRenderer({canvas:ribbonCanvas,alpha:true,antialias:!performanceProfile.mobile,preserveDrawingBuffer:false});
      renderer.setClearColor(0x000000,0);
      const rscene=new THREE.Scene();
      const camera=new THREE.PerspectiveCamera(lensFov(45),16/9,0.1,400);
      camera.position.set(HERO_CAM.x,HERO_CAM.y,HERO_CAM.z); camera.lookAt(HERO_TGT.x,HERO_TGT.y,HERO_TGT.z);
      R3D={renderer,scene:rscene,camera,ribbons:[]};
      rebuildRibbons(); sizeRibbonCanvas();
    }catch(e){ R3D=null; return null; }
    return R3D;
  }
  function rebuildRibbons(){ ribbonPreviewCache.invalidate(); const R=R3D; if(!R) return;
    R.ribbons.forEach(r=>{ R.scene.remove(r.root); r.dispose(); });
    R.ribbons=ribbonDefs.map(d=>{ const r=new Ribbon(d); R.scene.add(r.root); return r; }); }
  function applyCfg(){ params.twist=cfg.twist; params.speed=cfg.speed; ribbonDefs=defsFromCfg(cfg); if(R3D) rebuildRibbons(); }
  function sizeRibbonCanvas(){ ribbonPreviewCache.invalidate(); const R=R3D; if(!R) return;
    const w=nativeFrame?scene.width:stage.clientWidth, h=nativeFrame?scene.height:stage.clientHeight;
    if(!w||!h) return; // stage is detached/hidden right now — keep the last good size instead of shrinking to a few pixels
    R.renderer.setPixelRatio(Math.min((ui.maxDpr&&ui.maxDpr())||2,window.devicePixelRatio||1)); R.renderer.setSize(w,h,false);
    const ref=16/9, a=w/h; R.camera.aspect=a; R.camera.fov = a>=ref? lensFov(45) : Math.max(lensFov(45), 2*Math.atan(Math.tan(lensFov(45)/2*DEG)*ref*0.6/a)/DEG);
    R.camera.updateProjectionMatrix(); }
  let threeWarned=false;
  function setLayerVisibility(layer){ const R=R3D; if(!R) return;
    for(const r of R.ribbons){ const front=!!r.def.isFront && !segEnabled; r.root.visible = layer==="front" ? front : !front; } }
  // draw each layer with the 3D renderer, copy it into its own 2D canvas (size W×H)
  function renderLayers(W,H,hi){
    const R=initRibbon3D(); if(!R||!W||!H) return;
    let ow,oh;
    if(hi){ ow=R.renderer.domElement.width; oh=R.renderer.domElement.height;
      R.renderer.setPixelRatio(1); R.renderer.setSize(W,H,false);
      const ref=16/9, a=W/H; R.camera.aspect=a; R.camera.fov = a>=ref? lensFov(45) : Math.max(lensFov(45), 2*Math.atan(Math.tan(lensFov(45)/2*DEG)*ref*0.6/a)/DEG); R.camera.updateProjectionMatrix(); }
    for(const [layer,cv,cx] of [["back",backC,backX],["front",frontC,frontX]]){
      if(cv.width!==W||cv.height!==H){ cv.width=W; cv.height=H; }
      cx.clearRect(0,0,W,H);
      if(layer==="front"&&(!frontN||segEnabled)) continue;
      setLayerVisibility(layer); R.renderer.render(R.scene,R.camera);
      cx.drawImage(R.renderer.domElement,0,0,W,H);
    }
    for(const r of R.ribbons) r.root.visible=true;
    if(hi){ R.renderer.setSize(ow,oh,false); sizeRibbonCanvas(); }
  }
  function renderRibbons(force=false){
    if(!isRibbonFrame() || (segEnabled&&!maskIsFresh(haveMask,maskUpdatedAt,performance.now(),maskLatency))) return;
    const now=performance.now();
    if(lightweightAR&&!ribbonPreviewCache.shouldRender(now,force))return;
    const R=initRibbon3D(); if(!R) return;
    const dt=Math.min((now-rbLast)/1000,lightweightAR?1/5:1/20); rbLast=now; rbT+=dt*params.speed;
    const ph=TAU*(rbT/params.loop);
    for(const r of R.ribbons){ r.update(ph); const u=r.material.uniforms; u.uOffset.value=((r.def.tiles*rbT)/params.loop)%1;
      if(r.def.isFront){ const d=r.def, t=rbT;   // two incommensurate sines per axis ≈ random-looking, never repeating exactly
        r.root.position.set(d.pos.x+1.6*Math.sin(t*0.21+0.6)+0.7*Math.sin(t*0.53), d.pos.y+0.65*Math.sin(t*0.34)+0.35*Math.sin(t*0.81+1.7), d.pos.z);
        r.root.rotation.z=(d.rot.z+5*Math.sin(t*0.27)+2*Math.sin(t*0.71))*DEG; r.root.updateMatrixWorld(); } }
    renderLayers(scene.width||R.renderer.domElement.width, scene.height||R.renderer.domElement.height, false);
  }

  // The front ribbon is shown only while someone is in frame (hysteresis: ~12 agreeing frames, so it never flickers).
  function updateBodyMode(alpha,w,h){
    const target = tracks.some(t=>t.missed<=4) ? 1 : 0;
    if(target===frontTarget){ if(++frontVote>=12 && frontN!==target){ frontN=target; } }
    else { frontTarget=target; frontVote=0; }
  }
  // front ribbons over the body — with a soft hole around every face, and hands kept on top
  function drawFrontRibbons(ctx,W,H){
    if(segEnabled || !frontN) return;
    if(frontCutC.width!==W||frontCutC.height!==H){ frontCutC.width=W; frontCutC.height=H; }
    frontCutX.globalCompositeOperation="source-over"; frontCutX.clearRect(0,0,W,H); frontCutX.drawImage(frontC,0,0,W,H);
    frontCutX.globalCompositeOperation="destination-out";
    // 1) nothing above the lowest chin (+ a little neck) — the ribbon lives in the bottom part of the frame
    let chin=0, chinH=0;
    for(const t of tracks){ if(t.missed>8) continue; if(t.y+t.h>chin){ chin=t.y+t.h; chinH=t.h; } }
    if(chin>0){
      const yClip=Math.min(H,(chin+chinH*0.28)*H), fade=Math.min(yClip,H*0.07);
      const g=frontCutX.createLinearGradient(0,0,0,yClip);
      g.addColorStop(0,"rgba(0,0,0,1)"); g.addColorStop(Math.max(0,(yClip-fade)/yClip),"rgba(0,0,0,1)"); g.addColorStop(1,"rgba(0,0,0,0)");
      frontCutX.fillStyle=g; frontCutX.fillRect(0,0,W,yClip);
    }
    // 2) plus a soft hole around every face (covers heads that are turned/tilted or beside the chin line)
    for(const t of tracks){ if(t.missed>8) continue;
      const cx=(cameraFacing==="environment"?t.x+t.w/2:1-(t.x+t.w/2))*W, cy=(t.y+t.h*0.42)*H, rx=t.w*W*0.78, ry=t.h*H*1.0;
      frontCutX.save(); frontCutX.translate(cx,cy); frontCutX.scale(rx,ry);
      const g=frontCutX.createRadialGradient(0,0,0.6,0,0,1); g.addColorStop(0,"rgba(0,0,0,1)"); g.addColorStop(1,"rgba(0,0,0,0)");
      frontCutX.fillStyle=g; frontCutX.beginPath(); frontCutX.arc(0,0,1,0,TAU); frontCutX.fill(); frontCutX.restore();
    }
    frontCutX.globalCompositeOperation="source-over";
    ctx.drawImage(frontCutC,0,0,W,H);
    if(lastHands.length){
      if(handsC.width!==W||handsC.height!==H){ handsC.width=W; handsC.height=H; }
      handsX.globalCompositeOperation="source-over"; handsX.clearRect(0,0,W,H);
      { const r=coverRect(W,H); handsX.save(); handsX.translate(r.dx,r.dy); paintHands(handsX,r.dw,r.dh); handsX.restore(); }
      handsX.globalCompositeOperation="source-in";
      handsX.save(); handsX.translate(W,0); handsX.scale(-1,1); handsX.drawImage(video,coverRect(W,H).dx,coverRect(W,H).dy,coverRect(W,H).dw,coverRect(W,H).dh); handsX.restore();
      handsX.globalCompositeOperation="source-over";
      ctx.drawImage(handsC,0,0,W,H);
    }
  }

  // ---- compositing scene (camera → frame decor → person on top → logo) ----
  function isRibbonFrame(){ return activeFrame==="designmyx" || activeFrame.startsWith("ribbon"); }
  function sizeScene(){
    if(!stage.clientWidth||!stage.clientHeight) return;
    if(nativeFrame&&video.videoWidth&&video.videoHeight){
      const dimensions=previewDimensions(video,Math.max(performanceProfile.previewWidth,performanceProfile.previewHeight));
      scene.width=dimensions.width;scene.height=dimensions.height;return;
    }
    const dpr=Math.min((ui.maxDpr&&ui.maxDpr())||2,window.devicePixelRatio||1);
    scene.width=Math.round(stage.clientWidth*dpr);
    scene.height=Math.round(stage.clientHeight*dpr);
  }
  // object-fit:cover rect for the video inside a W×H canvas (no stretching)
  function coverRect(W,H,source=video){ if(nativeFrame){const size=sourceSize(source);return containRect(size.width,size.height,W,H);} const size=sourceSize(source),vw=size.width||W, vh=size.height||H, k=Math.max(W/vw,H/vh), dw=vw*k, dh=vh*k; return {dx:(W-dw)/2,dy:(H-dh)/2,dw,dh}; }
  function drawVideoMirrored(ctx,W,H,source=video){ const r=coverRect(W,H,source); ctx.save(); if(cameraFacing!=="environment"){ctx.translate(W,0); ctx.scale(-1,1);} ctx.drawImage(source,r.dx,r.dy,r.dw,r.dh); ctx.restore(); }
  function drawFrameDecor(ctx,W,H,hi,maskReady){
    if(activeFrame==="none") return;
    if(isRibbonFrame()){
      // If segmentation is unavailable, keep a clean camera view instead of covering a person.
      if(segEnabled&&!maskReady)return;
      const R=initRibbon3D(); if(!R) return;
      if(hi) renderLayers(W,H,true);
      if(backC.width) ctx.drawImage(backC,0,0,W,H);
      return;
    }
    const fr=frames.find(f=>f.id===activeFrame);
    if(fr&&fr.img.complete&&fr.img.naturalWidth){
      const s=Math.max(W/fr.img.naturalWidth, H/fr.img.naturalHeight);
      const dw=fr.img.naturalWidth*s, dh=fr.img.naturalHeight*s;
      ctx.drawImage(fr.img,(W-dw)/2,(H-dh)/2,dw,dh);
    }
  }
  const fgC=document.createElement("canvas"), fgx=fgC.getContext("2d");
  const FINGERS=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
  function paintHands(c,W,H){
    // landmarks are in un-mirrored video space; the person layer is mirrored, so flip x
    c.save(); c.fillStyle="#fff"; c.strokeStyle="#fff"; c.lineCap="round"; c.lineJoin="round";
    for(const lm of lastHands){
      if(!lm||lm.length<21) continue;
      const P=lm.map(p=>[(cameraFacing==="environment"?p.x:1-p.x)*W,p.y*H]);
      const palmLen=Math.hypot(P[9][0]-P[0][0],P[9][1]-P[0][1]);
      // palm
      c.beginPath(); [0,1,5,9,13,17].forEach((k,i)=>{ i?c.lineTo(P[k][0],P[k][1]):c.moveTo(P[k][0],P[k][1]); }); c.closePath(); c.fill();
      c.lineWidth=palmLen*0.32; c.stroke();
      // fingers — thick round strokes cover finger width with a margin
      for(const f of FINGERS){
        c.lineWidth=palmLen*(f[0]===1?0.34:0.30);
        c.beginPath(); c.moveTo(P[f[0]][0],P[f[0]][1]); for(let i=1;i<f.length;i++) c.lineTo(P[f[i]][0],P[f[i]][1]); c.stroke();
      }
    }
    c.restore();
  }
  function paintFaces(c,W,H){
    c.save(); c.fillStyle="#fff";
    for(const t of tracks){ if(t.missed>2) continue;
      const cx=(cameraFacing==="environment"?t.x+t.w/2:1-(t.x+t.w/2))*W, cy=(t.y+t.h/2)*H;
      c.beginPath(); c.ellipse(cx,cy,t.w*W*0.5,t.h*H*0.56,0,0,TAU); c.fill(); }
    c.restore();
  }
  function prepareForegroundMask(W,H,source){
    if(fgC.width!==W||fgC.height!==H){fgC.width=W;fgC.height=H;}
    // 1) foreground mask at output size: model mask (slightly blurred for clean edges) + hands + faces
    fgx.clearRect(0,0,W,H);
    fgx.save(); if(cameraFacing!=="environment"){fgx.translate(W,0); fgx.scale(-1,1);} fgx.imageSmoothingEnabled=true; fgx.imageSmoothingQuality="high";
    // The worker supplies a soft, closed matte; do not blur the person or the camera image.
    { const r=coverRect(W,H,source); const roi=maskRegion||{x:0,y:0,width:1,height:1};fgx.drawImage(maskCanvas,r.dx+roi.x*r.dw,r.dy+roi.y*r.dh,r.dw*roi.width,r.dh*roi.height); fgx.restore();
    fgx.save(); fgx.translate(r.dx,r.dy); paintHands(fgx,r.dw,r.dh); paintFaces(fgx,r.dw,r.dh); fgx.restore(); }
  }
  const occludedRibbon=document.createElement("canvas"),occludedContext=occludedRibbon.getContext("2d");
  function drawLightweightBackground(ctx,W,H,source,maskReady){
    if(!maskReady||!backC.width)return;
    if(occludedRibbon.width!==W||occludedRibbon.height!==H){occludedRibbon.width=W;occludedRibbon.height=H;}
    prepareForegroundMask(W,H,source);
    drawOccludedRibbon(occludedContext,backC,fgC,W,H);
    ctx.drawImage(occludedRibbon,0,0,W,H);
  }
  function drawPersonOnTop(ctx,W,H,source=video,maskReady=false){
    if(!segEnabled || !maskReady || activeFrame==="none") return;
    if(personC.width!==W||personC.height!==H){ personC.width=W; personC.height=H; }
    prepareForegroundMask(W,H,source);
    // 2) person = mirrored video, cut by that mask
    pctx2.clearRect(0,0,W,H);
    drawVideoMirrored(pctx2,W,H,source);
    pctx2.save(); pctx2.globalCompositeOperation="destination-in"; pctx2.drawImage(fgC,0,0,W,H); pctx2.restore();
    ctx.drawImage(personC,0,0,W,H);
  }
  function composite(ctx,W,H,hi,source=video){
    ctx.clearRect(0,0,W,H);
    const maskReady=maskIsFresh(haveMask,maskUpdatedAt,performance.now(),maskLatency);
    drawVideoMirrored(ctx,W,H,source);
    if(lightweightAR&&!hi&&isRibbonFrame()&&segEnabled){
      drawLightweightBackground(ctx,W,H,source,maskReady);
    }else{
      drawFrameDecor(ctx,W,H,hi,maskReady);
      drawPersonOnTop(ctx,W,H,source,maskReady);
    }
    if(isRibbonFrame()) drawFrontRibbons(ctx,W,H);
    if(isRibbonFrame() && ui.showCornerLogo?.() !== false) drawDmyxLogo(ctx,W,H);
    if(!hi){displayedRibbons=isRibbonFrame()&&!!R3D&&(!segEnabled||maskReady);displayedMask=segEnabled&&maskReady;}
  }

  // Export the visible ribbon layers and foreground, without another model inference,
  // animation tick, camera projection or crop between the screen and the saved photo.
  function captureDisplayedFrame(ctx,W,H){
    ctx.clearRect(0,0,W,H);drawVideoMirrored(ctx,W,H,video);
    if(isRibbonFrame()&&displayedRibbons){
      drawPreviewRibbonSnapshot(ctx,{visible:displayedRibbons,ribbon:backC,foreground:displayedMask?fgC:null},occludedRibbon,occludedContext,W,H);
      if(!displayedMask)drawFrontRibbons(ctx,W,H);
    }else if(!isRibbonFrame()){drawFrameDecor(ctx,W,H,false,false);}
    if(isRibbonFrame() && ui.showCornerLogo?.() !== false)drawDmyxLogo(ctx,W,H);
  }

  function selectFrame(id,preset){
    ribbonPreviewCache.invalidate();
    activeFrame=id;
    if(running&&isRibbonFrame()&&!segmenter)void loadModel().catch(()=>{});
    if(preset){ cfg={...preset}; applyCfg(); } else if(id==="designmyx"){ applyCfg(); }
  }
  function addFrame(f){ frames.push(f); }
  function removeFrame(id){ frames=frames.filter(f=>f.id!==id); if(activeFrame===id) activeFrame="none"; }

  // ---------- model ----------
  async function loadModel(){
    if(detector&&segmenter) return;
    if(modelLoading) return modelLoading;
    modelLoading=(async()=>{
      // Audience mode has no face-name tags. Only fetch the main-thread runtime
      // for tools that need it; person tracking loads its own runtime in the worker.
      let visionPromise;
      const visionFiles=()=>visionPromise??=FilesetResolver.forVisionTasks(WASM);
      // face detector — try each candidate URL
      detector=null; let faceErr="";
      for(const url of ui.isAudience?.()?[]:FACE_MODELS){
        try{ detector=await FaceDetector.createFromOptions(await visionFiles(),{
          baseOptions:{modelAssetPath:url,delegate:"GPU"}, runningMode:"VIDEO", minDetectionConfidence:0.5 }); break;
        }catch(e){ faceErr=(e&&e.message||e)+""; }
      }
      if(destroyed){detector?.close();return;}
      // segmenter — try each URL × GPU/CPU
      setSeg("Loading segmentation model…"); segmenter=null; let segErr="";
      try{segmenter=await createWorkerSegmenter({wasm:WASM,models:performanceProfile.mobile?SEG_MODELS.filter(url=>!url.includes("multiclass")):SEG_MODELS,inferenceEdge:performanceProfile.inferenceEdge});segKind=segmenter.kind;if(destroyed){segmenter.close();return;}}catch(error){segErr=String(error);}
      outer: for(const url of segmenter||performanceProfile.mobile?[]:SEG_MODELS){
        for(const delegate of ["GPU","CPU"]){
          try{ segmenter=await ImageSegmenter.createFromOptions(await visionFiles(),{
            baseOptions:{modelAssetPath:url,delegate}, runningMode:"VIDEO",
            outputCategoryMask:true, outputConfidenceMasks:true }); segKind=/multiclass/.test(url)?"multi":"selfie"; break outer;
          }catch(e){ segErr=(e&&e.message||e)+""; }
        }
      }
      // hands: landmarks let us keep every finger in front of the ribbon (the segmenter alone often drops them)
      handLandmarker=null;
      outerH: for(const url of segmenter?.worker||performanceProfile.mobile?[]:HAND_MODELS){
        for(const delegate of ["GPU","CPU"]){
          try{ handLandmarker=await HandLandmarker.createFromOptions(await visionFiles(),{ baseOptions:{modelAssetPath:url,delegate}, runningMode:"VIDEO", numHands:4 }); break outerH; }
          catch(e){}
        }
      }
      setSeg(segmenter ? "Segmentation ready — ribbons flow behind you"
                       : "Segmentation blocked ("+(segErr.slice(0,60)||"404")+") — see setup note to self-host");
    })();
    return modelLoading;
  }

  // build the person mask canvas from the latest segmentation
  let segInflight=false, segReported=false;
  const smooth=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
  function runSeg(ts){
    if(!segmenter || !segEnabled){ haveMask=false; frontN=0; return; }
    // hands first (cheap), so they are in sync with this frame's mask
    if(handLandmarker){ try{ lastHands=handLandmarker.detectForVideo(video, ts).landmarks||[]; }catch(e){ lastHands=[]; } }
    if(segInflight) return; segInflight=true;
    try{
      segmenter.setFrameAspect?.(nativeFrame?video.videoWidth/video.videoHeight:scene.width/scene.height);
      const inferenceStream=stream;
      const accepted=segmenter.segmentForVideo(video, ts, (res)=>{
        segInflight=false;
        if(stream===inferenceStream)receiveMask(res);
      });
      if(accepted===false)segInflight=false;
    }catch(e){ segInflight=false; haveMask=false; setSeg("Segmentation call failed: "+(e&&e.message||e)); }
  }

  function receiveMask(res){
    try{
      let w,h,alpha;
      if(res.personAlpha){w=res.width;h=res.height;alpha=res.personAlpha;}
      else if(res.confidenceMasks && res.confidenceMasks[0]){
        const m=res.confidenceMasks[0]; w=m.width; h=m.height;
        const arr=m.getAsFloat32Array(); alpha=new Uint8ClampedArray(w*h);
        if(segKind==="multi"){
          // class 0 = background; person = 1 - background. Slightly inclusive ramp so hair/glasses/edges stay in front.
          for(let i=0;i<arr.length;i++){ alpha[i]=smooth(0.15,0.5,1-arr[i])*255; }
        } else {
          for(let i=0;i<arr.length;i++){ alpha[i]=smooth(0.2,0.55,arr[i])*255; }
        }
        try{m.close&&m.close();}catch(_){}
        try{ res.confidenceMasks.forEach((mm,k)=>{ if(k>0) mm.close&&mm.close(); }); }catch(_){}
      } else if(res.categoryMask){
        const m=res.categoryMask; w=m.width; h=m.height;
        const arr=m.getAsUint8Array(); alpha=new Uint8ClampedArray(w*h);
        for(let i=0;i<arr.length;i++){ alpha[i]= arr[i]>0 ? 255 : 0; }
        try{m.close&&m.close();}catch(_){}
      } else { haveMask=false; return; }
      if(maskCanvas.width!==w||maskCanvas.height!==h){ maskCanvas.width=w; maskCanvas.height=h; }
      if(!res.personAlpha){const refined=refinePersonMask(alpha,w,h,maskHistory);alpha=refined.alpha;maskHistory=refined.history;}
      maskRegion=res.region||null;
      const id=mctx.createImageData(w,h), d=id.data;
      for(let i=0;i<alpha.length;i++){ const j=i*4; d[j]=255; d[j+1]=255; d[j+2]=255; d[j+3]=alpha[i]; }
      mctx.putImageData(id,0,0); haveMask=true;maskUpdatedAt=performance.now();maskLatency=res.capturedAt==null?0:Math.max(0,maskUpdatedAt-res.capturedAt); updateBodyMode(alpha,w,h);
      if(!segReported){ segReported=true; setSeg("Segmentation active ("+(segKind==="multi"?"hair · skin · clothes":"basic")+(handLandmarker?" + hands":"")+") — ribbons flow behind you"); }
    }catch(e){ haveMask=false; setSeg("Segmentation error: "+(e&&e.message||e)); }
  }

  // ---------- camera ----------
  async function start({strict=false}={}){
    if(starting||running) return;
    const startEpoch=++startupEpoch;
    starting=true; emitState(); setFoot("","");
    if(!window.isSecureContext){ return fail("Insecure origin — camera needs http://localhost or https://."); }
    if(!navigator.mediaDevices?.getUserMedia){ return fail("No camera API in this context."); }
    let openedStream;
    try{ openedStream=await navigator.mediaDevices.getUserMedia({video:cameraConstraints(cameraFacing,strict),audio:false}); }
    catch(err){ if(destroyed||startEpoch!==startupEpoch)return; const n=err?.name||"Error"; const m={NotAllowedError:"Permission blocked — allow the camera in the address bar and reload.",NotReadableError:"Camera busy in another app.",NotFoundError:"No camera found."}[n]; return fail(n+(m?" — "+m:"")); }
    if(destroyed||startEpoch!==startupEpoch){ openedStream.getTracks().forEach(t=>t.stop()); return; }
    await maximizeCameraResolution(openedStream.getVideoTracks()[0]);
    if(destroyed||startEpoch!==startupEpoch){openedStream.getTracks().forEach(t=>t.stop());return;}
    stream=openedStream;
    cameraFacing=stream.getVideoTracks()[0].getSettings?.().facingMode||cameraFacing;
    ui.cameraFacing?.(cameraFacing);segmenter?.reset?.();
    video.srcObject=stream; try{ await video.play(); }catch(e){}
    if(destroyed || startEpoch!==startupEpoch) return;
    stage.dataset.cam="on";
    sizeScene();
    running=true; starting=false; setStatus("live","Camera live"); emitState();
    setFoot("","Click each face to name it, then press the button.");
    lastVideoTime=-1;haveMask=false;maskHistory=null;maskUpdatedAt=-Infinity;lastSegAt=-Infinity;
    rafId=requestAnimationFrame(loop);
    // Let the first camera frame paint before optional vision/model downloads begin.
    // Fonts and AR initialization must never gate a working camera.
    visionStartFrame=requestAnimationFrame(()=>{
      visionStartFrame=null;
      visionStartTimer=setTimeout(()=>{
        visionStartTimer=null;
        if(!running||destroyed||(ui.isAudience?.()&&!isRibbonFrame()))return;
        void loadModel().catch(()=>{
          if(!destroyed)setSeg("AR effects unavailable — camera is still ready.");
        });
      },0);
    });
    return true;
  }
  async function switchCamera(){
    if(busy||starting)return false;
    const previous=cameraFacing,target=previous==="user"?"environment":"user";
    if(running)stop();cameraFacing=target;
    if(await start({strict:true}))return true;
    cameraFacing=previous;await start();
    setFoot("warn","That camera is unavailable. Your previous camera is active.");return false;
  }
  function stop(){
    displayedRibbons=false;displayedMask=false;
    startupEpoch++;captureEpoch++; busy=false; countEl.dataset.on="0";
    clearTimeout(visionStartTimer);visionStartTimer=null;
    cancelAnimationFrame(visionStartFrame);visionStartFrame=null;
    running=false; starting=false; if(rafId) cancelAnimationFrame(rafId);
    if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
    stage.dataset.cam="off"; setStatus("idle","Camera off"); emitState();
    tracks=[]; tagEls.forEach(el=>el.remove()); tagEls.clear(); renderPeople(); hideEditor();
  }
  function fail(msg){ starting=false; running=false; setStatus("err","Camera error"); setFoot("warn",msg); emitState(); return false; }

  // ---------- detection + tracking ----------
  function faceDetect(ts){
    if(!detector) return [];
    let res; try{ res=detector.detectForVideo(video, ts); }catch(e){ return []; }
    const vw=video.videoWidth||1280, vh=video.videoHeight||720;
    return (res.detections||[]).map(d=>{
      const b=d.boundingBox;
      return { x:b.originX/vw, y:b.originY/vh, w:b.width/vw, h:b.height/vh };
    });
  }
  function cx(t){ return t.x+t.w/2; } function cy(t){ return t.y+t.h/2; }
  function updateTracks(dets){
    const used=new Set();
    // match existing tracks to nearest detection
    tracks.forEach(t=>{
      let best=-1,bd=0.18;
      dets.forEach((d,i)=>{ if(used.has(i)) return; const dist=Math.hypot(cx(d)-cx(t),cy(d)-cy(t)); if(dist<bd){bd=dist;best=i;} });
      if(best>=0){ const d=dets[best]; used.add(best);
        t.x=t.x*0.4+d.x*0.6; t.y=t.y*0.4+d.y*0.6; t.w=t.w*0.4+d.w*0.6; t.h=t.h*0.4+d.h*0.6; t.missed=0;
      } else { t.missed++; }
    });
    // new tracks for unmatched detections
    dets.forEach((d,i)=>{ if(used.has(i)) return;
      tracks.push({id:nextId++, x:d.x,y:d.y,w:d.w,h:d.h, name:"", color:PALETTE[(colorIx++)%PALETTE.length], missed:0});
    });
    tracks=tracks.filter(t=>t.missed<20);
    tracks.sort((a,b)=>cx(a)-cx(b));
  }

  // ---------- coordinate mapping (video cover + mirror) ----------
  function coverMap(){
    const r=stage.getBoundingClientRect();
    const vw=video.videoWidth||4, vh=video.videoHeight||3;
    const scale=Math.max(r.width/vw, r.height/vh);
    const dw=vw*scale, dh=vh*scale;
    return {ox:(r.width-dw)/2, oy:(r.height-dh)/2, dw, dh, rect:r};
  }
  function toScreenBox(t,m){ // mirrored X
    const left=m.ox+(1-(t.x+t.w))*m.dw, top=m.oy+t.y*m.dh, w=t.w*m.dw, h=t.h*m.dh;
    return {left,top,w,h};
  }

  // ---------- live overlay ----------
  function renderOverlay(){
    const m=coverMap();
    const alive=new Set();
    tracks.forEach(t=>{
      alive.add(t.id);
      const box=toScreenBox(t,m);
      let el=tagEls.get(t.id);
      if(!el){ el=document.createElement("div"); overlay.appendChild(el); tagEls.set(t.id,el); }
      if(t.name){
        el.className="curtag"; el.style.left=(box.left+box.w*0.14)+"px"; el.style.top=(box.top-6)+"px";
        el.innerHTML='<svg width="26" height="28" viewBox="0 0 26 28"><path d="M3 2 L3 23 L9 18 L12.5 26 L16 24.3 L12.5 16.8 L20 16.8 Z" fill="'+t.color+'" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>'
          +'<span class="pill" style="background:'+t.color+'">'+escapeHtml(t.name)+'</span>';
      } else {
        el.className="facebox";
        el.style.left=box.left+"px"; el.style.top=box.top+"px"; el.style.width=box.w+"px"; el.style.height=box.h+"px";
        el.innerHTML='<span class="hint">＋ Click to name</span>';
      }
    });
    tagEls.forEach((el,id)=>{ if(!alive.has(id)){ el.remove(); tagEls.delete(id); } });
  }

  let lastBox="";
  function syncSize(){
    const box=stage.clientWidth+"x"+stage.clientHeight+"@"+(window.devicePixelRatio||1)+"/"+video.videoWidth+"x"+video.videoHeight;
    if(box===lastBox||!stage.clientWidth||!stage.clientHeight) return;
    lastBox=box; sizeScene(); sizeRibbonCanvas(); renderOverlay();
  }
  let lastLoopT=0, detN=0,lastFaceAt=-Infinity;
  let qaStart=0,qaFrames=0,qaTimes=[],qaLast=0,qaLogged=false;
  function loop(){
    if(!running) return;
    if(stillProcessing||previewPaused){rafId=requestAnimationFrame(loop);return;}
    const ts=performance.now();
    const cap=(ui.fpsCap&&ui.fpsCap())||0; // optional frame-rate cap (the 3D booth asks for 30)
    if(cap && ts-lastLoopT<1000/cap-3){ rafId=requestAnimationFrame(loop); return; }
    lastLoopT=ts;
    if(import.meta.env?.DEV&&(!qaLogged||new URLSearchParams(location.search).has("perf"))){
    if(!qaStart)qaStart=ts;qaFrames++;if(qaLast)qaTimes.push(ts-qaLast);qaLast=ts;
    if(ts-qaStart>6000){qaTimes.sort((a,b)=>a-b);console.info(`BOOTH PERFORMANCE worker=${!!segmenter?.worker} delegate=${segmenter?.delegate||"main"} fps=${(qaFrames*1000/(ts-qaStart)).toFixed(1)} p95=${qaTimes[Math.floor(qaTimes.length*.95)]?.toFixed(1)}ms mask=${haveMask} maskLatency=${maskLatency.toFixed(0)}ms`);qaStart=ts;qaFrames=0;qaTimes=[];qaLogged=true;}
    }
    syncSize();
    if(document.hidden || video.readyState<2 || video.currentTime===lastVideoTime){ rafId=requestAnimationFrame(loop); return; }
    if(video.currentTime!==lastVideoTime && video.readyState>=2){
      lastVideoTime=video.currentTime;
      if(ts-lastFaceAt>=200){lastFaceAt=ts; updateTracks(faceDetect(ts)); renderPeople(); }
      // Silhouette tracking is independent of face detection and its skipped frames.
      if(isRibbonFrame()&&ts-lastSegAt>=(segmenter?.worker?66:120)){lastSegAt=ts;runSeg(ts);}
    }
    renderRibbons();
    if(!scene.width) sizeScene();
    composite(sctx, scene.width, scene.height, false);
    scene.boothFrame=(scene.boothFrame||0)+1;
    if(!ui.isAudience?.())renderOverlay();
    if(editingId!=null) positionEditor();
    rafId=requestAnimationFrame(loop);
  }

  // ---------- click to name ----------
  stage.addEventListener("click",ev=>{
    if(!running) return;
    const r=stage.getBoundingClientRect();
    const px=ev.clientX-r.left, py=ev.clientY-r.top;
    const m=coverMap();
    let hit=null, hd=1e9;
    tracks.forEach(t=>{
      const b=toScreenBox(t,m);
      const inside = px>=b.left-10 && px<=b.left+b.w+10 && py>=b.top-28 && py<=b.top+b.h+10;
      const d=Math.hypot(px-(b.left+b.w/2), py-(b.top+b.h/2));
      if(inside && d<hd){ hd=d; hit=t; }
    });
    if(hit) openEditor(hit);
    else hideEditor();
  });
  function openEditor(t){
    editingId=t.id; nameInput.value=t.name; nameEditor.style.display="block"; positionEditor();
    nameInput.focus(); nameInput.select();
  }
  function positionEditor(){
    const t=tracks.find(x=>x.id===editingId); if(!t){ hideEditor(); return; }
    const m=coverMap(); const b=toScreenBox(t,m);
    let left=b.left+b.w*0.14, top=b.top-6;
    left=Math.max(6,Math.min(left, m.rect.width-186));
    top=Math.max(6,Math.min(top, m.rect.height-50));
    nameEditor.style.left=left+"px"; nameEditor.style.top=top+"px";
  }
  function commitEditor(){
    const t=tracks.find(x=>x.id===editingId); if(t){ t.name=nameInput.value.trim(); renderPeople(); }
    hideEditor();
  }
  function hideEditor(){ editingId=null; nameEditor.style.display="none"; }
  nameInput.addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); commitEditor(); } else if(e.key==="Escape"){ hideEditor(); } });
  nameInput.addEventListener("blur",()=>{ if(editingId!=null) commitEditor(); });

  // ---------- people panel ----------
  let peopleSig="";
  function renderPeople(){
    const list=tracks.map(t=>({id:t.id,name:t.name,color:t.color}));
    const sig=JSON.stringify(list); if(sig===peopleSig) return; peopleSig=sig;
    ui.people&&ui.people(list);
  }

  // ---------- capture ----------
  async function doCapture(){
    if(busy||!canCaptureVideo(video,{running,starting})) return false;
    const shotStream=stream, epoch=++captureEpoch;
    const stillLive=()=>!destroyed&&epoch===captureEpoch&&video.srcObject===shotStream&&canCaptureVideo(video,{running,starting});
    const abortCapture=()=>{ if(epoch===captureEpoch){ busy=false; countEl.dataset.on="0"; emitState(); ui.captureCancelled&&ui.captureCancelled(); } return false; };
    busy=true; emitState(); hideEditor();
    try{ if(!ui.isAudience?.() && document.fonts?.ready) await document.fonts.ready; }catch(e){}
    if(!stillLive()) return abortCapture();
    const from=ui.countFrom?.()??COUNT_FROM;
    const ready=await waitForShutter({seconds:from,isActive:stillLive,onTick:n=>{
      countNum.textContent=n;countEl.dataset.on=n>0?"1":"0";
      ui.countdown?.(n);
    }});
    if(!ready||!stillLive())return abortCapture();
    ui.shutter?.();
    countEl.dataset.on="0";
    if(ui.flashEnabled?.() !== false){ flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go"); }

    stillProcessing=true;
    try{
      const {width:W,height:H}=nativeFrame?sourceSize(video):captureDimensions(video,ui.captureDimensions?.());
      cap.width=W;cap.height=H;
      if(nativeFrame)captureDisplayedFrame(cctx,W,H);
      else{renderRibbons(true);composite(cctx,W,H,true,video);}
    }catch(error){stillProcessing=false;abortCapture();throw error;}
    const W=cap.width,H=cap.height;
    // named cursor tags (on top of everything)
    const named=tracks.filter(t=>t.name);
    named.forEach(t=>{ const ax=(1-(t.x+t.w*0.14))*W, ay=(t.y)*H; drawTag(cctx,ax,ay,t.name,t.color,W); });
    // event badge (always)
    if(!ui.isAudience()) drawBadge(cctx,W,H); // audience: the event lives on the polaroid caption instead

    const label = named.map(t=>t.name).join(", ") || (ui.getEvent()||"attendee");
    if(ui.directCaptureSource?.()){
      stillProcessing=false;busy=false;emitState();
      ui.captured?.({source:cap,label,width:W,height:H});return true;
    }
    let blob;
    try{blob=await new Promise((resolve,reject)=>cap.toBlob(value=>value?resolve(value):reject(new Error("Photo encoding failed")),"image/png"));}
    catch(error){abortCapture();throw error;}
    finally{stillProcessing=false;}
    if(!stillLive())return abortCapture();
    const url=URL.createObjectURL(blob);
    busy=false; emitState();
    ui.captured&&ui.captured({url,label,width:W,height:H});
    return true;
  }

  function drawTag(ctx,px,py,name,color,W){
    const sc=W/1280, fs=Math.round(26*sc), pad=Math.round(12*sc);
    ctx.save(); ctx.translate(px,py);
    const k=1.5*sc;
    const pts=[[3,2],[3,23],[9,18],[12.5,26],[16,24.3],[12.5,16.8],[20,16.8]];
    ctx.beginPath(); pts.forEach((p,i)=>{ const X=p[0]*k,Y=p[1]*k; i?ctx.lineTo(X,Y):ctx.moveTo(X,Y); }); ctx.closePath();
    ctx.fillStyle=color; ctx.strokeStyle="#fff"; ctx.lineWidth=2*sc; ctx.lineJoin="round"; ctx.fill(); ctx.stroke();
    ctx.font=`600 ${fs}px "Figtree", sans-serif`; ctx.textBaseline="middle";
    const tw=ctx.measureText(name).width, ph=fs+pad, pw=tw+pad*2;
    const bx=19*k, by=14*k;
    ctx.fillStyle=color; roundRect(ctx,bx,by,pw,ph,ph/2); ctx.fill();
    ctx.fillStyle="#fff"; ctx.textAlign="left"; ctx.fillText(name,bx+pad,by+ph/2+1);
    ctx.restore();
  }
  function drawBadge(ctx,W,H){
    const ev=ui.getEvent()||"Our Event", pad=Math.round(W*0.05);
    const g=ctx.createLinearGradient(0,H*0.5,0,H);
    g.addColorStop(0,"rgba(8,6,12,0)"); g.addColorStop(.6,"rgba(8,6,12,.35)"); g.addColorStop(1,"rgba(8,6,12,.9)");
    ctx.fillStyle=g; ctx.fillRect(0,Math.round(H*0.48),W,Math.round(H*0.52));
    ctx.font=`700 ${Math.round(W*0.016)}px "Space Mono", monospace`; ctx.textBaseline="middle"; ctx.textAlign="left";
    const chip="EVENT PASS · "+todayStr, cw=ctx.measureText(chip).width, chX=W-pad-cw-Math.round(W*0.02), chY=pad+Math.round(W*0.02), chH=Math.round(W*0.032);
    ctx.fillStyle="rgba(12,10,16,.55)"; roundRect(ctx,chX,chY-chH/2,cw+Math.round(W*0.02),chH,chH/2); ctx.fill();
    ctx.fillStyle="#d8d2e4"; ctx.fillText(chip,chX+Math.round(W*0.01),chY+1);
    let y=H-pad; ctx.textBaseline="alphabetic";
    ctx.font=`700 ${Math.round(W*0.058)}px "Sora", sans-serif`; ctx.fillStyle="#fff";
    wrapText(ctx,ev,W-pad*2).reverse().forEach(l=>{ ctx.fillText(l,pad,y); y-=Math.round(W*0.07); });
    ctx.font=`700 ${Math.round(W*0.02)}px "Space Mono", monospace`; ctx.fillStyle="#ff6b8d";
    ctx.fillText("✦ ATTENDING", pad, y);
  }
  function wrapText(ctx,text,maxW){ const ws=text.split(" "),ls=[]; let l=""; for(const w of ws){ const t=l?l+" "+w:w; if(ctx.measureText(t).width>maxW&&l){ls.push(l);l=w;}else l=t;} if(l)ls.push(l); return ls.slice(0,2); }
  function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

  function fileName(label){ return (label.split(",")[0]||"booth").replace(/[^a-z0-9]+/gi,"-").toLowerCase()+"-"+Date.now()+".png"; }

  // ---------- draggable polaroid wall (recreated from @uselayouts/polaroid-drag) ----------
  let zTop=20;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  function escapeHtml(s){ return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

  // ---------- ribbon config (driven by the React admin panel) ----------
  let cfgTimer=null;
  function setCfg(next,edited){
    cfg={...next}; if(edited) textEdited=true;
    clearTimeout(cfgTimer); cfgTimer=setTimeout(()=>{ if(isRibbonFrame()) applyCfg(); },90);
  }
  function setBehind(on){ ribbonPreviewCache.invalidate(); segEnabled=on; haveMask=false;maskHistory=null;maskUpdatedAt=-Infinity; if(!on) frontN=0;
    if(!on){ haveMask=false; setSeg("Behind-person off — ribbon in front"); }
    else { segReported=false; setSeg(segmenter?"Segmentation active — ribbons flow behind you":"Segmentation model not loaded yet"); } }

  const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(()=>{ if(running) syncSize(); }):null; ro&&ro.observe(stage);
  const onResize=()=>{ if(running){ sizeScene(); sizeRibbonCanvas(); renderOverlay(); if(editingId!=null) positionEditor(); } };
  window.addEventListener("resize",onResize);
  function relayout(){ if(running){ sizeScene(); sizeRibbonCanvas(); renderOverlay(); } }
  function destroy(){
    destroyed=true;startupEpoch++;clearTimeout(visionStartTimer);cancelAnimationFrame(visionStartFrame); ro&&ro.disconnect(); window.removeEventListener("resize",onResize); clearTimeout(cfgTimer);
    if(rafId) cancelAnimationFrame(rafId);
    if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
    try{ R3D&&R3D.renderer.dispose(); }catch(e){}
    try{segmenter?.close();detector?.close();handLandmarker?.close();}catch(e){}
  }
  return { start, stop, switchCamera, setPreviewPaused:value=>{previewPaused=value;}, capture:doCapture, _debugFront:n=>{ frontN=n; frontTarget=n; }, _debugFace:b=>{ tracks=[{id:99,name:"",color:"#fff",missed:0,...b}]; }, selectFrame, addFrame, removeFrame, setCfg, setBehind, relayout, destroy,
           editPerson:(id)=>{ const t=tracks.find(x=>x.id===id); if(t) openEditor(t); },
           getCfg:()=>({...cfg}), getGrads:()=>GRADS };
}
