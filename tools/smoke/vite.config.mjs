// Render smoke test, outside Electron: the renderer with a fake window.api (entry.ts) and Monaco stubbed.
// npx vite --config tools/smoke/vite.config.mjs   then open http://localhost:5199/tools/smoke/index.html
import { resolve } from 'path'
import react from '@vitejs/plugin-react'
export default {
  root: resolve(import.meta.dirname, '../..'),
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^monaco-editor\/editor\/editor\.worker\?worker$/,
        replacement: resolve(import.meta.dirname, 'worker-stub.ts')
      },
      { find: /^monaco-editor$/, replacement: resolve(import.meta.dirname, 'monaco-stub.ts') }
    ]
  },
  server: { port: 5199, strictPort: true }
}
