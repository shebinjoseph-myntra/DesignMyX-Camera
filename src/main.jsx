import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./event.css";
import {currentView,STATIC_PREVIEW} from "./lib/deployment.js";
const route = currentView();
const Page = lazy(() => route === "moderate" ? STATIC_PREVIEW ? import("./StaticNotice.jsx") : import("./Moderation.jsx") : route === "wall" ? import("./EventWall.jsx") : import("./slotmachinev5/SlotMachineV5.jsx"));
createRoot(document.getElementById("root")).render(<Suspense fallback={<p style={{ padding: 24, color: "#fce2ee" }}>Loading your moment…</p>}><Page /></Suspense>);
