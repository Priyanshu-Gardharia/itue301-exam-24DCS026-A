import fs from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const hasFrontendEnv = fs.existsSync(new URL('./.env', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  envDir: hasFrontendEnv ? '.' : '..',
})
