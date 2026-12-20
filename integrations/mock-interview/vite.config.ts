import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/mock-interview-room/',
  publicDir: false,
  css: { postcss: { plugins: [] } },
  build: { outDir: '../../public/mock-interview-room', emptyOutDir: true },
})
