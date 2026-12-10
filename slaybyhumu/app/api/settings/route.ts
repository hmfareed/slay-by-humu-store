import { handler, json } from '@/src/server/http';
import { getPublicStoreSettings } from '@/src/server/storeSettings';

// GET /api/settings — public-safe store info, delivery regions/fees, and store-open status.
// Never exposes keys, admin notification toggles, or change history.
export const GET = handler(async () => {
  return json(await getPublicStoreSettings());
});
