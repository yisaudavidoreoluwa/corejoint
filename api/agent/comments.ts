import { createServerlessHandler } from '../../server/aiCore.ts';
import { fetchExternalComments } from '../../server/webAgentCore.ts';

export default createServerlessHandler('GET', async (_body, req) => {
  const rawUrl = req?.url || '';
  const parsed = new URL(rawUrl, 'https://corejoint.local');
  const sourceUrl = parsed.searchParams.get('url') || '';
  const sourceName = parsed.searchParams.get('source') || '';
  return fetchExternalComments(sourceUrl, sourceName);
});
