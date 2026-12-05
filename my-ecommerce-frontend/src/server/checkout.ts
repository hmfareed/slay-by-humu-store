import type { Body } from './http';
import { isObjectId } from './http';
import { Address, User, type IOrderContact, type IShippingAddress } from './models';
import { EMAIL_COLLATION } from './users';
import {
  CHECKOUT_COUNTRY,
  CHECKOUT_LIMITS,
  matchRegion,
  normalizeCheckout,
  validateCheckout,
  type CheckoutDetails,
  type CheckoutErrors,
} from '@/src/lib/checkout';

// Reads the checkout details from an order request. The page sends
// { contact, shippingAddress }; older clients send { guest, shippingAddress }
// with the phone on the address, which is still accepted.
//
// For a signed-in customer, anything left blank is filled from their account,
// so they never have to resend what their profile already holds.
export async function resolveCheckout(
  body: Body,
  userId: string | null,
): Promise<{ details: CheckoutDetails; postalCode: string; errors: CheckoutErrors }> {
  const contact = body.contact ?? body.guest ?? {};
  const ship = body.shippingAddress ?? {};

  const details = normalizeCheckout({
    contact: { name: contact.name, email: contact.email, phone: contact.phone || ship.phoneNumber },
    delivery: {
      region: ship.region,
      city: ship.city,
      address: ship.address,
      instructions: ship.deliveryInstructions,
    },
  });

  if (userId) {
    const account = await User.findById(userId).select('name email phone').lean();
    if (account) {
      details.contact.name ||= (account.name || '').trim();
      details.contact.email ||= (account.email || '').trim().toLowerCase();
      details.contact.phone ||= (account.phone || '').trim();
    }
  }

  const postalCode = typeof ship.postalCode === 'string' ? ship.postalCode.trim().slice(0, CHECKOUT_LIMITS.postalCode) : '';

  return { details, postalCode, errors: validateCheckout(details) };
}

// What the order keeps: a copy of the details at the moment it was placed
export const orderSnapshot = ({ contact, delivery }: CheckoutDetails, postalCode: string) => {
  const snapshotContact: IOrderContact = {
    name: contact.name,
    phone: contact.phone,
    ...(contact.email ? { email: contact.email } : {}),
  };
  const shippingAddress: IShippingAddress = {
    address: delivery.address,
    city: delivery.city,
    region: delivery.region,
    country: CHECKOUT_COUNTRY,
    postalCode,
    phoneNumber: contact.phone,
    ...(delivery.instructions ? { deliveryInstructions: delivery.instructions } : {}),
  };
  return { contact: snapshotContact, shippingAddress };
};

export type ProfileSaveResult = { saved: boolean; message?: string };

// "Save changes to my profile": copies the checkout details to the account and
// to the saved address the checkout started from (or a new one). That address
// becomes the default, so the next checkout is filled in with it.
// Orders already placed are untouched: each keeps its own snapshot.
export async function saveCheckoutToProfile(
  userId: string,
  { contact, delivery }: CheckoutDetails,
  addressId: unknown,
): Promise<ProfileSaveResult> {
  const user = await User.findById(userId);
  if (!user) return { saved: false, message: 'Your account could not be found' };

  let message: string | undefined;
  user.name = contact.name;
  user.phone = contact.phone;
  if (contact.email && contact.email !== user.email.toLowerCase()) {
    const taken = await User.findOne({ email: contact.email, _id: { $ne: user._id } }).collation(EMAIL_COLLATION);
    if (taken) message = 'That email belongs to another account, so your account email was not changed';
    else user.email = contact.email;
  }
  await user.save();

  const existing = isObjectId(addressId) ? await Address.findOne({ _id: addressId, user: userId }) : null;
  const address = existing ?? new Address({ user: userId, gpsAddress: '' });
  const moved =
    !!existing &&
    (existing.street !== delivery.address || existing.city !== delivery.city || matchRegion(existing.region) !== delivery.region);

  address.name = contact.name;
  address.phone = contact.phone;
  address.region = delivery.region;
  address.city = delivery.city;
  address.street = delivery.address;
  // A GPS code belongs to the old location, not the new one
  if (moved) address.gpsAddress = '';
  address.isDefault = true;
  await address.save();

  return { saved: true, message };
}
