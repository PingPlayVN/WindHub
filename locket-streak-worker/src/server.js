// locket-streak-worker/src/server.js
// Node.js HTTP server adapter cho phép chạy cùng codebase trên Render Free Tier hoặc local Node 20+.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkerHandler } from './index.js';
import { syncSeedCelebritiesToFirestore } from './locketCelebrity.js';
import { runDueStreakPosts } from './locketStreak.js';

function loadLocalEnvFiles() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(__dirname, '..');
  for (const fileName of ['.env', '.dev.vars']) {
    const fullPath = path.join(rootDir, fileName);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env) || !process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

function readNodeRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createNodeHttpServer({ env = process.env, fetchFn = fetch } = {}) {
  const handleWorkerRequest = createWorkerHandler(fetchFn);

  return http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || '127.0.0.1';
      const url = `http://${host}${req.url || '/'}`;
      const method = req.method || 'GET';

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) headers.append(k, item);
        } else {
          headers.set(k, v);
        }
      }

      const hasBody = method !== 'GET' && method !== 'HEAD';
      const bodyBuffer = hasBody ? await readNodeRequestBody(req) : undefined;

      const webReq = new Request(url, {
        method,
        headers,
        body: hasBody && bodyBuffer && bodyBuffer.length > 0 ? bodyBuffer : undefined,
      });

      const webRes = await handleWorkerRequest(webReq, env);
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });

      const resBuffer = Buffer.from(await webRes.arrayBuffer());
      res.end(resBuffer);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: err?.message || 'Internal Server Error' }));
    }
  });
}

const isMainEntry =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainEntry) {
  loadLocalEnvFiles();
  const port = Number(process.env.PORT) || 8787;
  const server = createNodeHttpServer({ env: process.env });
  server.listen(port, '0.0.0.0', () => {
    console.log(`[locket-streak-backend] listening on http://0.0.0.0:${port}`);
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      syncSeedCelebritiesToFirestore({ env: process.env }, fetch)
        .then((res) => {
          console.log(
            `[locket-celebrities-firestore] ready: total=${res.totalCatalog}, synced=${res.syncedCount}`,
          );
        })
        .catch((err) => {
          console.error('[locket-celebrities-firestore] seed error:', err?.message || err);
        });

      let running = false;
      const tick = async () => {
        if (running) return;
        running = true;
        try {
          const summary = await runDueStreakPosts(process.env, fetch);
          if (summary.posted > 0 || summary.failed > 0) {
            console.log('[locket-streak-scheduler]', JSON.stringify(summary));
          }
        } catch (err) {
          console.error('[locket-streak-scheduler] error:', err?.message || err);
        } finally {
          running = false;
        }
      };
      setInterval(tick, 60_000);
    }
  });
}
