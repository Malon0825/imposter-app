// Dev only: serves mockup-3d.html on its own port with its own dependency
// cache, so it never disturbs a dev server already running on 1428.
import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";
export default mergeConfig(
  base,
  defineConfig({
    cacheDir: "node_modules/.vite-mockup",
    server: { port: 1430, strictPort: true },
  }),
);
