import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichText } from '@/components/AIChat';

const render = (text: string) => renderToStaticMarkup(createElement(RichText, { text, onNavigate: () => {} }));

describe('chat message formatting', () => {
  it('renders bold text and store links', () => {
    const html = render('**Returns:** see the [Refund Policy](/refund-policy)');
    expect(html).toContain('<strong>Returns:</strong>');
    expect(html).toMatch(/<a [^>]*href="\/refund-policy"[^>]*>Refund Policy<\/a>/);
  });

  it('never turns typed text into markup', () => {
    const html = render('<img src=x onerror="alert(1)"> **<script>alert(2)</script>**');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });

  it('leaves links outside the store as plain text', () => {
    for (const href of ['javascript:alert(1)', 'https://evil.example', '//evil.example']) {
      const html = render(`[click me](${href})`);
      expect(html).not.toContain('<a');
      expect(html).toContain('[click me]');
    }
  });
});
