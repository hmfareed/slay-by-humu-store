import { describe, expect, it } from 'vitest';
import { contactMessage, customerWhatsappLink, whatsappLink } from '@/src/lib/contact';

describe('contact form WhatsApp message', () => {
  it('drafts a message with the name, order number and text', () => {
    expect(contactMessage({ name: ' Ama ', orderNumber: ' sbh-7k3f9qxm ', message: ' Where is my wig? ' })).toBe(
      'Hi Slay by Humu, this is Ama.\nOrder: SBH-7K3F9QXM\n\nWhere is my wig?',
    );
  });

  it('leaves out the order line when there is no order number', () => {
    expect(contactMessage({ name: 'Ama', orderNumber: '  ', message: 'Do you ship to Kumasi?' })).toBe(
      'Hi Slay by Humu, this is Ama.\n\nDo you ship to Kumasi?',
    );
  });

  it('builds a wa.me link to the store with the message encoded', () => {
    expect(whatsappLink()).toBe('https://wa.me/233544886256');
    const url = new URL(whatsappLink('Hi & thanks?\nOrder: #1'));
    expect(url.origin + url.pathname).toBe('https://wa.me/233544886256');
    expect(url.searchParams.get('text')).toBe('Hi & thanks?\nOrder: #1');
  });

  it('builds a customer WhatsApp link only when a valid customer phone is provided', () => {
    expect(customerWhatsappLink('')).toBeNull();
    expect(customerWhatsappLink('123')).toBeNull();
    expect(customerWhatsappLink('024 123 4567', 'Hello')).toBe('https://wa.me/233241234567?text=Hello');
    expect(customerWhatsappLink('+233544886256')).toBe('https://wa.me/233544886256');
  });
});
