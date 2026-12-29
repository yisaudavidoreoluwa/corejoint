import { cleanText, createServerlessHandler, getErrorPayload } from '../../server/aiCore.ts';
import {
  agentCache,
  buildAgentStatusPayload,
  runWebDiscoveryAgent,
} from '../../server/webAgentCore.ts';

export default createServerlessHandler('POST', async (body) => {
  const topic = cleanText(body?.topic, 100);
  try {
    const result = await runWebDiscoveryAgent(topic);
    return { status: 200, body: result };
  } catch (err) {
    const { status, message } = getErrorPayload(err);
    return {
      status,
      body: {
        error: message,
        status: buildAgentStatusPayload(),
        posts: agentCache.posts,
      },
    };
  }
});
