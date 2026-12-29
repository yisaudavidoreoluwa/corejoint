import { createServerlessHandler, generateJargonDecode } from '../../server/aiCore.ts';

export default createServerlessHandler('POST', generateJargonDecode);
