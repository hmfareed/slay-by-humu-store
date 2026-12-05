import { handler, json, fail, readJson } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Address } from '@/src/server/models';
import { pickAddressFields } from '@/src/server/addresses';

type Params = { id: string };

// PUT /api/addresses/:id
export const PUT = handler<Params>(async (req, { id }) => {
  const user = await requireUser(req);
  const address = await Address.findOne({ _id: id, user: user.id });
  if (!address) return fail(404, 'Address not found');

  const { fields, error } = pickAddressFields(await readJson(req), { partial: true });
  if (error) return fail(400, error);

  Object.assign(address, fields);
  await address.save();
  return json(address);
});

// DELETE /api/addresses/:id
export const DELETE = handler<Params>(async (req, { id }) => {
  const user = await requireUser(req);
  const address = await Address.findOneAndDelete({ _id: id, user: user.id });
  if (!address) return fail(404, 'Address not found');
  return json({ message: 'Address deleted' });
});
