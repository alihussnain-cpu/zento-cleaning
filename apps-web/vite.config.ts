import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'

function compressPreviewAssets(): Plugin {
  const compressed = new Map<string, Promise<Buffer>>()
  const compress = promisify(gzip)
  return {
    name: 'zento-preview-compression',
    configurePreviewServer(server) {
      const directory = resolve(server.config.root, server.config.build.outDir)
      server.middlewares.use((request, response, next) => {
        const path = (request.url || '').split('?')[0]
        if (request.method !== 'GET' || !/^\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(path) ||
            !/\bgzip\b/.test(request.headers['accept-encoding'] || '')) return next()
        let data = compressed.get(path)
        if (!data) {
          data = readFile(resolve(directory, path.slice(1))).then(bytes => compress(bytes))
          if (compressed.size >= 24) compressed.clear()
          compressed.set(path, data)
        }
        void data.then(body => {
          response.writeHead(200, {
            'Content-Type': path.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
            'Content-Encoding': 'gzip',
            'Content-Length': body.length,
            'Cache-Control': 'public, max-age=31536000, immutable',
            Vary: 'Accept-Encoding',
          })
          response.end(body)
        }).catch(() => {
          compressed.delete(path)
          next()
        })
      })
    },
  }
}

const proxy = { '/api': 'http://127.0.0.1:3000' }
export default defineConfig({
  plugins: [react(), compressPreviewAssets()],
  server: { proxy, strictPort: true },
  preview: { proxy, strictPort: true },
})
