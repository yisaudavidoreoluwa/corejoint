import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

export const MODEL_NAME = 'gemini-helium';

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

export function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function getErrorPayload(err: unknown): { status: number; message: string } {
  const message =
    err instanceof Error ? err.message : 'Unexpected server error while calling Gemini.';
  const lower = message.toLowerCase();

  if (lower.includes('gemini_api_key is not configured')) {
    return {
      status: 503,
      message:
        'AI features require GEMINI_API_KEY configured in your server environment variables.',
    };
  }
  if (
    lower.includes('api_key') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 502,
      message:
        'Gemini API access failed. Verify that GEMINI_API_KEY is valid in your server environment variables or Settings > Secrets.',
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

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

export async function generatePitchRoast(
  input: Record<string, unknown>,
): Promise<ApiResult> {
  const pitch = cleanText(input?.pitch, 1500);
  const title = cleanText(input?.title, 140);
  const stage = cleanText(input?.stage, 40) || 'Pre-Seed';

  if (pitch.length < 12) {
    return {
      status: 400,
      body: {
        error:
          'Please share at least a sentence (12+ characters) about your startup pitch.',
      },
    };
  }

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are a sharp, witty, good-hearted venture partner on Core Joint, built by Rupal Technologies Limited (a social network for investors, founders, and tech beginners). Deliver a memorable, funny, genuinely constructive roast followed by an elevated investor-ready rewrite. Keep every field crisp, vivid, and concise — no emojis, no markdown.',
      input: `Startup: ${title || 'Untitled Venture'}\nStage: ${stage}\nPitch: ${pitch}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headlineRoast: {
              type: 'string',
              description: 'One punchy, funny VC one-liner roasting the pitch.',
            },
            blindspot: {
              type: 'string',
              description: 'The biggest real business or technical blindspot in 1-2 sentences.',
            },
            memeTagline: {
              type: 'string',
              description: 'A cheeky parody tagline investors would whisper after the call.',
            },
            glowUpPitch: {
              type: 'string',
              description: 'A crisp, compelling 2-sentence investor-ready rewrite.',
            },
            investorQuestion: {
              type: 'string',
              description: 'The single toughest follow-up question a smart investor would ask.',
            },
          },
          required: [
            'headlineRoast',
            'blindspot',
            'memeTagline',
            'glowUpPitch',
            'investorQuestion',
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<
      string,
      unknown
    >;
    return { status: 200, body: parsed };
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    return { status, body: { error: message } };
  }
}

export async function generateStartupMashup(
  input: Record<string, unknown>,
): Promise<ApiResult> {
  const domainA = cleanText(input?.domainA, 60);
  const domainB = cleanText(input?.domainB, 60);
  const vibe = cleanText(input?.vibe, 60) || 'bold but surprisingly viable';

  if (!domainA || !domainB) {
    return {
      status: 400,
      body: { error: 'Pick two themes or technologies to remix a startup concept.' },
    };
  }

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You invent clever, funny, strangely plausible startup mashups for founders and tech beginners on Core Joint. Keep tone energetic, grounded, and dryly witty. No emojis, no markdown.',
      input: `Combine "${domainA}" with "${domainB}". Tone/angle: ${vibe}.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            startupName: {
              type: 'string',
              description: 'A crisp memorable brand name (1-2 words).',
            },
            elevatorPitch: {
              type: 'string',
              description: 'Two snappy sentences explaining how it actually makes money.',
            },
            targetUser: {
              type: 'string',
              description: 'Who desperately pays for this first.',
            },
            absurdMilestone: {
              type: 'string',
              description: 'A hilariously specific Week 1 MVP launch milestone.',
            },
            mockValuation: {
              type: 'string',
              description:
                'A playful pre-seed valuation string like "$1.8M pre-seed (on vibes & 12 waitlist signups)".',
            },
            firstPost: {
              type: 'string',
              description: 'A ready-to-share short build-in-public launch post (max 240 chars).',
            },
          },
          required: [
            'startupName',
            'elevatorPitch',
            'targetUser',
            'absurdMilestone',
            'mockValuation',
            'firstPost',
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<
      string,
      unknown
    >;
    return { status: 200, body: parsed };
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    return { status, body: { error: message } };
  }
}

export async function generateJargonDecode(
  input: Record<string, unknown>,
): Promise<ApiResult> {
  const term = cleanText(input?.term, 140);
  const context = cleanText(input?.context, 400);

  if (term.length < 2) {
    return {
      status: 400,
      body: { error: 'Enter a tech or investor term to decode.' },
    };
  }

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You explain dense startup, venture capital, and software engineering jargon to smart tech beginners on Core Joint with zero condescension and warm dry humor. No emojis, no markdown.',
      input: `Term: ${term}${context ? `\nExtra context: ${context}` : ''}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            plainEnglish: {
              type: 'string',
              description: 'Crystal clear 2-sentence explanation without buzzwords.',
            },
            analogy: {
              type: 'string',
              description:
                'A funny, concrete everyday analogy (like a bakery, coffee shop, or gym).',
            },
            demoDayLine: {
              type: 'string',
              description:
                'One natural sentence you can say in a room full of investors or senior devs.',
            },
            rookieMistake: {
              type: 'string',
              description: 'The classic beginner misconception about this term.',
            },
          },
          required: ['plainEnglish', 'analogy', 'demoDayLine', 'rookieMistake'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<
      string,
      unknown
    >;
    return { status: 200, body: parsed };
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    return { status, body: { error: message } };
  }
}

export async function generateReplyWingman(
  input: Record<string, unknown>,
): Promise<ApiResult> {
  const draft = cleanText(input?.draft, 1500);
  const mode = input?.mode === 'comment' ? 'comment' : 'polish';
  const role = cleanText(input?.role, 30) || 'founder';

  if (draft.length < 6) {
    return {
      status: 400,
      body: {
        error: 'Write a quick thought first so the AI wingman can sharpen it.',
      },
    };
  }

  try {
    const ai = getAiClient();
    const instruction =
      mode === 'comment'
        ? `You are helping a ${role} leave a sharp, encouraging, genuinely helpful reply on Core Joint, a tech entrepreneur social feed. Return two options: one thoughtful and direct, one brief and witty. No emojis, no markdown.`
        : `You are editing a rough post written by a ${role} for Core Joint, a social network of investors, founders, and tech beginners. Keep their voice authentic, cut filler, sharpen clarity. No emojis, no markdown.`;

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
            suggestion: {
              type: 'string',
              description: 'Clean, sharpened main version.',
            },
            punchyAlternative: {
              type: 'string',
              description: 'Shorter, bolder, slightly playful alternative.',
            },
          },
          required: ['suggestion', 'punchyAlternative'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Record<
      string,
      unknown
    >;
    return { status: 200, body: parsed };
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    return { status, body: { error: message } };
  }
}

export type ServerlessReq = IncomingMessage & {
  body?: unknown;
};

export type ServerlessRes = ServerResponse & {
  status?: (code: number) => ServerlessRes;
  json?: (payload: unknown) => void;
};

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

function sendJson(res: ServerlessRes, status: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const allowedOrigin = resolveSafeAllowedOrigin();
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  res.statusCode = status;
  res.end(JSON.stringify(payload));
}

async function readJsonBody(
  req: ServerlessReq,
): Promise<{ body: Record<string, unknown>; tooLarge: boolean }> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return { body: req.body as Record<string, unknown>, tooLarge: false };
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    if (Buffer.byteLength(req.body, 'utf8') > 512 * 1024) {
      return { body: {}, tooLarge: true };
    }
    try {
      const parsed = JSON.parse(req.body);
      return {
        body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {},
        tooLarge: false,
      };
    } catch {
      return { body: {}, tooLarge: false };
    }
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 512 * 1024;
    let tooLarge = false;
    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (tooLarge) {
        resolve({ body: {}, tooLarge: true });
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({ body: {}, tooLarge: false });
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve({
          body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {},
          tooLarge: false,
        });
      } catch {
        resolve({ body: {}, tooLarge: false });
      }
    });
    req.on('error', () => resolve({ body: {}, tooLarge: false }));
  });
}

export function createServerlessHandler(
  allowedMethod: 'GET' | 'POST',
  handler: (body: Record<string, unknown>, req?: ServerlessReq) => Promise<ApiResult> | ApiResult,
) {
  return async (req: ServerlessReq, res: ServerlessRes): Promise<void> => {
    if (req.method === 'OPTIONS') {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method !== allowedMethod) {
      res.setHeader('Allow', `${allowedMethod}, OPTIONS`);
      sendJson(res, 405, { error: `Method ${req.method || 'UNKNOWN'} not allowed.` });
      return;
    }
    try {
      let body: Record<string, unknown> = {};
      if (allowedMethod === 'POST') {
        const parsed = await readJsonBody(req);
        if (parsed.tooLarge) {
          sendJson(res, 413, { error: 'Request payload is too large.' });
          return;
        }
        body = parsed.body;
      }
      const result = await handler(body, req);
      sendJson(res, result.status, result.body);
    } catch (err) {
      const { status, message } = getErrorPayload(err);
      sendJson(res, status, { error: message });
    }
  };
}
