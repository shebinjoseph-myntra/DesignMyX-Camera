import { useEffect, useRef } from "react";
import { createBooth } from "../engine/boothEngine.js";

/** The AR camera (3D ribbons, person cut-out, face naming) from the current booth, used as the machine's screen. */
export default function ARStage({ ui, onReady }) {
  const refs = {
    stage: useRef(), video: useRef(), scene: useRef(), overlay: useRef(), ribbonCanvas: useRef(),
    nameEditor: useRef(), nameInput: useRef(), count: useRef(), countNum: useRef(), flash: useRef(), cap: useRef(),
  };
  const uiRef = useRef(ui); uiRef.current = ui;

  useEffect(() => {
    const els = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.current]));
    const proxy = new Proxy({}, { get: (_, k) => (...a) => uiRef.current[k]?.(...a) });
    const api = createBooth(els, proxy);
    onReady(api);
    return () => { api.destroy(); onReady(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="spb-stage" ref={refs.stage} data-cam="off">
      <video ref={refs.video} id="video" playsInline muted />
      <canvas ref={refs.scene} id="scene" />
      <div id="overlay" ref={refs.overlay} />
      <canvas ref={refs.ribbonCanvas} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 0, pointerEvents: "none" }} />
      <div id="nameEditor" ref={refs.nameEditor}>
        <input ref={refs.nameInput} type="text" placeholder="Type name, Enter" maxLength={28} autoComplete="off" />
      </div>
      <div className="count" ref={refs.count}><div className="num" ref={refs.countNum}>3</div></div>
      <div className="flash" ref={refs.flash} />
      <canvas ref={refs.cap} style={{ display: "none" }} />
    </div>
  );
}
