/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// versão mostrada nos Ajustes: data e hora da publicação (Fortaleza)
const builtAt = new Date().toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
let sha = ''
try { sha = execSync('git rev-parse --short HEAD').toString().trim() } catch { /* fora do git */ }

export default defineConfig({
  // publicado em https://felipebreis19.github.io/flashcards/
  base: '/flashcards/',
  define: { __APP_VERSION__: JSON.stringify(`${builtAt}${sha ? ' · ' + sha : ''}`) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'], maximumFileSizeToCacheInBytes: 5 * 1024 * 1024 },
      manifest: {
        name: 'Flashcards',
        short_name: 'Flashcards',
        lang: 'pt-BR',
        display: 'standalone',
        // o Chrome do Android pinta a barra de navegação de baixo só com esta cor (fica gravada na
        // instalação; não muda com o tema). Escura porque o app é usado no modo escuro.
        theme_color: '#17140F',
        background_color: '#17140F',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
  },
})
