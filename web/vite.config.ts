import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import vueDevTools from "vite-plugin-vue-devtools";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import type { Plugin } from "vite";
import { appleSplashScreenSizes, type AppleDeviceSize } from "@vite-pwa/assets-generator/config";
import sharp from "sharp";
import { dumbbellStill, dumbbellSvg } from "./src/utils/dumbbellShape";

/** The splash's backgrounds, as in index.html */
const SPLASH_BACKGROUND = { light: "#ffffff", dark: "#0a0a0a" } as const;
/** The dumbbell's size on the splash, in CSS pixels */
const SPLASH_SIZE = 120;

/** Every iPhone and iPad screen once, upright, since the app only is */
const launchScreens = [
  ...new Map(
    (Object.values(appleSplashScreenSizes) as AppleDeviceSize[]).map((size) => [`${size.width}x${size.height}@${size.scaleFactor}`, size]),
  ).values(),
].flatMap((size) =>
  (["light", "dark"] as const).map((theme) => ({
    ...size,
    theme,
    file: `splash/launch-${theme}-${size.width}x${size.height}.png`,
  })),
);

/**
 * The splash: the dumbbell loader drawn into index.html, so it shows and
 * sweeps before any JavaScript has loaded. Vue replaces it when it mounts.
 *
 * A web app on an iPhone's home screen shows a launch image before the page
 * paints at all, so the build also draws the splash's first frame as one,
 * for every screen size, in light and dark.
 */
function splash(): Plugin {
  let building = false;
  return {
    name: "plonkout-splash",
    configResolved(config) {
      building = config.command === "build";
    },
    transformIndexHtml(html) {
      const css = readFileSync(fileURLToPath(new URL("./src/assets/css/loader.css", import.meta.url)), "utf8");
      const links = building
        ? launchScreens
            .map(
              (screen) =>
                `<link rel="apple-touch-startup-image" href="/${screen.file}" media="screen and ` +
                `(device-width: ${screen.width / screen.scaleFactor}px) and (device-height: ${screen.height / screen.scaleFactor}px) and ` +
                `(-webkit-device-pixel-ratio: ${screen.scaleFactor}) and (orientation: portrait) and ` +
                `(prefers-color-scheme: ${screen.theme})">`,
            )
            .join("\n    ")
        : "";
      return html
        .replace("<!-- splash-style -->", `<style>${css}</style>`)
        .replace("<!-- splash -->", dumbbellSvg(SPLASH_SIZE))
        .replace("<!-- launch-screens -->", links);
    },
    async generateBundle() {
      if (!building) return;
      await Promise.all(
        launchScreens.map(async (screen) => {
          const size = SPLASH_SIZE * screen.scaleFactor;
          const source = await sharp(Buffer.from(dumbbellStill(size))).png().toBuffer();
          const png = await sharp({
            create: { width: screen.width, height: screen.height, channels: 3, background: SPLASH_BACKGROUND[screen.theme] },
          })
            .composite([{ input: source, gravity: "center" }])
            .png({ compressionLevel: 9 })
            .toBuffer();
          this.emitFile({ type: "asset", fileName: screen.file, source: png });
        }),
      );
    },
  };
}

export default defineConfig({
  plugins: [
    splash(),
    vue(),
    vueDevTools(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "favicon.svg", "dumbbell.svg"],
      manifest: {
        name: "Plonkout",
        short_name: "Plonkout",
        description: "Workout logger",
        theme_color: "#8B5CF6",
        background_color: "#ffffff",
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: "dumbbell.svg",
            sizes: "192x192",
            type: "image/svg+xml",
          },
          {
            src: "dumbbell.svg",
            sizes: "512x512",
            type: "image/svg+xml",
          },
          {
            src: "dumbbell.svg",
            sizes: "512x512",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg}"],
        // iOS reads the launch images when the app is added to the home screen
        globIgnores: ["splash/**"],
        // Server routes (/api, /oauth, /.well-known, /mcp) must never be answered by the service worker.
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // <== 365 days
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    // 5173 belongs to another project, and a busy port fails rather than drifts
    port: 5180,
    strictPort: true,
    // The Go server answers everything that is not the SPA.
    proxy: Object.fromEntries(
      ["/api", "/oauth", "/.well-known", "/mcp"].map((path) => [
        path,
        { target: "http://127.0.0.1:8090", changeOrigin: false },
      ]),
    ),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/tests/setup.ts"],
  },
});
