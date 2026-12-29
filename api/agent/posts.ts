import { createServerlessHandler } from '../../server/aiCore.ts';
import { getAgentPostsPayload } from '../../server/webAgentCore.ts';

export default createServerlessHandler('GET', () => ({
  status: 200,
  body: getAgentPostsPayload(),
}));
