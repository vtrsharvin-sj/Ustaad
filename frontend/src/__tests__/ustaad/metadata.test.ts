import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const root = path.resolve(__dirname, '../../..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

describe('index.html metadata', () => {
  it('has the Ustaad title', () => {
    const m = html.match(/<title>(.*?)<\/title>/);
    expect(m?.[1]).toMatch(/^Ustaad/);
    expect(m?.[1]).toMatch(/Tamil/);
  });

  it('has an Ustaad description and share tags', () => {
    expect(html).toMatch(/<meta name="description" content="Ustaad[^"]+"/);
    expect(html).toMatch(/<meta property="og:title" content="Ustaad/);
    expect(html).toMatch(/<meta property="og:description" content="[^"]+"/);
  });

  it('uses the navy theme colour', () => {
    expect(html).toMatch(/<meta name="theme-color" content="#0B1020"/);
  });

  it('shares the Ustaad card and links the fallback to the course repository', () => {
    const fallback = html.split('id="root-seo"')[1].split('</main>')[0];
    expect(fallback).toContain('https://github.com/vtrsharvin-sj/Ustaad');
    expect(fallback).not.toMatch(/velxio/i);
    for (const tag of ['og:image', 'twitter:image']) {
      expect(html).toContain(`"${tag}" content="https://sharvin.dev/og-image.png"`);
    }
    const card = readFileSync(path.join(root, 'public/og-image.svg'), 'utf8');
    expect(card).toContain('Ustaad');
    expect(card).not.toMatch(/velxio/i);
  });

  it('links favicons that exist on disk', () => {
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"/);
    expect(html).toMatch(/rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
    for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']) {
      expect(existsSync(path.join(root, 'public', f))).toBe(true);
    }
  });

  it('keeps the theme pre-paint script and the desktop splash', () => {
    expect(html).toContain("setAttribute('data-theme', resolved)");
    expect(html).toContain('velxio-splash');
  });
});
