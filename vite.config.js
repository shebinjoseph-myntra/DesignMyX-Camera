import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({mode})=>({ define: { __BUILD_REVISION__: JSON.stringify(process.env.GITHUB_SHA?.slice(0,7)||"local") }, base: mode === "pages" ? "/DesignMyX-Camera/" : "/", plugins: [react()], preview: { host: "127.0.0.1" }, server: { host: "127.0.0.1", proxy: { "/api": "http://127.0.0.1:8080", "/photos": "http://127.0.0.1:8080" } } }));
