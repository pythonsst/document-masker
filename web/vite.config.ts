import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' so the static build works when opened from any path (offline).
export default defineConfig({
  plugins: [react()],
  base: './',
})
