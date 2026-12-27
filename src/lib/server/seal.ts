import { canSeal, seal, unseal } from '../../../scripts/seal.js';

export { canSeal, seal, unseal };
export const sealIf = (text: string | null) => (text === null ? null : seal(text));
