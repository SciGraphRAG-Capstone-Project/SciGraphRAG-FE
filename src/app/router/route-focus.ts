import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { routeTitle } from './route-metadata';

export function focusMainContent() {
  document.getElementById('main-content')?.focus({ preventScroll: true });
}

export function useRouteReady(failed = false) {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const readyPath = useRef<string | null>(null);
  useEffect(() => {
    if (readyPath.current === pathname) return;
    readyPath.current = pathname;
    document.title = `SciGraph — ${failed ? 'Unable to open page' : routeTitle(pathname)}`;
    const main = document.getElementById('main-content');
    const active = document.activeElement;
    // Leave an open control in place while a delayed page finishes loading.
    if (active?.getAttribute('aria-expanded') === 'true') return;
    // Preserve native back/forward restoration while opening new screens at the top.
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    // A lazy initial page must not dismiss a header control the user has already opened.
    if (
      navigationType === 'POP' &&
      active &&
      active !== document.body &&
      active !== document.documentElement &&
      !main?.contains(active)
    )
      return;
    focusMainContent();
  }, [pathname, navigationType, failed]);
}
