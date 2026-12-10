'use client';

import { useState } from 'react';
import MagneticButton from '@/components/MagneticButton';
import { contactMessage, formatPhoneDisplay, whatsappLink } from '@/src/lib/contact';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { SITE_NAME } from '@/src/lib/site';

const inputClass =
  'w-full bg-transparent border border-brand-text/20 text-brand-text px-4 py-3 focus:outline-none focus:border-brand-accent transition-colors';

export default function ContactPage() {
  const { settings } = useStoreSettings();
  const brand = settings.storeName || SITE_NAME;
  const displayPhone = formatPhoneDisplay(settings.contactPhone);

  const [form, setForm] = useState({ name: '', orderNumber: '', message: '' });
  const [opened, setOpened] = useState(false);

  const update = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [field]: e.target.value });

  const buildWhatsAppUrl = () =>
    whatsappLink(contactMessage({ ...form, storeName: brand }), settings.contactPhone);

  // The form drafts the message in WhatsApp (the app on phones, WhatsApp Web on computers)
  // for the customer to send. Nothing is sent from here.
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const url = buildWhatsAppUrl();
    // Not 'noopener' in the features: with it, window.open always returns null
    // and the fallback below would fire every time
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
    // The new tab was blocked; open WhatsApp here instead
    else window.location.href = url;
    setOpened(true);
  };

  return (
    <div className="bg-brand-bg min-h-screen text-brand-text pt-32 pb-24 font-sans">
      <div className="max-w-4xl mx-auto px-6 lg:px-8">
        <h1 className="text-4xl md:text-5xl font-serif mb-8 text-center">Contact Us</h1>
        <p className="text-center text-brand-text/80 mb-12 max-w-xl mx-auto">
          We would love to hear from you. Whether you have a question about our products, need assistance with an order, or just want to share your {brand} experience, our team is here to help.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          {/* Contact Info */}
          <div className="space-y-8">
            <div>
              <h3 className="text-sm tracking-[0.2em] font-bold text-brand-accent uppercase mb-2">WhatsApp</h3>
              <a
                href={whatsappLink(undefined, settings.contactPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-text/80 hover:text-brand-accent transition-colors"
              >
                {displayPhone}
              </a>
              <p className="text-brand-text/60 text-sm mt-1">The fastest way to reach us about an order.</p>
            </div>
            {settings.contactEmail && (
              <div>
                <h3 className="text-sm tracking-[0.2em] font-bold text-brand-accent uppercase mb-2">Email</h3>
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="text-brand-text/80 hover:text-brand-accent transition-colors"
                >
                  {settings.contactEmail}
                </a>
                <p className="text-brand-text/60 text-sm mt-1">For general inquiries and support.</p>
              </div>
            )}
            <div>
              <h3 className="text-sm tracking-[0.2em] font-bold text-brand-accent uppercase mb-2">Business Hours</h3>
              <p className="text-brand-text/80">Monday - Friday: 9:00 AM - 6:00 PM (GMT)</p>
              <p className="text-brand-text/80">Saturday - Sunday: Closed</p>
            </div>
            <div>
              <h3 className="text-sm tracking-[0.2em] font-bold text-brand-accent uppercase mb-2">Social Media</h3>
              <p className="text-brand-text/80">Follow us on Instagram: @slaybyhumu</p>
            </div>
          </div>

          {/* Contact Form */}
          <div>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="name" className="block text-sm font-bold text-brand-text/80 mb-2">Name</label>
                <input
                  type="text"
                  id="name"
                  required
                  autoComplete="name"
                  value={form.name}
                  onChange={update('name')}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="orderNumber" className="block text-sm font-bold text-brand-text/80 mb-2">
                  Order number <span className="font-normal text-brand-text/50">(optional)</span>
                </label>
                <input
                  type="text"
                  id="orderNumber"
                  placeholder="SBH-XXXXXXXX"
                  value={form.orderNumber}
                  onChange={update('orderNumber')}
                  className={`${inputClass} uppercase placeholder:normal-case`}
                />
              </div>
              <div>
                <label htmlFor="message" className="block text-sm font-bold text-brand-text/80 mb-2">Message</label>
                <textarea
                  id="message"
                  rows={5}
                  required
                  value={form.message}
                  onChange={update('message')}
                  className={`${inputClass} resize-none`}
                ></textarea>
              </div>
              {opened && (
                <p className="text-sm text-brand-text/80" role="status">
                  WhatsApp should now be open with your message. Tap <strong>Send</strong> there to reach us.{' '}
                  <a href={buildWhatsAppUrl()} target="_blank" rel="noopener noreferrer" className="text-brand-accent underline">
                    Open it again
                  </a>
                </p>
              )}
              <MagneticButton>
                <button type="submit" className="bg-brand-accent hover:bg-[var(--color-brand-accent-hover)] text-white text-xs font-bold tracking-widest uppercase px-8 py-4 transition-colors w-full">
                  Send on WhatsApp
                </button>
              </MagneticButton>
              <p className="text-xs text-brand-text/50 text-center">
                Opens WhatsApp with your message ready to send. We reply there, usually within business hours.
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
