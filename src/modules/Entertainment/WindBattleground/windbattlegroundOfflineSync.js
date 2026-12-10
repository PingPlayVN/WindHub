export const WINDBATTLEGROUND_CACHE_NAME = 'windhub-windbattleground-v1';
export const WINDBATTLEGROUND_ENTRY_PATH = '/windbattleground/index.html';
export const WINDBATTLEGROUND_READY_STAMP_PATH = '/windbattleground/__offline_bundle_ready_v2__';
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
 * Extracts same-origin `/windbattleground/...` core asset paths referenced by
 * Đấu Trường Khắc Nghiệt (`index.html`).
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

/**
 * Extracts all required BootScene gameplay assets (`sheets`, `introAnim`, `uiSingles`,
 * `mapLayers`, `sounds`) plus optional gallery images (`images`, `refFrames`) from `manifest.json`.
 */
export function extractManifestAssetUrls(
  manifestJson,
  baseHref = 'https://windhub.local/windbattleground/index.html',
  { includeGalleryImages = false } = {},
) {
  if (!manifestJson || typeof manifestJson !== 'object') return [];
  const base = new URL(baseHref);
  const urls = new Set();

  const pushUrl = (raw) => {
    if (typeof raw !== 'string' || !raw || raw.startsWith('data:')) return;
    try {
      const normalizedRel = raw.startsWith('./') || raw.startsWith('/') ? raw : `./${raw}`;
      const resolved = new URL(normalizedRel, base);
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

  if (includeGalleryImages) {
    for (const img of manifestJson.images || []) {
      pushUrl(img?.url);
    }
    for (const rf of manifestJson.refFrames || []) {
      pushUrl(rf?.url);
    }
  }

  return [...urls];
}

/**
 * Fallback scanner extracting `assets/...` strings directly from the compiled JS bundle
 * (`GENERATED_MANIFEST`) so offline pre-warming stays 100% aligned with the exact deployed JS bundle!
 */
export function extractAssetUrlsFromJsBundle(
  jsSource,
  baseHref = 'https://windhub.local/windbattleground/index.html',
) {
  if (typeof jsSource !== 'string' || !jsSource) return [];
  const base = new URL(baseHref);
  const urls = new Set();
  const pattern = /["'](assets\/(?:sheets|maps|sounds|fonts|images|ref_frames)\/[A-Za-z0-9_./%+-]+(?:\?v=[A-Za-z0-9_-]+)?)["']/g;
  let match;
  while ((match = pattern.exec(jsSource)) !== null) {
    try {
      const resolved = new URL(`./${match[1]}`, base);
      if (resolved.origin === base.origin && resolved.pathname.startsWith('/windbattleground/')) {
        urls.add(`${resolved.pathname}${resolved.search}`);
      }
    } catch {
      // Ignore malformed match
    }
  }
  return [...urls];
}

export function isGenuineWindBattlegroundHtml(html) {
  return typeof html === 'string' && html.includes('id="game-wrapper"');
}

/**
 * Returns `true` ONLY when BOTH `index.html` AND the complete BootScene asset bundle
 * stamp (`__offline_bundle_ready_v2__`) are present in CacheStorage.
 */
export async function hasWindBattlegroundOfflineCache() {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const dedicated = await window.caches.open(WINDBATTLEGROUND_CACHE_NAME);
    const [entryHit, stampHit] = await Promise.all([
      dedicated.match(WINDBATTLEGROUND_ENTRY_PATH, { ignoreSearch: true, ignoreVary: true }),
      dedicated.match(WINDBATTLEGROUND_READY_STAMP_PATH, { ignoreSearch: true, ignoreVary: true }),
    ]);
    return Boolean(entryHit && stampHit);
  } catch {
    return false;
  }
}

let inflightSyncPromise = null;
const progressListeners = new Set();
let latestSyncState = {
  syncing: false,
  done: 0,
  total: 0,
  ready: false,
};

function emitSyncProgress(patch) {
  latestSyncState = { ...latestSyncState, ...patch };
  for (const fn of progressListeners) {
    try {
      fn(latestSyncState);
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeWindBattlegroundSync(listener) {
  progressListeners.add(listener);
  try {
    listener(latestSyncState);
  } catch {
    // Ignore listener error
  }
  return () => {
    progressListeners.delete(listener);
  };
}

async function fetchAndStoreAsset(cache, assetUrl) {
  const existing =
    (await cache.match(assetUrl, { ignoreVary: true })) ||
    (await cache.match(assetUrl.split('?')[0], { ignoreSearch: true, ignoreVary: true }));
  if (existing && existing.status === 200) {
    return true;
  }

  // Bypass range headers so MP3 & PNG responses always arrive as cacheable HTTP 200 OK
  const res = await fetch(assetUrl, { credentials: 'same-origin' });
  if (!res.ok || res.status !== 200) {
    return false;
  }
  await cache.put(assetUrl, res);
  return true;
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    while (cursor < items.length) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break;
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.allSettled(runners);
}

export function syncWindBattlegroundOfflineCache() {
  if (typeof window === 'undefined' || !('caches' in window) || typeof fetch !== 'function') {
    return Promise.resolve({ ok: false, cached: false });
  }
  if (!navigator.onLine) {
    return hasWindBattlegroundOfflineCache().then((cached) => {
      emitSyncProgress({ syncing: false, ready: cached });
      return { ok: false, cached };
    });
  }
  if (inflightSyncPromise) return inflightSyncPromise;

  inflightSyncPromise = (async () => {
    try {
      const cache = await window.caches.open(WINDBATTLEGROUND_CACHE_NAME);

      const entryRes = await fetch(WINDBATTLEGROUND_ENTRY_PATH, { cache: 'no-cache' });
      if (!entryRes.ok || entryRes.status !== 200) {
        const cached = await hasWindBattlegroundOfflineCache();
        emitSyncProgress({ syncing: false, ready: cached });
        return { ok: false, cached };
      }

      const html = await entryRes.clone().text();
      if (!isGenuineWindBattlegroundHtml(html)) {
        const cached = await hasWindBattlegroundOfflineCache();
        emitSyncProgress({ syncing: false, ready: cached });
        return { ok: false, cached };
      }

      await cache.put(WINDBATTLEGROUND_ENTRY_PATH, entryRes);

      const baseHref = new URL(WINDBATTLEGROUND_ENTRY_PATH, window.location.origin).toString();
      const coreUrls = extractWindBattlegroundAssetUrls(html, baseHref).filter(
        (u) => u !== WINDBATTLEGROUND_ENTRY_PATH,
      );

      let manifestObj = null;
      const jsExtractedUrls = [];

      await Promise.allSettled(
        coreUrls.map(async (assetUrl) => {
          const isHashedJs = /\/windbattleground\/assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|mjs)$/i.test(
            assetUrl,
          );
          const isManifest = assetUrl.endsWith('/manifest.json');

          let res = null;
          if (isHashedJs) {
            res = await cache.match(assetUrl, { ignoreVary: true });
          }
          if (!res) {
            const netRes = await fetch(assetUrl, { cache: isManifest ? 'no-cache' : 'default' });
            if (netRes.ok && netRes.status === 200) {
              await cache.put(assetUrl, netRes.clone());
              res = netRes;
            }
          }

          if (res && isManifest) {
            manifestObj = await res.clone().json().catch(() => null);
          } else if (res && isHashedJs) {
            const jsText = await res.clone().text().catch(() => '');
            if (jsText) {
              jsExtractedUrls.push(...extractAssetUrlsFromJsBundle(jsText, baseHref));
            }
          }
        }),
      );

      // Build complete required gameplay asset set (191 BootScene textures, maps, UI singles & sounds)
      const requiredGameplaySet = new Set([
        ...extractManifestAssetUrls(manifestObj, baseHref, { includeGalleryImages: false }),
        ...jsExtractedUrls.filter(
          (u) =>
            !u.includes('/assets/images/') &&
            !u.includes('/assets/ref_frames/'),
        ),
      ]);
      const requiredUrls = [...requiredGameplaySet];

      // Fast path: if stamp already matches current manifest generatedAt & count, verify quickly!
      const prevStampRes = await cache.match(WINDBATTLEGROUND_READY_STAMP_PATH, {
        ignoreVary: true,
      });
      if (prevStampRes && requiredUrls.length > 0) {
        const prevMeta = await prevStampRes.json().catch(() => null);
        if (
          prevMeta &&
          prevMeta.generatedAt === (manifestObj?.generatedAt || 'bundle') &&
          prevMeta.requiredCount === requiredUrls.length
        ) {
          emitSyncProgress({
            syncing: false,
            done: requiredUrls.length,
            total: requiredUrls.length,
            ready: true,
          });
          return { ok: true, cached: true };
        }
      }

      if (requiredUrls.length === 0) {
        const cached = await hasWindBattlegroundOfflineCache();
        emitSyncProgress({ syncing: false, ready: cached });
        return { ok: false, cached };
      }

      let completedCount = 0;
      let successCount = 0;
      emitSyncProgress({
        syncing: true,
        done: 0,
        total: requiredUrls.length,
        ready: false,
      });

      await runPool(requiredUrls, 14, async (assetUrl) => {
        try {
          const ok = await fetchAndStoreAsset(cache, assetUrl);
          if (ok) successCount += 1;
        } catch {
          // Individual failure recorded by successCount < requiredUrls.length
        } finally {
          completedCount += 1;
          if (completedCount % 6 === 0 || completedCount === requiredUrls.length) {
            emitSyncProgress({
              syncing: completedCount < requiredUrls.length,
              done: completedCount,
              total: requiredUrls.length,
            });
          }
        }
      });

      const allRequiredReady = successCount === requiredUrls.length;
      if (allRequiredReady) {
        const stampBody = JSON.stringify({
          generatedAt: manifestObj?.generatedAt || 'bundle',
          requiredCount: requiredUrls.length,
          cachedAt: Date.now(),
        });
        await cache.put(
          WINDBATTLEGROUND_READY_STAMP_PATH,
          new Response(stampBody, {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      emitSyncProgress({
        syncing: false,
        done: successCount,
        total: requiredUrls.length,
        ready: allRequiredReady,
      });

      // Quietly pre-warm optional SWF Gallery images in background after gameplay bundle is ready
      if (allRequiredReady && navigator.onLine) {
        const galleryUrls = [
          ...new Set([
            ...extractManifestAssetUrls(manifestObj, baseHref, { includeGalleryImages: true }),
            ...jsExtractedUrls,
          ]),
        ].filter((u) => !requiredGameplaySet.has(u));
        if (galleryUrls.length > 0) {
          void runPool(galleryUrls, 6, async (u) => {
            try {
              await fetchAndStoreAsset(cache, u);
            } catch {
              // Optional gallery image
            }
          });
        }
      }

      return { ok: allRequiredReady, cached: allRequiredReady };
    } catch {
      const cached = await hasWindBattlegroundOfflineCache();
      emitSyncProgress({ syncing: false, ready: cached });
      return { ok: false, cached };
    } finally {
      inflightSyncPromise = null;
    }
  })();

  return inflightSyncPromise;
}
