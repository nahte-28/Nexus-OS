/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Publishes the public Supabase settings as /nexus-config.json, so the Android companion only
 * needs the NEXUS web address to connect. Both values are public by design (row-level security
 * protects the data); they are already part of the JavaScript bundle.
 */
function companionConfig(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    name: 'nexus-companion-config',
    apply: 'build',
    generateBundle() {
      const clean = (v?: string) => v?.trim().replace(/^["']|["']$/g, '').trim()
      const supabaseUrl = clean(env.VITE_SUPABASE_URL)?.replace(/\/+$/, '').replace(/\/(rest|auth)\/v1$/, '')
      const anonKey = clean(env.VITE_SUPABASE_ANON_KEY)
      if (!supabaseUrl || !anonKey) return
      this.emitFile({
        type: 'asset',
        fileName: 'nexus-config.json',
        source: JSON.stringify({ supabaseUrl, anonKey }),
      })
    },
  }
}

/**
 * `vite preview` sends the same headers as Vercel (vercel.json), so the Playwright smoke test runs
 * under the real content policy and catches anything it would block.
 */
function vercelHeaders(): Plugin {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  // The sources only use plain paths and regex groups, so they read as regular expressions.
  const rules = config.headers.map((r) => ({ match: new RegExp(`^${r.source}$`), headers: r.headers }))
  return {
    name: 'nexus-vercel-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0]
        for (const rule of rules) if (rule.match.test(path)) for (const h of rule.headers) res.setHeader(h.key, h.value)
        next()
      })
    },
  }
}

// Read from package.json so About and Developer follow every version bump.
const appVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version

export default defineConfig(({ mode }) => ({
  define: {
    // Shown in the Account app so a deployment can be identified when checking setup.
    __BUILD_COMMIT__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? 'lokaal').slice(0, 7)),
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [
    companionConfig(mode),
    vercelHeaders(),
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits for "Bijwerken" in the popup (shell/UpdatePrompt.tsx).
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'NEXUS OS',
        short_name: 'NEXUS',
        description: 'Een modulair, persoonlijk ecosysteem voor web, Windows, Android en smartwatch.',
        lang: 'nl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0c1310',
        theme_color: '#0c1310',
        // Snelle notitie: long-press the app icon, or share text from another app to NEXUS.
        shortcuts: [
          { name: 'Snelle notitie', short_name: 'Notitie', url: '/snel', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Spraaknotitie', short_name: 'Inspreken', url: '/snel?spraak=1', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
        ],
        share_target: { action: '/snel', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        // The download page is its own page, also for people without NEXUS.
        navigateFallbackDenylist: [/^\/download/],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // "Hey NEXUS" (ai/wake.ts) loads its speech worker only when it is switched on.
        globIgnores: ['**/vosk.worker*.js'],
        // Shows web-push notifications, also when NEXUS is closed (see public/push-sw.js).
        importScripts: ['push-sw.js'],
        // The very first install takes over the open page at once, so it works offline right away.
        clientsClaim: true,
      },
    }),
  ],
  build: {
    // browser.html: the toolbar of the NEXUS Browser window; overlay.html: the small window on top of
    // other windows, both in the Windows app.
    rollupOptions: { input: { main: 'index.html', browser: 'browser.html', overlay: 'overlay.html' } },
  },
  test: {
    environment: 'jsdom',
    // api/*.ts load core from api/_core.js, a bundle made by `npm run build`; tests use the source.
    alias: [{ find: /^\.\/_core\.js$/, replacement: fileURLToPath(new URL('../../packages/core/src/server.ts', import.meta.url)) }],
    setupFiles: ['src/test-setup.ts'],
  },
}))
