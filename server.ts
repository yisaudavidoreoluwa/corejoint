import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cleanText,
  generateJargonDecode,
  generatePitchRoast,
  generateReplyWingman,
  generateStartupMashup,
  getErrorPayload,
  hasGeminiApiKey,
} from './server/aiCore.ts';
import {
  AGENT_INTERVAL_MS,
  agentCache,
  buildAgentStatusPayload,
  fetchExternalComments,
  fetchFullArticleContent,
  findCachedWebPostById,
  getAgentPostsPayload,
  runWebDiscoveryAgent,
} from './server/webAgentCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// Security headers across all responses
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

function resolveSafeAllowedOrigin(): string {
  const raw = process.env.ALLOWED_ORIGIN?.trim() || '';
  if (!raw || raw === '*') return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

// Optional CORS allow-list for split frontend/backend GitHub deployments
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const allowedOrigin = resolveSafeAllowedOrigin();
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(200).json({ ok: true });
    return;
  }
  next();
});

// Lightweight in-memory sliding-window rate limiter per client IP
const rateBuckets = new Map<string, number[]>();
function createRateLimiter(bucketPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const key = `${bucketPrefix}:${ip}`;
    const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests right now. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    // Occasional bounded cleanup
    if (rateBuckets.size > 500) {
      for (const [entryKey, times] of rateBuckets.entries()) {
        if (times.every((ts) => now - ts >= windowMs)) rateBuckets.delete(entryKey);
      }
    }
    next();
  };
}

const aiLimiter = createRateLimiter('ai', 14, 60_000);
const syncLimiter = createRateLimiter('sync', 8, 60_000);
const commentsLimiter = createRateLimiter('comments', 30, 60_000);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'Core Joint',
    developer: 'Rupal Technologies Limited',
    aiConfigured: hasGeminiApiKey(),
  });
});

app.get('/api/agent/posts', (_req: Request, res: Response) => {
  res.json(getAgentPostsPayload());
});

app.get('/api/agent/comments', commentsLimiter, async (req: Request, res: Response) => {
  const sourceUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const sourceName = typeof req.query.source === 'string' ? req.query.source : '';
  const result = await fetchExternalComments(sourceUrl, sourceName);
  res.status(result.status).json(result.body);
});

app.get('/api/agent/post-content', commentsLimiter, async (req: Request, res: Response) => {
  const sourceUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const sourceName = typeof req.query.source === 'string' ? req.query.source : '';
  const result = await fetchFullArticleContent(sourceUrl, sourceName);
  res.status(result.status).json(result.body);
});

app.post('/api/agent/sync', syncLimiter, async (req: Request, res: Response) => {
  const topic = cleanText(req.body?.topic, 100);
  try {
    const result = await runWebDiscoveryAgent(topic);
    res.json(result);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({
      error: message,
      status: buildAgentStatusPayload(),
      posts: agentCache.posts,
    });
  }
});

app.post('/api/ai/roast', aiLimiter, async (req: Request, res: Response) => {
  const result = await generatePitchRoast((req.body ?? {}) as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

app.post('/api/ai/mashup', aiLimiter, async (req: Request, res: Response) => {
  const result = await generateStartupMashup((req.body ?? {}) as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

app.post('/api/ai/decode', aiLimiter, async (req: Request, res: Response) => {
  const result = await generateJargonDecode((req.body ?? {}) as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

app.post('/api/ai/wingman', aiLimiter, async (req: Request, res: Response) => {
  const result = await generateReplyWingman((req.body ?? {}) as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

async function startServer() {
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';

  function injectShareMeta(html: string, postId: string): string {
    const post = findCachedWebPostById(postId);
    if (!post) return html;
    const esc = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const title = esc(`${post.title} — Core Joint`);
    const desc = esc(post.body.replace(/\s+/g, ' ').slice(0, 180));
    const img =
      post.imageUrl && /^https:\/\//i.test(post.imageUrl)
        ? esc(post.imageUrl)
        : '';
    let out = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${desc}" />`)
      .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${title}" />`)
      .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${desc}" />`);
    if (img) {
      out = out.replace(
        '</head>',
        `  <meta property="og:image" content="${img}" />\n    <meta name="twitter:image" content="${img}" />\n    <meta property="twitter:title" content="${title}" />\n    <meta property="twitter:description" content="${desc}" />\n  </head>`,
      );
    }
    return out;
  }

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        const postId = typeof req.query.post === 'string' ? req.query.post : '';
        if (postId) {
          const rawHtml = fs.readFileSync(indexFile, 'utf8');
          res.type('html').send(injectShareMeta(rawHtml, postId));
        } else {
          res.sendFile(indexFile);
        }
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // HMR is disabled in middleware mode; Vite 8's /@vite/client still tries to open
    // a WebSocket to port 24678, which fails behind single-port HTTPS proxies.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const [pathAndQuery, hash] = url.split('#');
  const sep = pathAndQuery.includes('?') ? '&' : '?';
  return pathAndQuery + sep + queryToInject + (hash ? '#' + hash : '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Core Joint (by Rupal Technologies Limited) running on http://0.0.0.0:${PORT}`,
    );

    const isStale =
      !agentCache.lastRunAtMs || Date.now() - agentCache.lastRunAtMs > AGENT_INTERVAL_MS;
    if (agentCache.posts.length === 0 || isStale) {
      setTimeout(() => {
        runWebDiscoveryAgent().catch((err) => {
          console.error(
            'Initial web discovery run skipped/failed:',
            err instanceof Error ? err.message : err,
          );
        });
      }, 3000);
    }

    setInterval(() => {
      runWebDiscoveryAgent().catch((err) => {
        console.error(
          'Scheduled web discovery run failed:',
          err instanceof Error ? err.message : err,
        );
      });
    }, AGENT_INTERVAL_MS);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
