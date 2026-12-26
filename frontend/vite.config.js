import process from 'node:process';
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
        // rewrite 제거 - /api 경로 그대로 유지
      },
      "/ws-chat": {
        target: "http://localhost:8080",
        changeOrigin: true,
        ws: true,
      },
      "/oauth2": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
      "/login": {
        target: "http://localhost:8080",
        changeOrigin: true,
        // 브라우저가 /login 페이지를 열 때는 React 화면을, API 호출은 백엔드로
        bypass: (req) => (req.headers.accept?.includes('html') ? '/index.html' : undefined),
      },
      "/logout": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
      "/display": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
      "/download": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
      "/upload": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
      // /admin, /freeboard, /user는 프론트엔드 라우팅이므로 프록시하지 않음 (API는 /api/** 사용)
    },
  },
  define: {
    // sockjs-client 호환용. window 대신 globalThis → Web Worker(장기 AI)에서도 동작
    global: 'globalThis',
  },
  build: {
    // 작은 글꼴 파일(라틴 확장 등 4KB 미만)을 CSS 안에 base64 로 넣지 않는다 — 첫 화면 CSS 가 100KB 넘게 불어났었음.
    // 글꼴은 unicode-range 로 필요한 것만 따로 받는 편이 빠르다
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
  },
  // ✅ 프로덕션 빌드 시 console 및 debugger 자동 제거
  esbuild: {
    drop: process.env.NODE_ENV === 'production' ? ['console', 'debugger'] : [],
  },
});
