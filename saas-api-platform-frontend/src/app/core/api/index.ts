import type { components } from './schema';

/**
 * Response and request shapes generated from contracts/openapi.json
 * (`npm run gen:api`). CI fails when this file is out of date, and the
 * backend contract test checks real responses against the same document.
 */
export type Schemas = components['schemas'];
