export const WINDBATTLEGROUND_CACHE_NAME = 'windhub-windbattleground-v1';
export const WINDBATTLEGROUND_ENTRY_PATH = '/windbattleground/index.html';
export const WINDBATTLEGROUND_STANDALONE_URL = 'https://dautruongkhacnghiet.vercel.app/';

const KNOWN_STATIC_RELATIVE_ASSETS = [
  './assets/fonts/fonts.css',
  './assets/fonts/1_FONT_FX_Arial%20Black.ttf',
  './assets/fonts/3_Century%20Gothic.ttf',
  './assets/fonts/5_Century%20Gothic.ttf',
  './assets/fonts/824_Arial.ttf',
  './assets/manifest.json',
];

/**
 * Extracts same-origin `/windbattleground/...` asset paths referenced by
 * Đấu Trường Khắc Nghiệt (`index.html`) so WindHub can pre-warm Cache Storage
 * for offline play while keeping `WindBattleground` in its own dedicated Git repository.
 */
export function extractWindBattlegroundAssetUrls(
  html,
  baseHref = 'https://windhub.local/windbattleground/index.html',
) {
  if (typeof html !== 'string' || !html.trim()) return [];

  const base = new URL(baseHref);
  const discovered = new Set([WINDBATTLEGROUND_ENTRY_PATH]);

  const addCandidate = (raw) => {
    if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) return;
    try {
      const resolved = new URL(raw, base);
      if (resolved.origin !== base.origin) return;
      if (!resolved.pathname.startsWith('/windbattleground/')) return;
      discovered.add(`${resolved.pathname}${resolved.search}`);
    } catch {
      // Ignore malformed attribute values
    }
  };

  for (const rel of KNOWN_STATIC_RELATIVE_ASSETS) {
    addCandidate(rel);
  }

  const attrPattern = /<(?:script|link|img)\b[^>]*?\b(?:src|href)=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = attrPattern.exec(html)) !== null) {
    addCandidate(match[1]);
  }

  return [...discovered];
}

export function extractManifestAssetUrls(
  manifestJson,
  baseHref = 'https://windhub.local/windbattleground/index.html',
) {
  if (!manifestJson || typeof manifestJson !== 'object') return [];
  const base = new URL(baseHref);
  const urls = new Set();

  const pushUrl = (raw) => {
    if (typeof raw !== 'string' || !raw || raw.startsWith('data:')) return;
    try {
      const resolved = new URL(raw.startsWith('./') ? raw : `./${raw}`, base);
      if (resolved.origin === base.origin && resolved.pathname.startsWith('/windbattleground/')) {
        urls.add(`${resolved.pathname}${resolved.search}`);
      }
    } catch {
      // Ignore malformed manifest URLs
    }
  };

  for (const sh of Object.values(manifestJson.sheets || {})) {
    pushUrl(sh?.url);
  }
  for (const ish of manifestJson.introAnim?.sheets || []) {
    pushUrl(ish?.url);
  }
  for (const ui of Object.values(manifestJson.uiSingles || {})) {
    pushUrl(ui?.url);
  }
  for (const layerGroup of Object.values(manifestJson.mapLayers || {})) {
    for (const u of Object.values(layerGroup?.urls || {})) {
      pushUrl(u);
    }
  }
  for (const snd of Object.values(manifestJson.sounds || {})) {
    pushUrl(snd?.url);
  }

  return [...urls];
}

export function isGenuineWindBattlegroundHtml(html) {
  return typeof html === 'string' && html.includes('id="game-wrapper"');
}

export async function hasWindBattlegroundOfflineCache() {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const dedicated = await window.caches.open(WINDBATTLEGROUND_CACHE_NAME);
    const hit = await dedicated.match(WINDBATTLEGROUND_ENTRY_PATH, { ignoreSearch: true });
    if (hit) return true;
    const anyHit = await window.caches.match(WINDBATTLEGROUND_ENTRY_PATH, { ignoreSearch: true });
    return Boolean(anyHit);
  } catch {
    return false;
  }
}

let inflightSyncPromise = null;

export function syncWindBattlegroundOfflineCache({ includeFullAssets = false } = {}) {
  if (typeof window === 'undefined' || !('caches' in window) || typeof fetch !== 'function') {
    return Promise.resolve({ ok: false, cached: false });
  }
  if (!navigator.onLine) {
    return hasWindBattlegroundOfflineCache().then((cached) => ({ ok: false, cached }));
  }
  if (inflightSyncPromise) return inflightSyncPromise;

  inflightSyncPromise = (async () => {
    try {
      const entryRes = await fetch(WINDBATTLEGROUND_ENTRY_PATH, { cache: 'no-cache' });
      if (!entryRes.ok) {
        return { ok: false, cached: await hasWindBattlegroundOfflineCache() };
      }

      const html = await entryRes.clone().text();
      if (!isGenuineWindBattlegroundHtml(html)) {
        return { ok: false, cached: await hasWindBattlegroundOfflineCache() };
      }

      const cache = await window.caches.open(WINDBATTLEGROUND_CACHE_NAME);
      await cache.put(WINDBATTLEGROUND_ENTRY_PATH, entryRes);

      const baseHref = new URL(WINDBATTLEGROUND_ENTRY_PATH, window.location.origin).toString();
      const coreUrls = extractWindBattlegroundAssetUrls(html, baseHref).filter(
        (u) => u !== WINDBATTLEGROUND_ENTRY_PATH,
      );

      let manifestObj = null;
      await Promise.allSettled(
        coreUrls.map(async (assetUrl) => {
          const isHashed = /\/windbattleground\/assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|mjs|css)$/i.test(
            assetUrl,
          );
          if (isHashed) {
            const existing = await cache.match(assetUrl, { ignoreSearch: true });
            if (existing) return;
          }
          const res = await fetch(assetUrl);
          if (res.ok) {
            if (assetUrl.endsWith('/manifest.json')) {
              manifestObj = await res.clone().json().catch(() => null);
            }
            await cache.put(assetUrl, res);
          }
        }),
      );

      if (includeFullAssets && manifestObj) {
        const extraUrls = extractManifestAssetUrls(manifestObj, baseHref);
        const batchSize = 8;
        for (let i = 0; i < extraUrls.length; i += batchSize) {
          if (!navigator.onLine) break;
          const batch = extraUrls.slice(i, i + batchSize);
          await Promise.allSettled(
            batch.map(async (assetUrl) => {
              const existing =
                (await cache.match(assetUrl)) ||
                (await cache.match(assetUrl, { ignoreSearch: true }));
              if (existing) return;
              const res = await fetch(assetUrl);
              if (res.ok) {
                await cache.put(assetUrl, res);
              }
            }),
          );
        }
      }

      return { ok: true, cached: true };
    } catch {
      return { ok: false, cached: await hasWindBattlegroundOfflineCache() };
    } finally {
      inflightSyncPromise = null;
    }
  })();

  return inflightSyncPromise;
}
