import { handler, json, fail } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Address } from '@/src/server/models';

// PUT /api/addresses/:id/default — make this the default address
export const PUT = handler<{ id: string }>(async (req, { id }) => {
  const user = await requireUser(req);
  const address = await Address.findOne({ _id: id, user: user.id });
  if (!address) return fail(404, 'Address not found');

  address.isDefault = true;
  await address.save(); // the pre-save hook unsets the others
  return json(address);
});
