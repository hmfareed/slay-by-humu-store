// The store's name and public address, for absolute URLs in link previews,
// the sitemap and search engine data. FRONTEND_URL wins when set.
// No database or server imports, so any page or layout can use it cheaply.
export const SITE_NAME = 'Slay by Humu';

export const SITE_URL = (() => {
  const raw = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return 'https://slaybyhumu.vercel.app';
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
})();
