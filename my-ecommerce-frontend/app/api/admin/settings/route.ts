import { handler, json, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { StoreSettings } from '@/src/server/models';

// GET /api/admin/settings — store settings, created with defaults if missing (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  let settings = await StoreSettings.findOne();
  if (!settings) {
    settings = await StoreSettings.create({
      storeName: 'Slay By Humu',
      currency: 'GHS',
      currencySymbol: '₵',
      deliveryRegions: ['Greater Accra', 'Ashanti', 'Western', 'Eastern', 'Central', 'Northern'],
      paymentMethods: [
        { name: 'Mobile Money', enabled: true },
        { name: 'Card Payment', enabled: false },
        { name: 'Cash on Delivery', enabled: true },
      ],
      notifications: { newOrder: true, statusUpdate: true },
    });
  }
  return json(settings);
});

// PUT /api/admin/settings — merge updates into the store settings (admin)
export const PUT = handler(async (req) => {
  await requireAdmin(req);
  const body = await readJson(req);
  let settings = await StoreSettings.findOne();
  if (!settings) {
    settings = await StoreSettings.create(body);
  } else {
    // Each top-level field sent replaces the stored one
    for (const [key, value] of Object.entries(body)) settings.set(key, value);
    await settings.save();
  }
  return json(settings);
});
