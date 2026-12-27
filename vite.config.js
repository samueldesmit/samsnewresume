import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import prerender from './prerender.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), prerender()],
})
