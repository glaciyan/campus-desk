/**
 * jsdom lacks a few browser APIs the app and CodeMirror touch. The shims
 * below are minimal stand-ins (no layout happens in jsdom), not behavior
 * under test.
 */
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// CodeMirror measures text through ranges; jsdom has no layout.
const emptyRect = () => new DOMRect(0, 0, 0, 0);
const emptyRects = () => Object.assign([] as DOMRect[], { item: () => null }) as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = emptyRect;
Range.prototype.getClientRects = emptyRects;

// liveMarkdown re-measures list indents once web fonts load.
if (!('fonts' in document)) {
  Object.defineProperty(document, 'fonts', {
    value: { addEventListener() {}, removeEventListener() {}, ready: Promise.resolve() },
  });
}

// jsdom logs "Not implemented" for canvas; liveMarkdown copes with a null context.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

// The Large Task opens and closes with the Web Animations API: finish at once.
if (!Element.prototype.animate) {
  Element.prototype.animate = function () {
    const finished = Promise.resolve();
    return { finished, cancel() {}, finish() {}, play() {}, pause() {}, onfinish: null } as unknown as Animation;
  };
}

// Nothing is ever resized in jsdom.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// The search bar scrolls its highlighted result into view.
Element.prototype.scrollIntoView ??= function () {};
Element.prototype.scrollTo ??= function () {};

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
