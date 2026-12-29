import { createServerlessHandler, generateStartupMashup } from '../../server/aiCore.ts';

export default createServerlessHandler('POST', generateStartupMashup);
