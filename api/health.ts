import { createServerlessHandler, hasGeminiApiKey } from '../server/aiCore.ts';

export default createServerlessHandler('GET', () => ({
  status: 200,
  body: {
    ok: true,
    service: 'Core Joint',
    developer: 'Rupal Technologies Limited',
    aiConfigured: hasGeminiApiKey(),
  },
}));
