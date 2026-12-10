import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const WINDTANK_REMOTE_ORIGIN =
  globalThis.process?.env?.VITE_WINDTANK_ORIGIN || 'https://windtank-trouble.vercel.app';
const WINDBATTLEGROUND_REMOTE_ORIGIN =
  globalThis.process?.env?.VITE_WINDBATTLEGROUND_ORIGIN || 'https://dautruongkhacnghiet.vercel.app';

const gameProxyConfig = {
  '/windtank': {
    target: WINDTANK_REMOTE_ORIGIN,
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/windtank/, '') || '/',
  },
  '/windbattleground': {
    target: WINDBATTLEGROUND_REMOTE_ORIGIN,
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/windbattleground/, '') || '/',
  },
};

function offlineAppPlugin() {
  return {
    name: 'windhub-offline-app',
    apply: 'build',
    generateBundle(_options, bundle) {
      const appAssets = Object.keys(bundle)
        .filter((fileName) => fileName !== 'sw.js' && !fileName.endsWith('.map'))
        .map((fileName) => `/${fileName}`);
      const precacheUrls = [...new Set([
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/windhub.png',
        '/windhub-192.png',
        '/windhub-512.png',
        '/windhub-logo.svg',
        '/games/windtank-cover.jpg',
        '/games/windbattleground-cover.jpg',
        '/games/tai-xiu-cover.jpg',
        '/games/bau-cua-cover.jpg',
        ...appAssets,
      ])];

      const workerSource = [
        'const CACHE_NAME = "windhub-shell-v12";',
        'const WINDTANK_CACHE = "windhub-windtank-v1";',
        'const WINDBATTLEGROUND_CACHE = "windhub-windbattleground-v1";',
        `const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};`,
        'self.addEventListener("install", (event) => {',
        '  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()));',
        '});',
        'self.addEventListener("activate", (event) => {',
        '  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => (key.startsWith("windhub-shell-") && key !== CACHE_NAME) || (key.startsWith("windhub-windtank-") && key !== WINDTANK_CACHE) || (key.startsWith("windhub-windbattleground-") && key !== WINDBATTLEGROUND_CACHE)).map((key) => caches.delete(key)))).then(() => self.clients.claim()));',
        '});',
        'self.addEventListener("fetch", (event) => {',
        '  const request = event.request;',
        '  const url = new URL(request.url);',
        '  if (request.method !== "GET" || url.origin !== self.location.origin) return;',
        '  const isWindTankReq = url.pathname === "/windtank" || url.pathname.startsWith("/windtank/");',
        '  const isWindBattlegroundReq = url.pathname === "/windbattleground" || url.pathname.startsWith("/windbattleground/");',
        '  if (isWindTankReq || isWindBattlegroundReq) {',
        '    const prefix = isWindTankReq ? "/windtank" : "/windbattleground";',
        '    const cacheKey = isWindTankReq ? WINDTANK_CACHE : WINDBATTLEGROUND_CACHE;',
        '    const indexKey = prefix + "/index.html";',
        '    const isGameEntry = request.mode === "navigate" || url.pathname === prefix || url.pathname === prefix + "/" || url.pathname.endsWith("/index.html");',
        '    if (isGameEntry) {',
        '      event.respondWith((async () => {',
        '        const cache = await caches.open(cacheKey);',
        '        try {',
        '          const response = await fetch(request);',
        '          if (response.ok) await cache.put(indexKey, response.clone());',
        '          return response;',
        '        } catch {',
        '          return (await cache.match(request, { ignoreSearch: true })) || (await cache.match(indexKey)) || (await caches.match(indexKey, { ignoreSearch: true }));',
        '        }',
        '      })());',
        '      return;',
        '    }',
        '    const isImmutableAsset = /\\/assets\\/.+-[A-Za-z0-9_-]{6,}\\.(?:js|mjs|css)$/i.test(url.pathname) || url.searchParams.has("v");',
        '    event.respondWith((async () => {',
        '      const cache = await caches.open(cacheKey);',
        '      if (isImmutableAsset) {',
        '        const cached = await cache.match(request) || await cache.match(request, { ignoreSearch: true });',
        '        if (cached) return cached;',
        '      }',
        '      try {',
        '        const response = await fetch(request);',
        '        if (response.ok) await cache.put(request, response.clone());',
        '        return response;',
        '      } catch {',
        '        return (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true })) || (await caches.match(request, { ignoreSearch: true }));',
        '      }',
        '    })());',
        '    return;',
        '  }',
        '  if (request.mode === "navigate") {',
        '    event.respondWith(fetch(request).then((response) => {',
        '      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", response.clone()));',
        '      return response;',
        '    }).catch(async () => (await caches.match("/index.html")) || (await caches.match("/"))));',
        '    return;',
        '  }',
        '  const isAppAsset = url.pathname.includes("/assets/") || /\\.(?:js|css|wasm|svg|png|jpe?g|webmanifest|ico|woff2?)$/i.test(url.pathname);',
        '  if (!isAppAsset) return;',
        '  event.respondWith((async () => {',
        '    const cache = await caches.open(CACHE_NAME);',
        '    const cached = await cache.match(request);',
        '    if (cached) return cached;',
        '    const response = await fetch(request);',
        '    if (response.ok) await cache.put(request, response.clone());',
        '    return response;',
        '  })());',
        '});',
      ].join('\n');

      this.emitFile({ type: 'asset', fileName: 'sw.js', source: workerSource });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  cacheDir: './.vite_cache',
  plugins: [
    react(),
    tailwindcss(),
    offlineAppPlugin(),
  ],
  server: {
    proxy: gameProxyConfig,
  },
  preview: {
    proxy: gameProxyConfig,
  },
  resolve: {
    alias: {
      '@': '/src'
    }
  }
})