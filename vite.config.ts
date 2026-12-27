import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const port = Number(process.env.LOCAL_API_PORT ?? 8767)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Проверьте LOCAL_API_PORT')
const proxy = { '/api': { target: 'http://127.0.0.1:' + port } }
export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: { 'import.meta.env.BANK_API': JSON.stringify(command === 'build' ? 'server' : '') },
  build: { rolldownOptions: { input: ['index.html', 'demo.html'] } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
}))
