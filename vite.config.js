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

function buildGameFetchHandlerLines() {
  return [
    'async function matchGameAsset(cache, request, url) {',
    '  return (',
    '    (await cache.match(request, { ignoreVary: true })) ||',
    '    (await cache.match(url.pathname + url.search, { ignoreVary: true })) ||',
    '    (await cache.match(url.pathname, { ignoreSearch: true, ignoreVary: true })) ||',
    '    (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ||',
    '    (await caches.match(request, { ignoreSearch: true, ignoreVary: true }))',
    '  );',
    '}',
    'async function safeCachePut(cache, key, response) {',
    '  if (!response || !response.ok || response.status !== 200) return;',
    '  try {',
    '    await cache.put(key, response.clone());',
    '  } catch {}',
    '}',
  ];
}

function buildGameFetchInterceptLines() {
  return [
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
    '          await safeCachePut(cache, indexKey, response);',
    '          return response;',
    '        } catch {',
    '          const fallback = (await cache.match(indexKey, { ignoreVary: true })) || (await matchGameAsset(cache, request, url));',
    '          if (fallback) return fallback;',
    '          throw new Error("Offline game entry unavailable");',
    '        }',
    '      })());',
    '      return;',
    '    }',
    '    const isImmutableAsset = /\\/assets\\/.+-[A-Za-z0-9_-]{6,}\\.(?:js|mjs|css)$/i.test(url.pathname) || url.searchParams.has("v");',
    '    event.respondWith((async () => {',
    '      const cache = await caches.open(cacheKey);',
    '      if (isImmutableAsset) {',
    '        const cached = await matchGameAsset(cache, request, url);',
    '        if (cached) return cached;',
    '      }',
    '      try {',
    '        const response = await fetch(request);',
    '        await safeCachePut(cache, url.pathname + url.search, response);',
    '        return response;',
    '      } catch (err) {',
    '        const cached = await matchGameAsset(cache, request, url);',
    '        if (cached) return cached;',
    '        throw err;',
    '      }',
    '    })());',
    '    return;',
    '  }',
  ];
}

function buildWebPushEventLines() {
  return [
    'self.addEventListener("push", (event) => {',
    '  let payload = { title: "WindHub vừa có bản cập nhật mới!", body: "Mở WindHub để trải nghiệm ngay.", url: "/", icon: "/windhub-192.png", badge: "/windhub-192.png", tag: "windhub-update" };',
    '  if (event.data) {',
    '    try {',
    '      const parsed = event.data.json();',
    '      if (parsed && typeof parsed === "object") payload = { ...payload, ...parsed };',
    '    } catch {',
    '      const text = event.data.text();',
    '      if (text) payload.body = text;',
    '    }',
    '  }',
    '  event.waitUntil(',
    '    self.registration.showNotification(payload.title || "WindHub", {',
    '      body: payload.body || "",',
    '      icon: payload.icon || "/windhub-192.png",',
    '      badge: payload.badge || "/windhub-192.png",',
    '      tag: payload.tag || "windhub-update",',
    '      renotify: true,',
    '      data: { url: payload.url || "/" },',
    '    })',
    '  );',
    '});',
    'self.addEventListener("notificationclick", (event) => {',
    '  event.notification.close();',
    '  const rawUrl = (event.notification && event.notification.data && event.notification.data.url) || "/";',
    '  const targetUrl = new URL(rawUrl, self.location.origin).href;',
    '  event.waitUntil(',
    '    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {',
    '      for (const client of clientList) {',
    '        if (client.url.startsWith(self.location.origin) && "focus" in client) {',
    '          if ("navigate" in client) { try { client.navigate(targetUrl); } catch {} }',
    '          return client.focus();',
    '        }',
    '      }',
    '      return self.clients.openWindow(targetUrl);',
    '    })',
    '  );',
    '});',
  ];
}

function offlineAppPlugin() {
  return {
    name: 'windhub-offline-app',
    configureServer(server) {
      // Dev-safe Service Worker on localhost:5173: ONLY intercepts /windtank/* and /windbattleground/*
      // for 100% offline game testing without touching Vite HMR, /src/*, or Rust WASM hot reload!
      server.middlewares.use((req, res, next) => {
        const reqPath = (req.url || '').split('?')[0];
        if (reqPath !== '/sw.js') {
          next();
          return;
        }
        const devSwSource = [
          'const WINDTANK_CACHE = "windhub-windtank-v1";',
          'const WINDBATTLEGROUND_CACHE = "windhub-windbattleground-v1";',
          ...buildGameFetchHandlerLines(),
          'self.addEventListener("install", () => { self.skipWaiting(); });',
          'self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });',
          'self.addEventListener("fetch", (event) => {',
          '  const request = event.request;',
          '  const url = new URL(request.url);',
          '  if (request.method !== "GET" || url.origin !== self.location.origin) return;',
          ...buildGameFetchInterceptLines(),
          '});',
          ...buildWebPushEventLines(),
        ].join('\n');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(devSwSource);
      });
    },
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
        '/guides/telegram-step-1.png',
        '/guides/telegram-step-2.png',
        '/guides/telegram-step-3.png',
        ...appAssets,
      ])];

      const workerSource = [
        'const CACHE_NAME = "windhub-shell-v13";',
        'const WINDTANK_CACHE = "windhub-windtank-v1";',
        'const WINDBATTLEGROUND_CACHE = "windhub-windbattleground-v1";',
        `const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};`,
        ...buildGameFetchHandlerLines(),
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
        ...buildGameFetchInterceptLines(),
        '  if (request.mode === "navigate") {',
        '    event.respondWith(fetch(request).then((response) => {',
        '      if (response.ok && response.status === 200) caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", response.clone()).catch(() => {}));',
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
        '    if (response.ok && response.status === 200) await cache.put(request, response.clone()).catch(() => {});',
        '    return response;',
        '  })());',
        '});',
        ...buildWebPushEventLines(),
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
