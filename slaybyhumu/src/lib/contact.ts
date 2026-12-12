import { SITE_NAME } from './site';

// The store's default WhatsApp number, in international format without "+" (as wa.me wants it)
export const STORE_WHATSAPP = '233544886256';

// Normalizes a phone number (e.g. "054 488 6256", "+233 54 488 6256", "233544886256")
// into the international digits-only format that wa.me expects. Falls back to STORE_WHATSAPP.
export function normalizeWhatsAppPhone(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return STORE_WHATSAPP;
  // Local Ghanaian 10-digit format starting with 0 (e.g. 0544886256 -> 233544886256)
  if (digits.length === 10 && digits.startsWith('0')) {
    return `233${digits.slice(1)}`;
  }
  if (digits.length >= 9 && digits.length <= 15) {
    return digits;
  }
  return STORE_WHATSAPP;
}

// Formats a stored phone number cleanly for display (Ghana numbers as "+233 XX XXX XXXX").
export function formatPhoneDisplay(phone?: string | null): string {
  const trimmed = (phone || '').trim();
  const digits = normalizeWhatsAppPhone(trimmed);
  if (digits.length === 12 && digits.startsWith('233')) {
    return `+${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }
  return trimmed || `+${STORE_WHATSAPP.slice(0, 3)} ${STORE_WHATSAPP.slice(3, 5)} ${STORE_WHATSAPP.slice(5, 8)} ${STORE_WHATSAPP.slice(8)}`;
}

// Formats a tel: href safely from a stored phone number.
export function phoneHref(phone?: string | null): string {
  return `tel:+${normalizeWhatsAppPhone(phone)}`;
}

// A wa.me link that opens a chat with the store, optionally with a message
// already typed for the customer to send.
export const whatsappLink = (text?: string, phone?: string | null) =>
  `https://wa.me/${normalizeWhatsAppPhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

// A wa.me link to message a customer directly from the admin panel.
// Returns null if the customer has no valid phone number (never falls back to the store's own number).
export function customerWhatsappLink(phone?: string | null, text?: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  let normalized: string | null = null;
  if (digits.length === 10 && digits.startsWith('0')) {
    normalized = `233${digits.slice(1)}`;
  } else if (digits.length >= 9 && digits.length <= 15) {
    normalized = digits;
  }
  if (!normalized) return null;
  return `https://wa.me/${normalized}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// The message the contact form drafts in WhatsApp
export function contactMessage({
  name,
  orderNumber,
  message,
  storeName,
}: {
  name: string;
  orderNumber?: string;
  message: string;
  storeName?: string;
}) {
  const brand = (storeName || '').trim() || SITE_NAME;
  const lines = [`Hi ${brand}, this is ${name.trim()}.`];
  const order = orderNumber?.trim().toUpperCase();
  if (order) lines.push(`Order: ${order}`);
  lines.push('', message.trim());
  return lines.join('\n');
}

// The pre-filled WhatsApp message when a shopper asks about a specific product
export function productInquiryMessage({
  productName,
  price,
  productUrl,
  isSoldOut,
  storeName,
}: {
  productName: string;
  price: number;
  productUrl?: string;
  isSoldOut?: boolean;
  storeName?: string;
}) {
  const brand = (storeName || '').trim() || SITE_NAME;
  const priceText = `₵${Number(price || 0).toFixed(2)}`;
  const opening = isSoldOut
    ? `Hi ${brand}, is "${productName}" (${priceText}) going to be restocked soon?`
    : `Hi ${brand}, I have a question about "${productName}" (${priceText}).`;
  return productUrl ? `${opening}\n${productUrl}` : opening;
}
