import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// "npm run build"      -> dist/      (sunucuya yüklemek için)
// "npm run build:tek"  -> dist-tek/  (tek dosya: WhatsApp / e-posta ile göndermek için)
export default defineConfig(({ mode }) => ({
  base: "./",
  publicDir: mode === "tek" ? false : "public", // tek dosya kare dizisi taşıyamaz: orada açılış sahnesi yok, sabit el görünür
  plugins: [react(), ...(mode === "tek" ? [viteSingleFile()] : [])],
  build: mode === "tek" ? { outDir: "dist-tek", assetsInlineLimit: 100_000_000 } : { outDir: "dist" },
}));
