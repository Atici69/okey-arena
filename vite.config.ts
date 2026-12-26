import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const config = {
  plugins: [react()],
  server: { host: '0.0.0.0' },
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', 'server/**'],
  },
}

export default defineConfig(config)
