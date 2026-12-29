import { createServerlessHandler, generateReplyWingman } from '../../server/aiCore.ts';

export default createServerlessHandler('POST', generateReplyWingman);
