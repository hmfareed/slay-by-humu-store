// The store's WhatsApp number, in international format without "+" (as wa.me wants it)
export const STORE_WHATSAPP = '233544886256';

// A wa.me link that opens a chat with the store, optionally with a message
// already typed for the customer to send.
export const whatsappLink = (text?: string) =>
  `https://wa.me/${STORE_WHATSAPP}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

// The message the contact form drafts in WhatsApp
export function contactMessage({ name, orderNumber, message }: { name: string; orderNumber?: string; message: string }) {
  const lines = [`Hi Slay by Humu, this is ${name.trim()}.`];
  const order = orderNumber?.trim().toUpperCase();
  if (order) lines.push(`Order: ${order}`);
  lines.push('', message.trim());
  return lines.join('\n');
}
