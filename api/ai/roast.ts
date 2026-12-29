import { createServerlessHandler, generatePitchRoast } from '../../server/aiCore.ts';

export default createServerlessHandler('POST', generatePitchRoast);
