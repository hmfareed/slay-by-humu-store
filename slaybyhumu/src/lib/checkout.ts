// Checkout rules shared by the checkout page and POST /api/orders, so the
// browser and the server accept and reject exactly the same details.

export const GHANA_REGIONS = [
  'Ahafo',
  'Ashanti',
  'Bono',
  'Bono East',
  'Central',
  'Eastern',
  'Greater Accra',
  'North East',
  'Northern',
  'Oti',
  'Savannah',
  'Upper East',
  'Upper West',
  'Volta',
  'Western',
  'Western North',
] as const;

export const CHECKOUT_COUNTRY = 'Ghana';

export const CHECKOUT_LIMITS = {
  name: 100,
  email: 254,
  phone: 30,
  city: 100,
  address: 300,
  instructions: 500,
  postalCode: 50,
} as const;

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type CheckoutContact = { name: string; email: string; phone: string };
export type CheckoutDelivery = { region: string; city: string; address: string; instructions: string };
export type CheckoutDetails = { contact: CheckoutContact; delivery: CheckoutDelivery };
export type CheckoutField = keyof CheckoutContact | keyof CheckoutDelivery;
export type CheckoutErrors = Partial<Record<CheckoutField, string>>;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export const phoneDigits = (phone: string) => phone.replace(/\D/g, '');

// Local (024 123 4567) or international (+233 24 123 4567) numbers
export const isValidPhone = (phone: string) => {
  const digits = phoneDigits(phone);
  return /^\+?[\d\s\-()]+$/.test(phone.trim()) && digits.length >= 9 && digits.length <= 15;
};

// The same Ghanaian number written as 024…, 23324… or +233 24…: compare the
// last nine digits (the subscriber number without the leading 0 or 233).
export const samePhone = (a: string, b: string) => {
  const x = phoneDigits(a);
  const y = phoneDigits(b);
  return x.length >= 9 && y.length >= 9 && x.slice(-9) === y.slice(-9);
};

// Saved addresses hold the region as free text ("greater accra region"); match it to the list
export const matchRegion = (value: unknown): string => {
  const wanted = text(value).toLowerCase().replace(/\s+region$/, '').replace(/\s+/g, ' ');
  return GHANA_REGIONS.find((r) => r.toLowerCase() === wanted) ?? '';
};

// Trimmed strings for every field; anything that isn't text becomes ''
export const normalizeCheckout = (input: {
  contact?: Partial<Record<keyof CheckoutContact, unknown>>;
  delivery?: Partial<Record<keyof CheckoutDelivery, unknown>>;
}): CheckoutDetails => ({
  contact: {
    name: text(input.contact?.name),
    email: text(input.contact?.email).toLowerCase(),
    phone: text(input.contact?.phone),
  },
  delivery: {
    region: matchRegion(input.delivery?.region),
    city: text(input.delivery?.city),
    address: text(input.delivery?.address),
    instructions: text(input.delivery?.instructions),
  },
});

// Field errors for a checkout, empty when everything required is present and valid.
// Email is optional, but must be valid when given.
export const validateCheckout = ({ contact, delivery }: CheckoutDetails): CheckoutErrors => {
  const errors: CheckoutErrors = {};
  const L = CHECKOUT_LIMITS;

  if (!contact.name) errors.name = 'Enter your full name';
  else if (contact.name.length > L.name) errors.name = 'Name is too long';

  if (!contact.phone) errors.phone = 'Enter your phone number';
  else if (contact.phone.length > L.phone || !isValidPhone(contact.phone)) errors.phone = 'Enter a valid phone number';

  if (contact.email && (contact.email.length > L.email || !EMAIL_REGEX.test(contact.email))) {
    errors.email = 'Enter a valid email address, or leave it blank';
  }

  if (!delivery.region) errors.region = 'Select your region';

  if (!delivery.city) errors.city = 'Enter your city or town';
  else if (delivery.city.length > L.city) errors.city = 'City name is too long';

  if (!delivery.address) errors.address = 'Enter your delivery address';
  else if (delivery.address.length > L.address) errors.address = 'Delivery address is too long';

  if (delivery.instructions.length > L.instructions) errors.instructions = 'Delivery instructions are too long';

  return errors;
};

export const firstError = (errors: CheckoutErrors) => Object.values(errors).find(Boolean);
