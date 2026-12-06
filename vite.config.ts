import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 주소가 https://jihn-ahn.github.io/stone-money/ 이므로 base를 저장소 이름으로 맞춘다.
// VitePWA: 홈 화면 추가용 앱 정보(manifest)와 오프라인용 저장(service worker)을 만든다.
export default defineConfig({
  base: '/stone-money/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // 새 버전이 있으면 바로 바꾸지 않고 "새로고침" 안내를 띄운다
      includeAssets: ['icons/favicon-64.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: '조각돈 - 쪼개서 모으는 쉬운 가계부',
        short_name: '조각돈',
        description: '월급을 조각내서, 내 몫을 돌에 새겨요',
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#047857',
        background_color: '#f5f5f4',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
})
