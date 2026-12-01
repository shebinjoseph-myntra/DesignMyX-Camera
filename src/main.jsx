import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./event.css";
const route = location.pathname.replace(/\/$/, "");
const Page = lazy(() => route === "/moderate" ? import("./Moderation.jsx") : route === "/wall" ? import("./EventWall.jsx") : import("./slotmachinev5/SlotMachineV5.jsx"));
createRoot(document.getElementById("root")).render(<Suspense fallback={<p style={{ padding: 24, color: "#fce2ee" }}>Loading your moment…</p>}><Page /></Suspense>);
