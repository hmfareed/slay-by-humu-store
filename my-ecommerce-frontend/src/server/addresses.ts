import type { Body } from './http';

// The only fields a customer may set on an address. Anything else in the
// request body (user, _id, timestamps...) is ignored, so an address can never
// be moved to another account.
const TEXT_FIELDS = ['name', 'phone', 'region', 'city', 'street', 'gpsAddress'] as const;
const REQUIRED_FIELDS = ['name', 'phone', 'region', 'city', 'street'] as const;
const MAX_FIELD_LENGTH = 200;

type AddressFields = Partial<Record<(typeof TEXT_FIELDS)[number], string>> & { isDefault?: boolean };

// Returns { fields } with trimmed, allowed values only, or { error }.
// With `partial`, missing fields are left out (for updates).
export const pickAddressFields = (
  body: Body,
  { partial }: { partial: boolean },
): { fields: AddressFields; error?: undefined } | { fields?: undefined; error: string } => {
  const fields: AddressFields = {};
  for (const key of TEXT_FIELDS) {
    const value = body[key];
    if (value === undefined) continue;
    if (value === null) {
      fields[key] = '';
      continue;
    }
    if (typeof value !== 'string') return { error: `${key} must be text` };
    const trimmed = value.trim();
    if (trimmed.length > MAX_FIELD_LENGTH) return { error: `${key} is too long` };
    fields[key] = trimmed;
  }
  for (const key of REQUIRED_FIELDS) {
    const missing = partial ? fields[key] === '' : !fields[key];
    if (missing) return { error: 'Name, phone, region, city, and street are required' };
  }
  if (body.isDefault !== undefined) fields.isDefault = body.isDefault === true;
  return { fields };
};
