import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { createRequire } from 'node:module';
import { useId } from 'react';

// The library returns the same "test-id" for every component in NODE_ENV=test.
// Use the browser's React ID behavior so Select and Drawer aria references stay unique.
// Ant Design's CommonJS imports bypass vi.mock, so repair the cached hook as well.
function useStableTestId(providedId?: string) {
  const generatedId = useId();
  return providedId || generatedId;
}
const testRequire = createRequire(import.meta.url);
const commonJsIdHook = testRequire('@rc-component/util/lib/hooks/useId') as {
  default: (providedId?: string) => string;
};
commonJsIdHook.default = useStableTestId;

vi.mock('@rc-component/util', async (importOriginal) => {
  const original = await importOriginal<typeof import('@rc-component/util')>();
  const React = await import('react');
  return {
    ...original,
    useId: function useStableModuleTestId(providedId?: string) {
      const generatedId = React.useId();
      return providedId || generatedId;
    },
  };
});

configure({ asyncUtilTimeout: 5000 });
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);
window.scrollTo = vi.fn();
Element.prototype.scrollTo = vi.fn();
const getStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = (element: Element) => getStyle(element);
afterEach(() => {
  cleanup();
  localStorage.removeItem('scigraph-theme');
  // CSS-in-JS nodes outlive unmounted roots. Keep each DOM case isolated so
  // old theme variables do not accumulate or slow JSDOM's style matching.
  document.head
    .querySelectorAll('style[data-css-hash], style[data-rc-order]')
    .forEach((node) => node.remove());
});
