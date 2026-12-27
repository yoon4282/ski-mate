import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // 상대 경로 빌드: GitHub Pages(/저장소이름/)와 Netlify(/) 모두 설정 변경 없이 동작
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false, // public/manifest.json 을 직접 사용
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json}'],
        // ?room=1234 로 열어도 오프라인 캐시된 index.html 을 사용
        ignoreURLParametersMatching: [/^room$/],
        navigateFallbackDenylist: [/\.apk$/], // 앱 내려받기는 가로채지 않는다
        runtimeCaching: [
          {
            // 한 번 본 지도 타일을 저장해 슬로프에서 신호가 약할 때도 표시
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
})
