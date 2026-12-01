import {containRect} from "../engine/photoSource.js";
import {modelDiagnostics} from "../engine/modelDiagnostics.js";
import {devicePerformance,screenStamp,screenChanged,modelDrawingSize} from "../engine/livePerformance.js";
import {screenBezel} from "../slotmachine/shared/screenBezel.js";
import {floatingPose,validPlacement,floatingFraming} from "../slotmachine/shared/scenePreferences.js";
import * as THREE from "three";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cropRect } from "../slotbooth/logic.js";

import {createNeonTimer} from "./neonTimer.js";
import {createDelaySwitch} from "./delaySwitch.js";
import {delayReadout,nextDelay} from "./delayState.js";
import { PRINT_MOTION, printPhase, paperTargetVertices } from "./printMotion.js";
import { portraitFraming } from "./framing.js";
import { REST, COUNTDOWN, REVEAL, stageAt } from "./stageMotion.js";
import { DEFAULT_LIBRARY } from "../lib/stickers.js";
import { createStudioBackdrop } from "../slotmachine/studioBackdrop.js";

/* ------------------------------------------------------------------------------------------------
   3D model of the reference slot machine (chrome cabinet, inset camera glass, payline arrows,
   neon mini display, compact delay selector and moulded capture key, plum deck, projected vinyl decals and print slot).
   The window is the AR camera: a canvas texture that also carries the countdown, flash and freeze-frame.
   World units: window height = 3.9.  +z is toward the camera.  See docs/slot-booth-3d-prompt.md.
   ------------------------------------------------------------------------------------------------ */

const SH = 3.9, FOV = 24, BEZ = 0.075, BAND = 0.135, DEPTH = 0.88, DZ = (DEPTH - 0.8) / 2; // DZ keeps the bezel/screen stack flush with the thinner shell
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---- shape helpers -------------------------------------------------------------------------
function rrInto(p, w, h, rt, rb, oy = 0) {
  const x = -w / 2, y = -h / 2 + oy;
  p.moveTo(x + rb, y); p.lineTo(x + w - rb, y); p.absarc(x + w - rb, y + rb, rb, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - rt); p.absarc(x + w - rt, y + h - rt, rt, 0, Math.PI / 2, false);
  p.lineTo(x + rt, y + h); p.absarc(x + rt, y + h - rt, rt, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + rb); p.absarc(x + rb, y + rb, rb, Math.PI, Math.PI * 1.5, false);
  return p;
}
const rrShape = (w, h, rt, rb, oy) => rrInto(new THREE.Shape(), w, h, rt, rb, oy);
const rrPath = (w, h, rt, rb, oy) => rrInto(new THREE.Path(), w, h, rt, rb, oy);
function trapezoid(topW, botW, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-topW / 2, h / 2); s.lineTo(topW / 2, h / 2); s.lineTo(botW / 2, -h / 2 + r);
  s.quadraticCurveTo(botW / 2, -h / 2, botW / 2 - r, -h / 2); s.lineTo(-botW / 2 + r, -h / 2);
  s.quadraticCurveTo(-botW / 2, -h / 2, -botW / 2, -h / 2 + r); s.closePath(); return s;
}
function extrude(shape, depth, bevel = 0.05, seg = 5) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: 28 });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g;
}
function shapeUV(geo, w, h) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return geo;
}
const canvasTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
// per-vertex vertical gradient (lit from the top, a little darker toward the sides) = cheap, convincing 3D shading
function paintY(geo, top, bot, edge = 0.18) {
  geo.computeBoundingBox(); const bb = geo.boundingBox, pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const ct = new THREE.Color(top), cb = new THREE.Color(bot), c = new THREE.Color(), cx = (bb.min.x + bb.max.x) / 2, hw = (bb.max.x - bb.min.x) / 2 || 1, h = bb.max.y - bb.min.y || 1;
  for (let i = 0; i < pos.count; i++) {
    c.copy(cb).lerp(ct, (pos.getY(i) - bb.min.y) / h); const e = 1 - edge * Math.pow(Math.abs(pos.getX(i) - cx) / hw, 2); c.multiplyScalar(e);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); return geo;
}
// brushed-metal streaks (used as roughness + bump) and a fine rubber grain for the base
// fine satin brushing: long thin horizontal hairlines on a light base. Mapped ONCE per part (no tiling, so no seams);
// the base is light because roughnessMap multiplies the material roughness.
function streakTex() {
  const W = 2048, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
  x.fillStyle = "#d8d8d8"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 5000; i++) {
    const y = Math.random() * H, l = 120 + Math.random() * 900, o = Math.random() * W, a = 0.008 + Math.random() * 0.02;
    x.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.2})`; x.fillRect(o, y, l, 2);
  }
  // broad soft sheen bands (roughness varies across the panel, so highlights glide like satin metal)
  const sg = x.createLinearGradient(0, 0, W, 0); sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.22, "rgba(255,255,255,.16)"); sg.addColorStop(0.5, "rgba(0,0,0,.14)"); sg.addColorStop(0.78, "rgba(255,255,255,.18)"); sg.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = sg; x.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
// lean a part's front face: z grows as y drops (the reference's sloped control face)
function slope(geo, yTop, k) {
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + k * (yTop - p.getY(i)) * clamp((p.getZ(i) + 0.36) / 0.72));
  geo.computeVertexNormals(); return geo;
}
// soft dark rounded-rect from a signed-distance field: alpha is 1 inside, fades smoothly and reaches 0 before the plane's edge (no visible rectangle).
function softRect(wU, hU, insetU, falloffU, r = 0.12, px = 512) {
  const k = px / wU, W = px, H = Math.max(8, Math.round(hU * k)), c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), id = x.createImageData(W, H), hx = wU / 2 - insetU, hy = hU / 2 - insetU, rr = Math.min(r, hx, hy);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const qx = Math.abs((i + 0.5) / k - wU / 2) - (hx - rr), qy = Math.abs((j + 0.5) / k - hU / 2) - (hy - rr);
    const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr, t = clamp(1 - d / falloffU), o = (j * W + i) * 4;
    id.data[o + 3] = Math.round(255 * t * t * (3 - 2 * t));
  }
  x.putImageData(id, 0, 0); return canvasTex(c);
}
const PRESS = -0.08; // key travel (short and firm)
// stretch 0..1 UVs over a part's front-view bounds (extrude UVs are in world units, which made the old texture tile/seam)
function planarUV(geo) {
  geo.computeBoundingBox(); const bb = geo.boundingBox, pos = geo.attributes.position, uv = geo.attributes.uv, w = bb.max.x - bb.min.x || 1, h = bb.max.y - bb.min.y || 1;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / w, (pos.getY(i) - bb.min.y) / h);
  return geo;
}
function grainTex() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), id = x.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) { const v = 118 + Math.random() * 20; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  x.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
}
function radialTex(inner, outer, size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d");
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return canvasTex(c);
}
function dispose(obj) {
  obj.traverse(o => {
    o.geometry?.dispose();
    const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(mm => { if (!mm.map?.userData?.sharedDisplay) mm.map?.dispose?.(); mm.roughnessMap?.dispose?.(); mm.bumpMap?.dispose?.(); mm.dispose(); });
  });
}
const FONT = 'Poppins, Nunito, Sora, "Bricolage Grotesque", system-ui, sans-serif';

// A dark product studio with finite softboxes produces narrow, shaped highlights.
// The old white room reflected into every surface and washed the paint and button out.
function createProductStudio() {
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0x080408);
  const box = (x, y, z, w, h, power) => {
    const material = new THREE.MeshBasicMaterial(); material.color.setScalar(power);
    const light = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), material);
    light.position.set(x, y, z); light.lookAt(0, -0.4, 0); studio.add(light);
  };
  box(-4, 2, 5, 1.3, 5, 1.5);
  box(4, 1.5, 4, 1.2, 5, 2.5);
  box(0, 6, 2, 6, 1.5, 3);
  box(-3, 2, -4, 1.5, 5, 1.5);
  // A low strip softbox puts a readable reflection across the base bevel.
  box(0, -3, 5, 7, 0.45, 1.25);
  box(4, -1.7, -3, 1.1, 3, 2.5);
  return studio;
}

// ---- main ----------------------------------------------------------------------------------
export function createStageMachine3D(canvas, { ar = 3 / 4, studio: initialStudio = "white", onPress, onRest, onCountdown, onPaperRelease, onDelayChange, reduced = false } = {}) {
  const performanceProfile = devicePerformance();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor(0xffffff, 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.LinearToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = performanceProfile.shadows; renderer.shadowMap.type = THREE.VSMShadowMap;
  // Model sharpness follows the physical screen, independently of video/AI resolution.
  // Set physical drawing-buffer dimensions explicitly; never reduce these during capture.
  renderer.setPixelRatio(1);
  const gl=renderer.getContext();
  const maxDrawingDimension=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));

  const diagnostics=modelDiagnostics(canvas,renderer);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = createProductStudio();
  const environment = pmrem.fromScene(studio, 0.035); scene.environment = environment.texture;
  dispose(studio); studio.background?.dispose?.();
  const camera = new THREE.PerspectiveCamera(FOV, 1.78, 0.1, 100);
  const backdrop = createStudioBackdrop(initialStudio === "black", reduced); scene.add(backdrop.mesh);

  const keyL = new THREE.DirectionalLight(0xffffff, 1.0); keyL.position.set(-3.8, 8, 5.5); scene.add(keyL);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(4, 1, 5); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0xffc2e3, 0.45); rimL.position.set(-6, 2.5, -4); scene.add(rimL);
  const rimR = new THREE.DirectionalLight(0xffd8ba, 0.55); rimR.position.set(6, 3, -3); scene.add(rimR); // warm edge light on the right bevels
  // Shape the lower casting with actual studio light rather than an emissive outline.
  const baseTarget = new THREE.Object3D(); baseTarget.position.set(0, -2.1, .25); scene.add(baseTarget);
  const baseFill = new THREE.SpotLight(0xffe8f3, .85, 18, .72, .85, 1);
  baseFill.position.set(-2.5, -.3, 5); baseFill.target = baseTarget; scene.add(baseFill);
  const baseRim = new THREE.DirectionalLight(0xe4dbff, .7);
  baseRim.position.set(4, -.5, -4); baseRim.target = baseTarget; scene.add(baseRim);
  const shutterLight = new THREE.PointLight(0xffffff, 0, 8, 2); shutterLight.position.set(0, 1.2, 3.5); scene.add(shutterLight);
  const kick = new THREE.PointLight(0xf13ab1, 0.1, 18); kick.position.set(6.5, -1, 3.5); scene.add(kick);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8bcc6, 0.28));
  // White infinity studio; a real shadow catcher grounds the cabinet like the reference.
  scene.background = new THREE.Color(0xffffff);
  keyL.castShadow = true; keyL.shadow.mapSize.set(1024, 1024);
  Object.assign(keyL.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 25 });
  keyL.shadow.camera.updateProjectionMatrix();
  keyL.shadow.normalBias = 0.025; keyL.shadow.bias = -0.0001; keyL.shadow.radius = 8; keyL.shadow.blurSamples = 12;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.ShadowMaterial({ opacity: 0.035, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: radialTex("rgba(45,25,38,.2)", "rgba(45,25,38,0)"), transparent: true, depthWrite: false, toneMapped: false }));
  contact.rotation.x = -Math.PI / 2; scene.add(contact);

  // Quiet dotted floor and orbital guides make the studio feel spacious, in either theme.
  const studioPattern = new THREE.Group(); scene.add(studioPattern);
  const dots = [];
  for (let x = -16; x <= 16; x++) for (let z = -15; z <= 15; z++) dots.push(x * 0.52, 0, z * 0.52);
  const dotGeometry = new THREE.BufferGeometry(); dotGeometry.setAttribute("position", new THREE.Float32BufferAttribute(dots, 3));
  const dotMaterial = new THREE.PointsMaterial({ size: 0.018, color: 0xcbbfca, transparent: true, opacity: 0.44, depthWrite: false, sizeAttenuation: true });
  studioPattern.add(new THREE.Points(dotGeometry, dotMaterial));
  const guideMaterial = new THREE.MeshBasicMaterial({ color: 0xd6cbd4, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  for (const radius of [3.45, 5.6]) {
    const guide = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.009, 160), guideMaterial);
    guide.rotation.x = -Math.PI / 2; studioPattern.add(guide);
  }
  const studioColors = { white: { bg: 0xfff8fc, dots: 0xcbbfca, guides: 0xd6cbd4 }, black: { bg: 0x130b16, dots: 0x66505f, guides: 0x4e3747 } };
  let studioMode = initialStudio === "black" ? "black" : "white";
  const backgroundGoal = new THREE.Color(studioColors[studioMode].bg);
  function setStudio(next, immediate = false) {
    studioMode = next === "black" ? "black" : "white";
    backdrop.setTheme(studioMode);
    const palette = studioColors[studioMode]; backgroundGoal.set(palette.bg);
    if (immediate) scene.background.copy(backgroundGoal);
    dotMaterial.color.set(palette.dots).convertSRGBToLinear();
    guideMaterial.color.set(palette.guides).convertSRGBToLinear();
    dotMaterial.opacity = studioMode === "black" ? 0.65 : 0.44;
    floor.material.opacity = studioMode === "black" ? 0.1 : 0.04;
    keyL.intensity = studioMode === "black" ? .78 : .72;
    fill.intensity = studioMode === "black" ? 0.46 : 0.45;
    baseFill.intensity = studioMode === "black" ? .40 : .32;
    baseRim.intensity = studioMode === "black" ? .95 : .6;
  }
  setStudio(studioMode, true);

  const neon=createNeonTimer({reduced});
  const neonTexture=canvasTex(neon.canvas);neonTexture.minFilter=THREE.LinearFilter;neonTexture.generateMipmaps=false;neonTexture.userData={sharedDisplay:true};
  let stickersVisible = true, view = "three-quarter";
  const screenCanvas = document.createElement("canvas"); const sctx = screenCanvas.getContext("2d");
  const screenTex = canvasTex(screenCanvas); screenTex.userData = { sharedDisplay: true }; screenTex.minFilter = THREE.LinearFilter; screenTex.generateMipmaps = false;
  const S = { source: null, frozen: null, cd: null, flashAt: -1, label: "TAKE PHOTO", btn: "disabled", left: "READY", right: "3:4", secs: 2 };

  let rig = null, M = null;
  const hitMeshes = [];
  let flight = { ...REST }, travel = null;
  function flyTo(target, duration, returning = false) {
    travel = { from: { ...flight }, to: { ...target }, start: clock.getElapsedTime(), duration: reduced ? .12 : duration, returning };
  }
  let placement="podium";
  const podiumMat = new THREE.MeshPhysicalMaterial({color:new THREE.Color('#eadbc7').convertSRGBToLinear(),roughness:.3,metalness:0,clearcoat:.42,clearcoatRoughness:.23,envMapIntensity:.55});
  const podium = new THREE.Mesh(new RoundedBoxGeometry(200,50,2.2,4,.12),podiumMat);
  podium.name='continuous-ivory-podium';podium.receiveShadow=true;scene.add(podium);
  studioPattern.visible=false;


  function build(arNow) {
    if(card){card.group.parent?.remove(card.group);dispose(card.group);card=null;}
    if (rig) { scene.remove(rig); dispose(rig); hitMeshes.length = 0; card = null; }
    // The live display texture belongs to the scene, not to each rebuilt cabinet.
    rig = new THREE.Group(); scene.add(rig);
    const SW = SH * arNow, bezW = SW + BEZ * 2, bezH = SH + BEZ * 2;
    const housW = bezW + BAND * 2 + 0.06, housTop = bezH / 2 + BAND, housBot = -(bezH / 2 + 0.23), housH = housTop - housBot, housCy = (housTop + housBot) / 2;

    // Pigmented enamel is dielectric: restrained metallic trim, soft microtexture on paint.
    const streak = streakTex(), grain = grainTex();
    const pigment = hex => new THREE.Color(hex).convertSRGBToLinear();
    const enamel = (color, roughness = 0.34) => new THREE.MeshPhysicalMaterial({ color: pigment(color), metalness: 0.02, roughness, reflectivity: 0.28, bumpMap: grain, bumpScale: 0.0012, clearcoat: 0.65, clearcoatRoughness: 0.13, envMapIntensity: 0.65 });
    const dark = enamel("#f30c91", 0.27);
    const plum = roughness => new THREE.MeshPhysicalMaterial({ color: pigment("#4b3342"), metalness: 0.04, roughness, reflectivity: 0.22, bumpMap: grain, bumpScale: 0.0012, clearcoat: 0.32, clearcoatRoughness: 0.23, envMapIntensity: 0.24 });
    const lowerMat = plum(.46);
    Object.assign(lowerMat,{clearcoat:.18,clearcoatRoughness:.3,envMapIntensity:.16,reflectivity:.18});
    const white = new THREE.MeshStandardMaterial({ color: pigment("#eee5ed"), metalness: 0.85, roughness: 0.3, roughnessMap: streak, envMapIntensity: 0.8 });
    const baseMat = plum(0.28);
    const black = new THREE.MeshPhysicalMaterial({ color: pigment("#1c0d17"), metalness: 0.12, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.18, envMapIntensity: 0.35 });
    const add = (geo, mat, x, y, z, parent = rig) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent && !(Array.isArray(mat) && mat.some(part => part.transparent)); m.receiveShadow = true; parent.add(m); return m; };

    const screenRim=screenBezel(DEPTH,BEZ);
    // One continuous enamel casting: its bevel provides the highlight, not stacked trim rings.
    const shellShape = rrShape(housW, housH, 0.55, 0.2); shellShape.holes.push(rrPath(bezW, bezH, screenRim.outerTop, screenRim.outerBottom, -housCy));
    const shell = add(planarUV(extrude(shellShape, DEPTH, 0.065, 8)), dark, 0, housCy, 0); shell.name = "pink-enamel-shell";
    add(new THREE.ShapeGeometry(rrShape(bezW + 0.02, bezH + 0.02, screenRim.outerTop+.01, screenRim.outerBottom+.01, -housCy)), new THREE.MeshBasicMaterial({ color: 0 }), 0, housCy, -0.1);
    // Pink rear casting with one flush plum service panel, matching the concept's back view.
    add(extrude(rrShape(housW - 0.04, housH - 0.02, 0.53, 0.19), 0.07, 0.03, 6), dark, 0, housCy, -DEPTH / 2);
    const serviceW = housW * 0.72, serviceH = housH * 0.8, serviceY = housCy - 0.05, serviceZ = -DEPTH / 2 - 0.075;
    const service = add(extrude(rrShape(serviceW, serviceH, 0.085, 0.085), 0.025, 0.008, 3), baseMat, 0, serviceY, serviceZ); service.name = "rear-service-panel";
    for (let j = 0; j < 3; j++) add(new RoundedBoxGeometry(serviceW * 0.38, 0.025, 0.01, 2, 0.01), black, 0, serviceY + serviceH / 2 - 0.19 - j * 0.075, serviceZ - 0.024);
    for (let j = 0; j < 3; j++) add(new RoundedBoxGeometry(serviceW * 0.16, 0.022, 0.01, 2, 0.008), black, serviceW * 0.27, serviceY - serviceH / 2 + 0.18 + j * 0.06, serviceZ - 0.024);
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const screw = add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12), white, x * (serviceW / 2 - 0.09), serviceY + y * (serviceH / 2 - 0.09), serviceZ - 0.025); screw.rotation.x = Math.PI / 2;
    }
    add(new RoundedBoxGeometry(0.22, 0.23, 0.025, 3, 0.035), black, -serviceW * 0.32, serviceY - serviceH / 2 + 0.22, serviceZ - 0.032);
    for (const [dx, dy] of [[0, 0.035], [-0.045, -0.035], [0.045, -0.035]]) add(new THREE.BoxGeometry(0.018, 0.035, 0.012), white, -serviceW * 0.32 + dx, serviceY - serviceH / 2 + 0.22 + dy, serviceZ - 0.05);
    // One slim inset gasket. The image sits just behind its front edge.
    const bezShape = rrShape(bezW, bezH, screenRim.outerTop, screenRim.outerBottom); bezShape.holes.push(rrPath(SW, SH, screenRim.innerTop, screenRim.innerBottom));
    const bezel = add(extrude(bezShape, screenRim.rimDepth, screenRim.rimBevel, 5), black, 0, 0, screenRim.rimZ); bezel.name = "single-screen-gasket";
    add(shapeUV(new THREE.ShapeGeometry(rrShape(SW, SH, 0.18, 0.04), 24), SW, SH), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, 0, screenRim.imageZ);
    add(new THREE.ShapeGeometry(rrShape(SW, SH, 0.18, 0.04), 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.006, roughness: 0.08, clearcoat: 0.4, clearcoatRoughness: 0.12, envMapIntensity: 0.15, depthWrite: false }), 0, 0, screenRim.glassZ);
    let glossMat;
    { // glass reflection like the reference: a hard-edged diagonal wedge (top-right to bottom-left) that fades to the right, plus a thin parallel streak
      const gw = 1024, gh = Math.max(256, Math.round(1024 / arNow)), gc = document.createElement("canvas"); gc.width = gw; gc.height = gh; const gcx = gc.getContext("2d");
      const dx = -0.62 * gw, dy = gh, ln = Math.hypot(dx, dy), nx = dy / ln, ny = -dx / ln; // unit normal pointing to the lit side
      const wedge = (x0, wd, a0, a1) => {
        const X0 = x0 * gw, X1 = (x0 + wd) * gw, g = gcx.createLinearGradient(X0, 0, X0 + nx * gw * 0.6, ny * gw * 0.6);
        g.addColorStop(0, `rgba(255,255,255,${a0})`); g.addColorStop(1, `rgba(255,255,255,${a1})`);
        gcx.fillStyle = g; gcx.beginPath(); gcx.moveTo(X0, 0); gcx.lineTo(X1, 0); gcx.lineTo(X1 + dx, gh); gcx.lineTo(X0 + dx, gh); gcx.closePath(); gcx.fill();
      };
      wedge(0.70, 0.5, 0.035, 0); wedge(0.625, 0.015, 0.02, 0.02);
      add(shapeUV(new THREE.ShapeGeometry(rrShape(SW, SH, 0.18, 0.04), 24), SW, SH), (glossMat = new THREE.MeshBasicMaterial({ map: canvasTex(gc), transparent: true, depthWrite: false, toneMapped: false })), 0, 0, screenRim.glossZ);
    }

    const cameraLens = add(new THREE.CylinderGeometry(.045,.045,.022,32), black, 0, SH / 2 + .145, DEPTH / 2 + .064); cameraLens.rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(.024,24), new THREE.MeshBasicMaterial({color:0x364657,toneMapped:false}),0,SH / 2 + .145,DEPTH / 2 + .077);
    add(new THREE.CircleGeometry(.007,12), new THREE.MeshBasicMaterial({color:0xb5c9dd,toneMapped:false}),-.008,SH / 2 + .155,DEPTH / 2 + .078);

    // One small physical delay selector, with no indicator bars or lens-light ring.
    const delaySelector=createDelaySwitch({add,parent:rig,shape:rrShape,x:SW/2-.63,y:(housBot-bezH/2)/2,z:DEPTH/2+.066});
    // 5. One sloped control deck, with the pink enamel visible only on its bevel and sides.
    const lowTop = housBot + 0.075, LH = 0.76, lowCy = lowTop - LH / 2, tW = housW - .16, bW = housW * 1.015, SLOPE = 0.6, SB = SLOPE * LH + 0.03; // SLOPE: the front face leans back toward the top, like the reference's side view
    // The narrower deck neck tucks inside the rounded display casing for a continuous join.
    const deck = add(planarUV(paintY(slope(extrude(trapezoid(tW, bW, LH, 0.2), DEPTH - 0.04, 0.05, 5), LH / 2, SLOPE), '#7a7a82', '#2e2e34', 0.2)), [lowerMat, dark], 0, lowCy, 0); deck.name = "plum-deck-pink-sides";
    const rowY = lowTop - LH*.56, rowW = housW * 0.77, wellH = 0.62;
    // 6. dark base with the tray slot
    // The lower fascia overlaps the deck internally; its output stays below the deck's bevel.
    const deckBottom=lowCy-LH/2,baseTop=deckBottom+.045,BH=.40,baseCy=baseTop-BH/2;
    const baseFront=(DEPTH-.1)/2+.05-.04+SB,slotY=baseCy+.005,slotWidth=bW*.5;
    const baseShape=trapezoid(bW*.995,bW*.94,BH,.10);
    baseShape.holes.push(rrPath(slotWidth,.09,.025,.025,slotY-baseCy));
    const baseShell=add(extrude(baseShape,DEPTH-.1+SB,.012,4),baseMat,0,baseCy,-.04+SB/2);
    baseShell.name="fitted-lower-fascia";
    // One flush escutcheon frames a real opening, rather than a black box on the casing.
    const slotRim=rrShape(slotWidth+.10,.16,.06,.06);
    slotRim.holes.push(rrPath(slotWidth,.09,.025,.025));
    add(extrude(slotRim,.018,.004,4),new THREE.MeshStandardMaterial({color:pigment('#66515e'),metalness:.45,roughness:.36,envMapIntensity:.5}),0,slotY,baseFront-.032).name='recessed-print-mouth';
    add(new THREE.ShapeGeometry(rrShape(slotWidth+.015,.105,.03,.03)),new THREE.MeshBasicMaterial({color:0x100b10}),0,slotY,baseFront-.13).name='print-cavity-back';
    // Rollers sit inside the mouth: only a narrow edge is visible, with a clear paper path.
    const rollers=[];
    for(const sign of [-1,1]){
      const pivot=new THREE.Group();pivot.position.set(0,slotY+sign*.035,baseFront-.06);rig.add(pivot);
      const roller=add(new THREE.CylinderGeometry(.014,.014,slotWidth-.07,32),new THREE.MeshStandardMaterial({color:pigment('#302731'),roughness:.78,metalness:0}),0,0,0,pivot);roller.rotation.z=Math.PI/2;
      rollers.push(pivot);
    }

    // 7. One rounded moulding: yellow face and amber walls share the same geometry.
    const miniW=.66,controlGap=.14,spinW=rowW-miniW-controlGap;
    const panelZ = (DEPTH - 0.04) / 2 + 0.05 + SLOPE * (lowTop - rowY) + 0.02;
    const panel = new THREE.Group(); panel.position.set(-(miniW+controlGap)/2, rowY, panelZ); panel.rotation.x = -Math.atan(SLOPE); rig.add(panel);
    const kw = spinW - 0.12, KH = 0.46, holeW = kw + 0.055, holeH = KH + 0.055;
    const frameShape = rrShape(spinW, wellH, 0.13, 0.13); frameShape.holes.push(rrPath(holeW, holeH, 0.1, 0.1));
    const well = add(extrude(frameShape, 0.065, 0.018, 5), black, 0, 0, 0.025, panel); well.name = "single-key-well";
    add(new THREE.ShapeGeometry(rrShape(holeW, holeH, 0.1, 0.1)), new THREE.MeshBasicMaterial({ color: 0x170b12 }), 0, 0, 0.005, panel);
    const kshadow = add(new THREE.PlaneGeometry(kw + 0.3, KH + 0.3), new THREE.MeshBasicMaterial({ map: softRect(kw + 0.3, KH + 0.3, 0.14, 0.12, 0.1), transparent: true, opacity: 0.4, depthWrite: false }), 0, -0.015, 0.01, panel);
    const rim = rrShape(holeW + 0.025, holeH + 0.025, 0.11, 0.11); rim.holes.push(rrPath(holeW - 0.015, holeH - 0.015, 0.09, 0.09));
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xffcf38, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    add(new THREE.ShapeGeometry(rim), haloMat, 0, 0, 0.075, panel);
    const buttonLight = new THREE.PointLight(0xffc533, 0, 2.5, 2); buttonLight.name = "photo-button-spill"; buttonLight.position.set(0, 0.12, 0.52); panel.add(buttonLight);
    const key = new THREE.Group(); key.name = "photo-button"; key.position.set(0, 0, 0.085); panel.add(key);
    const sideMat = new THREE.MeshPhysicalMaterial({ color: pigment("#ec9b0a"), metalness: 0.02, roughness: 0.29, clearcoat: 0.5, clearcoatRoughness: 0.24, envMapIntensity: 0.6 });
    const capMat = new THREE.MeshPhysicalMaterial({ color: pigment("#ffba14"), metalness: 0, roughness: 0.24, reflectivity: 0.25, clearcoat: 0.5, clearcoatRoughness: 0.12, emissive: pigment("#ffc533"), emissiveIntensity: 0.015, envMapIntensity: 0.55 });
    const cap = add(new RoundedBoxGeometry(kw, KH, 0.16, 8, 0.055), [sideMat, sideMat, sideMat, sideMat, capMat, sideMat], 0, 0, 0, key);
    cap.name = "single-rounded-key"; hitMeshes.push(cap);
    const lc = document.createElement("canvas"); lc.width = 1024; lc.height = 192; const lx = lc.getContext("2d");
    const labelTex = canvasTex(lc), labelW = Math.min(kw - 0.28, 1.65);
    const ink = new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    add(new THREE.PlaneGeometry(labelW, labelW * 192 / 1024), ink, 0, 0, 0.0805, key);
    let labelStamp="";
    function drawLabel(text) {
      const stamp=`${text}/${S.btn}`;if(stamp===labelStamp)return;labelStamp=stamp;
      lx.clearRect(0, 0, 1024, 192); lx.textAlign = "center"; lx.textBaseline = "middle";
      let fs = /^\d{1,2}$/.test(text) ? 150 : 98; lx.font = `700 ${fs}px ${FONT}`;
      const measured = lx.measureText(text).width; if (measured > 920) { fs *= 920 / measured; lx.font = `700 ${fs}px ${FONT}`; }
      lx.fillStyle = S.btn === "disabled" ? "#84717d" : "#351b2b"; lx.fillText(text, 512, 96); labelTex.needsUpdate = true;
    }

    // Neon sits in the same control plane as the shutter, in a single inset moulding.
    const mini=new THREE.Group();mini.position.set((rowW-miniW)/2,rowY,panelZ);mini.rotation.x=panel.rotation.x;rig.add(mini);
    const opening=miniW-.11,miniShape=rrShape(miniW,wellH,.08,.08);miniShape.holes.push(rrPath(opening,opening,.035,.035,.018));
    const miniMat=new THREE.MeshPhysicalMaterial({color:pigment('#22151f'),roughness:.4,metalness:.04,clearcoat:.18,envMapIntensity:.3});
    add(extrude(miniShape,.055,.012,5),miniMat,0,0,.025,mini).name='single-neon-display-bezel';
    add(shapeUV(new THREE.ShapeGeometry(rrShape(opening,opening,.035,.035),24),opening,opening),new THREE.MeshBasicMaterial({map:neonTexture,toneMapped:false}),0,.018,.055,mini).name='neon-delay-display';
    const drawPuck=()=>{};
    // Project each vinyl image onto actual cabinet triangles, including any bevel it crosses.
    // Projected positions already live in rig space; do not translate them a second time.
    const decals = new THREE.Group(); decals.name = "cabinet-stickers"; decals.visible = stickersVisible; rig.add(decals);
    const loader = new THREE.TextureLoader();
    rig.updateMatrixWorld(true);
    function project(target, texture, width, height, position, orientation, parent = decals) {
      const geo = new DecalGeometry(target, new THREE.Vector3(...position), new THREE.Euler(...orientation), new THREE.Vector3(width, height, 0.16));
      const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.04, roughness: 0.7, metalness: 0, envMapIntensity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      const decal = new THREE.Mesh(geo, material); decal.name = "surface-decal"; decal.userData.surface = target.uuid; decal.renderOrder = 2; parent.add(decal); return decal;
    }
    function sticker(id, target, width, position, angle = 0, side = 0) {
      const asset = DEFAULT_LIBRARY.find(s => s.id === id), texture = loader.load(asset.src);
      texture.encoding = THREE.sRGBEncoding; texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      project(target, texture, width, width * asset.ar, position, [0, side, angle]);
    }
    sticker("stuck", baseShell, 0.36, [-bW * 0.36, baseCy - 0.035, baseFront-.038], -0.13);
    sticker("nomore", baseShell, 0.36, [bW * 0.36, baseCy - 0.035, baseFront-.038], 0.11);
    sticker("designmyx", deck, 0.29, [(tW + bW) / 4 + 0.045, lowCy - 0.04, 0.08], -0.1, Math.PI / 2);
    sticker("ux", deck, 0.5, [-(tW + bW) / 4 - 0.045, lowCy - 0.04, 0.08], 0.12, -Math.PI / 2);
    // The casing itself rests on the surface; there are no projecting feet.
    const bottom=baseCy-BH/2-.012;
    floor.position.y=bottom-.002;
    podium.position.set(0,bottom-.002-25,.05);
    contact.position.set(0,bottom-.001,.25);contact.scale.set(bW*1.35,2.25,1);
    studioPattern.position.y=bottom-.002;
    const drawBar = () => {};

    M = { bottom, rollers, decals, buttonLight, lightLevel: 0, haloMat, glowK: 0, SW, housW, housTop, rowBottom: rowY - wellH / 2, baseFront, slotY, slotW: bW * 0.5, key, capMat, sideMat, drawLabel, drawPuck, drawBar, delaySelector, keyRest: 0.085, kshadow, glossMat, capBase: pigment("#ffba14"), sideBase: pigment("#ec9b0a"), shakeAt: -9, spring: { x: 0, v: 0, target: 0 }, hover: false, down: false };
    applyBtnState();
    return M;
  }

  function applyBtnState() {
    if (!M) return;
    M.capBase.set("#ffba14").convertSRGBToLinear();
    M.sideBase.set("#ec9b0a").convertSRGBToLinear();
    M.drawLabel(S.label); M.drawBar(); M.drawPuck();
  }

  // ---- camera poses ----
  const pose = { from: null, to: null, t0: 0, dur: 0.001, cur: null, mode: "idle" };
  function idlePose() {
    const base=portraitFraming(M.housW,M.bottom,camera.aspect);
    return placement==="floating" ? floatingFraming(base,M.housTop+.06,M.bottom) : base;
  }
  function applyPose(p) {
    const d = p.visH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)) + 0.45;
    camera.position.set(p.cx + Math.sin(p.az) * d, p.cy + p.el * d, Math.cos(p.az) * d);
    camera.lookAt(new THREE.Vector3(p.cx, p.cy, 0.2));
  }
  function goPose(to, dur) { pose.from = { ...pose.cur }; pose.to = to; pose.t0 = clock.getElapsedTime(); pose.dur = reduced ? 0.01 : dur; }

  // ---- print card: a bendable paper sheet pushed out of the tray slot by rollers, then lifted up to the viewer ----
  const SEG = 48;
  let card = null;
  // path of the sheet's centre-line. x = distance along the sheet past the slot lip (<=0 is still inside, running level);
  // outside the lip it leaves at angle a0 and droops with curvature k (paper sagging under its own weight)
  function pathPt(x, a0, k) {
    if (x <= 0) return [0, x];
    if (k < 1e-4) return [x * Math.sin(a0), x * Math.cos(a0)];
    return [(Math.cos(a0 - k * x) - Math.cos(a0)) / k, (Math.sin(a0) - Math.sin(a0 - k * x)) / k];
  }
  function makeCard(src) {
    const aspect = src.width / src.height, cw = Math.max(0.8, M.slotW - 0.1), ch = cw / aspect; // as wide as the tray slot, whatever the print's shape
    const tex = canvasTex(src); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const paper = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.85, transparent: true, side: THREE.BackSide });
    const front = new THREE.MeshBasicMaterial({map:tex,toneMapped:false,transparent:true}); // preserve the exported photograph's colour
    const geo = new THREE.PlaneGeometry(cw, ch, 1, SEG), g = new THREE.Group();
    const fm = new THREE.Mesh(geo, front), bm = new THREE.Mesh(geo, paper); bm.position.y = -0.006; fm.frustumCulled = bm.frustumCulled = false;
    g.add(bm, fm); g.visible = false; rig.add(g);
    return { group: g, geo, mats: [paper, front], front, born: 0, delay: 0, leaving: false, leaveAt: 0, cw, ch };
  }
  // lay the sheet in the local XZ plane (face up, image top = trailing edge). f = length already out of the slot.
  function bendCard(c, f, a0, k) {
    const pos = c.geo.attributes.position, hw = c.cw / 2;
    for (let j = 0; j <= SEG; j++) { const [y, z] = pathPt((j / SEG) * c.ch - (c.ch - f), a0, k); pos.setXYZ(j * 2, -hw, y, z); pos.setXYZ(j * 2 + 1, hw, y, z); }
    // Only the part that has cleared the rollers exists outside the slot.
    const first=Math.min(SEG,Math.ceil((1-clamp(f/c.ch))*SEG));c.geo.setDrawRange(first*6,(SEG-first)*6);
    pos.needsUpdate = true; c.geo.computeVertexNormals();
  }

  function updateCard(now) {
    if(!card)return;
    const c=card,g=c.group,t=now-c.born-c.delay;
    if(c.hidden){g.visible=false;if(c.leaving){g.parent?.remove(g);dispose(g);card=null;}return;}
    if(t<0){g.visible=false;return;}
    g.visible=true;
    const timing=reduced?{feed:Math.min(1,t/.2),released:t>=.25,release:smooth((t-.25)/.3)}:printPhase(t);
    const tilt=.13,droop=.30,f=c.ch*timing.feed;
    const curvature=droop*smooth(clamp(f/(c.ch*.8)))/Math.max(f,.08);
    if(!c.detached){
      g.position.set(0,M.slotY,M.baseFront-.008);g.rotation.set(0,0,0);g.scale.setScalar(1);
      bendCard(c,f,tilt,curvature);
      M.rollers.forEach((roller,index)=>{roller.rotation.x=(index?1:-1)*f/.014;});
      if(timing.released){
        bendCard(c,c.ch,tilt,curvature);rig.updateMatrixWorld(true);
        const pos=c.geo.attributes.position;c.start=new Float32Array(pos.count*3);
        for(let i=0;i<pos.count;i++){
          const v=g.localToWorld(new THREE.Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)));
          c.start.set([v.x,v.y,v.z],i*3);
        }
        c.target=paperTargetVertices(camera,c.cw/c.ch,SEG);
        scene.attach(g);g.position.set(0,0,0);g.rotation.set(0,0,0);g.scale.setScalar(1);
        c.geo.setDrawRange(0,SEG*6);c.detached=true;onPaperRelease?.();
        flyTo(REVEAL,reduced ? .12 : PRINT_MOTION.lift);
      }
    }
    if(c.detached){
      const positions=c.geo.attributes.position;
      for(let i=0;i<positions.array.length;i++)positions.array[i]=lerp(c.start[i],c.target[i],timing.release);
      positions.needsUpdate=true;c.geo.computeVertexNormals();
    }
    if(c.leaving){
      const q=clamp((now-c.leaveAt)/(reduced ? .15 : .32));
      c.mats.forEach(material=>{material.opacity=1-q;});g.position.y=-q*.15;
      if(q>=1){g.parent?.remove(g);dispose(g);card=null;}
    }
  }

  // ---- screen drawing ----
  function sizeScreen() { const {screenWidth:w,screenHeight:h}=performanceProfile; if (screenCanvas.width !== w || screenCanvas.height !== h) { screenCanvas.width = w; screenCanvas.height = h; } }
  let lastScreenStamp=null,screenHadFlash=false;
  function drawScreen(now) {
    const stamp=screenStamp(S.source,S.frozen),flashing=S.flashAt>=0;
    if(!screenChanged(lastScreenStamp,stamp)&&!flashing&&!screenHadFlash)return;
    lastScreenStamp=stamp;screenHadFlash=flashing;
    const W = screenCanvas.width, H = screenCanvas.height;
    sctx.fillStyle = "#050507"; sctx.fillRect(0, 0, W, H);
    const src = S.source; if (src && src.width > 8) { sctx.save(); try { const r=containRect(src.width,src.height,W,H); sctx.imageSmoothingEnabled=true;sctx.imageSmoothingQuality="high";sctx.drawImage(src,r.dx,r.dy,r.dw,r.dh); } catch {} finally { sctx.restore(); } }
    if (S.frozen) { const f = S.frozen, r = containRect(f.naturalWidth, f.naturalHeight,W,H); sctx.save(); sctx.drawImage(f,r.dx,r.dy,r.dw,r.dh); sctx.restore(); }
    if (S.flashAt >= 0) { const q = (now - S.flashAt) / 0.28; if (q < 1) { sctx.fillStyle = `rgba(255,255,255,${0.95 * (1 - q) * (1 - q)})`; sctx.fillRect(0, 0, W, H); } else S.flashAt = -1; }
    screenTex.needsUpdate = true;
  }

  // ---- input ----
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), par = { x: 0, y: 0, tx: 0, ty: 0 };
  function hit(e) { const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); return ray.intersectObjects(hitMeshes, false).length > 0; }
  function delayHit(e){const r=canvas.getBoundingClientRect();ptr.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ptr,camera);return !!M&&ray.intersectObject(M.delaySelector.hit,false).length>0;}
  const onMove=e=>{const r=canvas.getBoundingClientRect();par.tx=((e.clientX-r.left)/r.width)*2-1;par.ty=((e.clientY-r.top)/r.height)*2-1;const keyHover=hit(e)&&S.btn==='ready',selectorHover=delayHit(e)&&S.btn!=='busy'&&!S.cd;if(M)M.hover=keyHover;canvas.style.cursor=keyHover||selectorHover?'pointer':'default';};
  // A short, deep press springs back while the countdown continues.
  const holdKey = () => { S.hold = true; S.holdSeen = false; clearTimeout(S.holdTimer); if (M) M.spring.target = PRESS; S.holdTimer = setTimeout(releaseKey, reduced ? 70 : 170); };
  const releaseKey = () => { S.hold = false; S.holdSeen = false; clearTimeout(S.holdTimer); if (M) M.spring.target = 0; };
  const onDown = e => { if(M&&delayHit(e)&&S.btn!=='busy'&&!S.cd){M.delayDown=true;M.delaySelector.setPressed(true);canvas.setPointerCapture?.(e.pointerId);return;} if (!M || !hit(e)) return; if (S.btn !== "ready") { if (S.btn === "disabled") M.shakeAt = clock.getElapsedTime(); return; } M.down = true; M.spring.target = PRESS; canvas.setPointerCapture?.(e.pointerId); };
  const onUp = e => { if(M?.delayDown){M.delayDown=false;M.delaySelector.setPressed(false);if(delayHit(e)&&S.btn!=='busy'&&!S.cd)onDelayChange?.(nextDelay(S.secs));return;} if (!M || !M.down) return; M.down = false; if (hit(e)) { holdKey(); onPress?.(); } else M.spring.target = 0; };
  const onLeave = () => { if (M) { M.delayDown=false; M.delaySelector.setPressed(false); M.hover = false; if (M.down) { M.down = false; if (!S.hold) M.spring.target = 0; } } par.tx = par.ty = 0; };
  canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("pointerup", onUp); canvas.addEventListener("pointerleave", onLeave); canvas.addEventListener("pointercancel", onLeave);

  // ---- loop ----
  const clock = new THREE.Clock();
  let raf = 0, last = 0, fc = 0, countdownMark = null;
  function frame() {
    raf = requestAnimationFrame(frame);
    const now = clock.getElapsedTime();
    if(S.paused||document.hidden || (performanceProfile.mobile && now-last<1/performanceProfile.fps-.002))return;
    const dt = Math.min(0.05, now - last); last = now;
    if(S.cd&&performance.now()>=S.cd.deadline)S.cd=null;
    const count=S.cd?Math.max(1,Math.ceil((S.cd.deadline-performance.now())/1000)):null;
    if(count!==countdownMark){countdownMark=count;onCountdown?.(count);}
    if (pose.cur) {
      const q = pose.to ? clamp((now - pose.t0) / pose.dur) : 1, e = q * q * q * (q * (q * 6 - 15) + 10); // smootherstep: gentle start and finish
      if (pose.to) { for (const k of ["visH", "cx", "cy", "az", "el"]) pose.cur[k] = lerp(pose.from[k], pose.to[k], e); if (q >= 1) pose.to = null; }
      applyPose(pose.cur);
    }
    const pk = 1 - Math.exp(-dt * 3.6); par.x += (par.tx - par.x) * pk; par.y += (par.ty - par.y) * pk;
    const amp = reduced ? 0 : 1;
    if(travel){
      const q=clamp((now-travel.start)/travel.duration);
      flight=stageAt(travel.from,travel.to,q);
      if(q>=1){const returned=travel.returning;travel=null;if(returned)onRest?.();}
    }
    const hover=flight.lift;
    rig.scale.setScalar(flight.scale);
    const floating=placement==="floating" ? floatingPose(now,reduced) : {lift:0,tilt:0};
    rig.position.set(0,flight.lift+floating.lift,flight.z);
    const afloat=placement==="floating"?1:clamp(flight.lift/.5);
    rig.rotation.set(flight.tilt + floating.tilt + par.y*.003*afloat*amp,-.16 + par.x*.008*afloat*amp,0);
    if (M) contact.scale.set(M.housW * (1.38 + hover * 0.2), 2.4 + hover * 0.4, 1);
    contact.material.opacity = (studioMode === "black" ? 0.65 : 0.9) - hover * 0.45;
    guideMaterial.opacity = (studioMode === "black" ? 0.38 : 0.26) + Math.sin(now * 0.3) * 0.025 * amp;
    scene.background.lerp(backgroundGoal, reduced ? 1 : 1 - Math.exp(-dt * 5));
    backdrop.update(dt, now, camera.aspect);
    if (M) {
      const sp = M.spring, tgt = sp.target + (sp.target === 0 && M.hover && !M.down && !S.hold ? 0.012 : 0);
      const k = sp.target < 0 ? 780 : 250, c = sp.target < 0 ? 44 : 22; // in: crisp; out: pops back with almost no rubber bounce
      for (let rem = dt; rem > 1e-6;) { const h = Math.min(rem, 1 / 240); sp.v += ((tgt - sp.x) * k - sp.v * c) * h; sp.x += sp.v * h; rem -= h; } // sub-stepped: stable at any frame rate
      M.key.position.z = M.keyRest + sp.x;
      const pressK = clamp(-sp.x / -PRESS); // 0 rest .. 1 fully pressed
      { const live = S.source && S.source.width > 8; M.glossMat.opacity += ((live ? 0 : 0.65) - M.glossMat.opacity) * (1 - Math.exp(-dt * 4)); } // glare eases off over a live picture
      M.capMat.color.copy(M.capBase).multiplyScalar(1 - 0.14 * pressK); M.sideMat.color.copy(M.sideBase).multiplyScalar(1 - 0.12 * pressK); // dips in the shade as it sinks
      M.kshadow.material.opacity = 0.4 + 0.12 * pressK; M.kshadow.scale.setScalar(1 - 0.05 * pressK); // tighter contact shadow as the key sinks
      rig.rotation.x -= pressK * 0.008 * amp * afloat;                                                                     // tiny kick through the cabinet
      const shk = now - M.shakeAt; M.key.position.x = shk < 0.4 ? Math.sin(shk * 46) * 0.035 * (1 - shk / 0.4) ** 2 : 0; // "can't press" wobble when disabled
      // A continuous light envelope drives the key, the thin rim, and real spill on the plum deck.
      const hoverGoal = M.hover && S.btn === "ready" ? 1 : 0;
      M.glowK += (hoverGoal - M.glowK) * (1 - Math.exp(-dt * 6));
      const countdown = S.cd ? clamp((now - S.cd.t0) / S.cd.sec) : 0;
      const flash = S.flashAt < 0 ? 0 : Math.max(0, 1 - (now - S.flashAt) / 0.28);
      const idleLevel = reduced ? 0.08 : 0.08 + 0.035 * (Math.sin(now * 1.6) * 0.5 + 0.5);
      const goal = S.cd ? 0.32 + 0.68 * countdown * countdown : S.btn === "disabled" ? 0.02 : idleLevel + 0.38 * M.glowK + 0.15 * pressK;
      M.lightLevel += (goal - M.lightLevel) * (1 - Math.exp(-dt * 5));
      M.capMat.emissiveIntensity = 0.015 + 0.09 * M.lightLevel;
      M.haloMat.opacity = 0.08 + 0.62 * M.lightLevel;
      M.buttonLight.intensity = 0.08 + M.lightLevel * 1.25;
      shutterLight.intensity = flash * 2.2;
      const readout=delayReadout({countdown:!!S.cd,seconds:S.cd?.sec||S.secs,elapsed:S.cd?now-S.cd.t0:0,printing:!!card&&!card.detached&&!card.hidden&&!card.leaving,printed:!!card&&card.detached&&!card.hidden&&!card.leaving});
      M.drawLabel(readout.label||S.label);M.delaySelector.update(S.secs,dt,reduced);
      if((fc&1)===0){neon.draw(now,readout);neonTexture.needsUpdate=true;}

    }
    fc++; drawScreen(now); // Upload only when the camera compositor produced a new frame.
    updateCard(now);
    renderer.render(scene, camera);
    diagnostics.update();
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    const physical=modelDrawingSize(w,h,window.devicePixelRatio||1,maxDrawingDimension);
    renderer.setSize(physical.width,physical.height,false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (M) { if (!pose.cur || (!pose.to && pose.mode !== "back")) pose.cur = { ...idlePose() }; }
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  build(ar); sizeScreen(); resize();
  pose.cur = { ...idlePose() }; applyPose(pose.cur);
  frame();

  return {
    setAspect(next) { if (Math.abs(next - ar) < 0.001) return; ar = next; S.right = "3:4"; build(ar); sizeScreen(); if (pose.mode === "idle") { pose.cur = { ...idlePose() }; pose.to = null; } },
    setScreenSource(c) { S.source = c; },
    setStudio(next) { setStudio(next); },
    setPlacement(value) { placement=validPlacement(value);podium.visible=placement==="podium";studioPattern.visible=placement==="floating";if(M&&pose.mode==="idle")goPose(idlePose(),.65); },

    setPattern(id) { neon.setPattern(id); },
    setStickers(on) { stickersVisible = on; if (M) M.decals.visible = on; },
    setView(next) { view = next; if (pose.mode === "idle") goPose(idlePose(), 0.8); },
    setButton(state, label) {
      S.btn = state; if (label) S.label = label; applyBtnState();
      if (S.hold) { if (S.label === "SMILE!") S.holdSeen = true; else if (S.holdSeen || state === "disabled") releaseKey(); } // interrupted captures also release the key
    },
    setStatus(left) { S.left = left; M?.drawBar(); },
    setSeconds(n) { S.secs = n; M?.drawPuck(); },
    startCountdown(sec) { S.cd = sec>0?{ t0: clock.getElapsedTime(), deadline:performance.now()+sec*1000, sec }:null; if(sec>0)flyTo(COUNTDOWN,.9); },
    setPaused(value){S.paused=value;},
    flash(enabled = true) { S.flashAt = enabled && !reduced ? clock.getElapsedTime() : -1; S.cd = null; },
    setFrozen(img) { S.frozen = img; },
    pressKey() { if (!M || S.btn !== "ready") return false; holdKey(); return true; },
    dollyBack() { pose.mode="back"; }, // cabinet stays with the paper until the rollers release it
    showPrint(src, delay = PRINT_MOTION.delay) { if (card) { card.group.parent?.remove(card.group); dispose(card.group); } card = makeCard(src); card.born = clock.getElapsedTime(); card.delay = reduced ? 0 : delay; },
    // where the floating print is on screen right now (css px) - the result card morphs out of exactly this
    getCardRect() {
      if (!card || card.hidden || !card.group.visible) return null;
      camera.updateMatrixWorld(); card.group.updateMatrixWorld(true);
      const r = canvas.getBoundingClientRect(), pos = card.geo.attributes.position, last = SEG * 2;
      const pt = i => { const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)); card.group.localToWorld(v); v.project(camera); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
      const tl = pt(0), tr = pt(1), bl = pt(last), br = pt(last + 1), d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      return { cx: (tl.x + tr.x + bl.x + br.x) / 4, cy: (tl.y + tr.y + bl.y + br.y) / 4, w: (d(tl, tr) + d(bl, br)) / 2, h: (d(tl, bl) + d(tr, br)) / 2, rot: Math.atan2(tr.y - tl.y, tr.x - tl.x) };
    },
    presentPhoto() { if(card) card.hidden=true;rig.visible=false;contact.visible=false; },
    hideCard() { if (card) card.hidden = true; }, // the html card has taken over
    reset() { rig.visible=true;contact.visible=true;S.cd=null;S.flashAt=-1;releaseKey();if(card){card.leaving=true;card.leaveAt=clock.getElapsedTime();}pose.mode='idle';flyTo(REST,1.2,true); },
    resize,
    destroy() {
      cancelAnimationFrame(raf); clearTimeout(S.holdTimer); ro.disconnect();
      canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointerleave", onLeave); canvas.removeEventListener("pointercancel", onLeave);
      diagnostics.destroy();
      dispose(scene); scene.background?.dispose?.(); environment.dispose?.(); scene.environment?.dispose(); pmrem.dispose(); screenTex.dispose(); neonTexture.dispose(); renderer.dispose();
    },
  };
}
