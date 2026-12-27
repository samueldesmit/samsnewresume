import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import prerender from './prerender.js'

// https://vite.dev/config/
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        // Everything from src/prive goes to /prive/assets, behind the login.
        chunkFileNames: (chunk) =>
          chunk.facadeModuleId?.includes('/src/prive/') ? 'prive/assets/[name]-[hash].js' : 'assets/[name]-[hash].js',
        assetFileNames: (asset) =>
          asset.originalFileNames?.some((name) => name.includes('src/prive/'))
            ? 'prive/assets/[name]-[hash][extname]'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  plugins: [react(), prerender()],
})
