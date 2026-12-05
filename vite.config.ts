import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages 주소가 https://jihn-ahn.github.io/stone-money/ 이므로 base를 저장소 이름으로 맞춘다.
export default defineConfig({
  base: '/stone-money/',
  plugins: [react(), tailwindcss()],
})
