import { handler, json, fail, readJson } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Address } from '@/src/server/models';
import { pickAddressFields } from '@/src/server/addresses';

// GET /api/addresses — the user's addresses, default first
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  return json(await Address.find({ user: user.id }).sort({ isDefault: -1, createdAt: -1 }));
});

// POST /api/addresses
export const POST = handler(async (req) => {
  const user = await requireUser(req);
  const { fields, error } = pickAddressFields(await readJson(req), { partial: false });
  if (error) return fail(400, error);

  const address = await Address.create({ gpsAddress: '', isDefault: false, ...fields, user: user.id });
  return json(address, 201);
});
