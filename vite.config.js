import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const spaFallbackPlugin = () => ({
  name: 'spa-fallback-plugin',
  closeBundle() {
    try {
      const indexPath = path.resolve(__dirname, 'dist/index.html')
      const fallbackPath = path.resolve(__dirname, 'dist/404.html')
      if (fs.existsSync(indexPath)) {
        fs.copyFileSync(indexPath, fallbackPath)
      }
    } catch (e) {
      console.error('Failed to copy 404.html:', e)
    }
  }
})

// Шрифты Excalidraw (Veyvo №945): CSP пускает шрифты только со своего домена, CDN Excalidraw закрыт.
// Сборка копирует их в dist/excalidraw-assets/fonts, dev отдаёт прямо из node_modules (в git их нет).
const EXCALIDRAW_FONTS = path.resolve(__dirname, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts')
const FONT_PREFIX = '/excalidraw-assets/fonts/'
const excalidrawFontsPlugin = () => ({
  name: 'excalidraw-fonts',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = (req.url || '').split('?')[0]
      if (!url.startsWith(FONT_PREFIX)) return next()
      const file = path.resolve(EXCALIDRAW_FONTS, decodeURIComponent(url.slice(FONT_PREFIX.length)))
      if (!file.startsWith(EXCALIDRAW_FONTS + path.sep) || !fs.existsSync(file)) return next()
      res.setHeader('Content-Type', file.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream')
      fs.createReadStream(file).pipe(res)
    })
  },
  closeBundle() {
    const out = path.resolve(__dirname, 'dist/excalidraw-assets/fonts')
    if (!fs.existsSync(path.resolve(__dirname, 'dist'))) return
    fs.cpSync(EXCALIDRAW_FONTS, out, { recursive: true })
  }
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), spaFallbackPlugin(), excalidrawFontsPlugin()],
  test: {
    include: ['src/**/*.test.{js,jsx}'],
  },
  server: {
    // Only this computer by default. For a phone on the same Wi-Fi run `npm run dev -- --host` temporarily.
    host: 'localhost',
    port: 3000,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-quill-new') || id.includes('node_modules/dompurify')) return 'vendor-quill';
          if (id.includes('node_modules/recharts')) return 'vendor-charts';
          if (id.includes('node_modules/firebase')) return 'vendor-firebase';
          if (id.includes('node_modules/@dnd-kit')) return 'vendor-dnd';
        }
      }
    }
  }
})
