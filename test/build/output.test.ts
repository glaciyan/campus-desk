/**
 * What `vite build` and `wrangler deploy` produce (built once in
 * globalSetup.ts). A plugin, bundler or Wrangler upgrade can change this
 * output without failing the build itself.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, inject, it } from 'vitest';

const root = inject('buildDir');
const dist = join(root, 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const read = (path: string) => readFileSync(join(dist, path), 'utf8');

/** Root-relative asset URLs in index.html. */
const htmlRefs = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);

/** The entry chunk plus every chunk it imports statically: what the first page load runs. */
function initialChunks(): string[] {
  const entry = /<script type="module"[^>]*src="\/(assets\/[^"]+\.js)"/.exec(html)?.[1];
  if (!entry) throw new Error('index.html has no module script');
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const code = read(file);
    // Static imports only (`import{..}from"./x.js"`, `import"./x.js"`); `import("./x.js")` is lazy.
    for (const m of code.matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([^"']+\.js)["']/g)) visit(join('assets', m[1]));
  };
  visit(entry);
  return [...seen];
}

const allChunks = readdirSync(join(dist, 'assets'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => join('assets', f));

/** A class name only CodeMirror's view module writes. */
const CODEMIRROR = 'cm-scroller';

describe('frontend build', () => {
  it('links the entry script, the stylesheet and the favicon', () => {
    expect(html).toMatch(/<script type="module" crossorigin src="\/assets\/index-[\w-]+\.js"><\/script>/);
    expect(html).toMatch(/<link rel="stylesheet" crossorigin href="\/assets\/index-[\w-]+\.css">/);
    expect(html).toContain('<title>Campus Desk</title>');
    expect(html).toContain('<div id="root"></div>');
    for (const ref of htmlRefs) expect(existsSync(join(dist, ref)), `${ref} exists`).toBe(true);
  });

  it('preloads the latin Figtree font (the preloadFont plugin in vite.config.ts)', () => {
    const preload = /<link rel="preload" href="(\/assets\/figtree-latin-wght-normal-[\w-]+\.woff2)" as="font" type="font\/woff2" crossorigin>/.exec(
      html
    );
    expect(preload, 'font preload in index.html').not.toBeNull();
    expect(existsSync(join(dist, preload![1]))).toBe(true);
    // The same file the stylesheet asks for, so the preload is actually used.
    const css = read(htmlRefs.find((ref) => ref.endsWith('.css'))!.slice(1));
    expect(css).toContain(preload![1]);
    expect(html).not.toContain('latin-ext-wght-normal');
  });

  it('keeps CodeMirror out of the first load (ADR 0001)', () => {
    const initial = initialChunks();
    const lazy = allChunks.filter((f) => !initial.includes(f));
    // The marker must exist somewhere, or this check proves nothing.
    expect(lazy.filter((f) => read(f).includes(CODEMIRROR)), 'a lazy chunk holds CodeMirror').not.toHaveLength(0);
    for (const file of initial) expect(read(file).includes(CODEMIRROR), `${file} is free of CodeMirror`).toBe(false);
  });

  it('keeps the first load within budget', () => {
    // About 530 kB in December 2026. A sudden jump usually means a dependency
    // stopped tree-shaking or something lazy became static: look before raising this.
    const BUDGET = 800 * 1024;
    const size = initialChunks().reduce((sum, f) => sum + statSync(join(dist, f)).size, 0);
    expect(size).toBeLessThan(BUDGET);
  });

  it('ships the security headers and the favicons', () => {
    const headers = read('_headers');
    expect(headers).toMatch(/Content-Security-Policy: default-src 'self'; script-src 'self';/);
    expect(headers).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable');
    expect(existsSync(join(dist, 'favicon.svg'))).toBe(true);
    expect(existsSync(join(dist, 'favicon-warm.svg'))).toBe(true);
  });

  it('loads nothing from other origins (the CSP would block it)', () => {
    expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    const css = read(htmlRefs.find((ref) => ref.endsWith('.css'))!.slice(1));
    expect(css).not.toMatch(/url\((['"]?)(?:https?:)?\/\//);
    expect(css).not.toMatch(/@import\s/);
  });
});

describe('worker bundle', () => {
  const worker = readFileSync(join(root, 'worker', 'index.js'), 'utf8');

  it('bundles into one module with a default export', () => {
    expect(worker).toMatch(/export\s*\{[^}]*\bas default\b[^}]*\}|export default /);
    expect(worker).toContain('/api/vault');
  });

  it('needs no Node.js built-ins (the Worker runs without nodejs_compat)', () => {
    expect(worker).not.toMatch(/from\s*["']node:/);
    expect(worker).not.toMatch(/require\(["']node:/);
  });

  it('stays far below the Workers script size limit', () => {
    expect(worker.length).toBeLessThan(512 * 1024);
  });
});
