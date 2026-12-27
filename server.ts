import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function getErrorPayload(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error while calling Gemini.';
  const lower = message.toLowerCase();
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message: 'Gemini API access failed. Please verify the API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached right now. Please wait a moment and try again.',
    };
  }
  return { status: 502, message };
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/ai/roast', async (req: Request, res: Response) => {
  const pitch = cleanText(req.body?.pitch, 1500);
  const title = cleanText(req.body?.title, 140);
  const stage = cleanText(req.body?.stage, 40) || 'Pre-Seed';

  if (pitch.length < 12) {
    res.status(400).json({ error: 'Please share at least a sentence (12+ characters) about your startup pitch.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are a sharp, witty, good-hearted venture partner on Rupal (a social network for investors, founders, and tech beginners). Deliver a memorable, funny, genuinely constructive roast followed by an elevated investor-ready rewrite. Keep every field crisp, vivid, and concise — no emojis, no markdown.',
      input: `Startup: ${title || 'Untitled Venture'}\nStage: ${stage}\nPitch: ${pitch}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headlineRoast: { type: 'string', description: 'One punchy, funny VC one-liner roasting the pitch.' },
            blindspot: { type: 'string', description: 'The biggest real business or technical blindspot in 1-2 sentences.' },
            memeTagline: { type: 'string', description: 'A cheeky parody tagline investors would whisper after the call.' },
            glowUpPitch: { type: 'string', description: 'A crisp, compelling 2-sentence investor-ready rewrite.' },
            investorQuestion: { type: 'string', description: 'The single toughest follow-up question a smart investor would ask.' },
          },
          required: ['headlineRoast', 'blindspot', 'memeTagline', 'glowUpPitch', 'investorQuestion'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/mashup', async (req: Request, res: Response) => {
  const domainA = cleanText(req.body?.domainA, 60);
  const domainB = cleanText(req.body?.domainB, 60);
  const vibe = cleanText(req.body?.vibe, 60) || 'bold but surprisingly viable';

  if (!domainA || !domainB) {
    res.status(400).json({ error: 'Pick two themes or technologies to remix a startup concept.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You invent clever, funny, strangely plausible startup mashups for founders and tech beginners exploring ideas. Keep tone energetic, grounded, and dryly witty. No emojis, no markdown.',
      input: `Combine "${domainA}" with "${domainB}". Tone/angle: ${vibe}.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            startupName: { type: 'string', description: 'A crisp memorable brand name (1-2 words).' },
            elevatorPitch: { type: 'string', description: 'Two snappy sentences explaining how it actually makes money.' },
            targetUser: { type: 'string', description: 'Who desperately pays for this first.' },
            absurdMilestone: { type: 'string', description: 'A hilariously specific Week 1 MVP launch milestone.' },
            mockValuation: { type: 'string', description: 'A playful pre-seed valuation string like "$1.8M pre-seed (on vibes & 12 waitlist signups)".' },
            firstPost: { type: 'string', description: 'A ready-to-share short build-in-public launch post (max 240 chars).' },
          },
          required: ['startupName', 'elevatorPitch', 'targetUser', 'absurdMilestone', 'mockValuation', 'firstPost'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/decode', async (req: Request, res: Response) => {
  const term = cleanText(req.body?.term, 140);
  const context = cleanText(req.body?.context, 400);

  if (term.length < 2) {
    res.status(400).json({ error: 'Enter a tech or investor term to decode.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You explain dense startup, venture capital, and software engineering jargon to smart tech beginners with zero condescension and warm dry humor. No emojis, no markdown.',
      input: `Term: ${term}${context ? `\nExtra context: ${context}` : ''}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            plainEnglish: { type: 'string', description: 'Crystal clear 2-sentence explanation without buzzwords.' },
            analogy: { type: 'string', description: 'A funny, concrete everyday analogy (like a bakery, coffee shop, or gym).' },
            demoDayLine: { type: 'string', description: 'One natural sentence you can say in a room full of investors or senior devs.' },
            rookieMistake: { type: 'string', description: 'The classic beginner misconception about this term.' },
          },
          required: ['plainEnglish', 'analogy', 'demoDayLine', 'rookieMistake'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/wingman', async (req: Request, res: Response) => {
  const draft = cleanText(req.body?.draft, 1500);
  const mode = req.body?.mode === 'comment' ? 'comment' : 'polish';
  const role = cleanText(req.body?.role, 30) || 'founder';

  if (draft.length < 6) {
    res.status(400).json({ error: 'Write a quick thought first so the AI wingman can sharpen it.' });
    return;
  }

  try {
    const instruction =
      mode === 'comment'
        ? `You are helping a ${role} leave a sharp, encouraging, genuinely helpful reply on a tech entrepreneur social feed. Return two options: one thoughtful and direct, one brief and witty. No emojis, no markdown.`
        : `You are editing a rough post written by a ${role} for a social network of investors, founders, and tech beginners. Keep their voice authentic, cut filler, sharpen clarity. No emojis, no markdown.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: instruction,
      input: draft,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestion: { type: 'string', description: 'Clean, sharpened main version.' },
            punchyAlternative: { type: 'string', description: 'Shorter, bolder, slightly playful alternative.' },
          },
          required: ['suggestion', 'punchyAlternative'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rupal server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
