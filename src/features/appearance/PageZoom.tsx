import {useLayoutEffect, useSyncExternalStore} from 'react';
import type {ShellLocale} from '../../app/shell-locale';
import './page-zoom.css';

// A browser preference shared by the signed-out header and signed-in screens.
const key = 'romantika.pagePinch';
function readPreference() {
  try { return localStorage.getItem(key) === 'true'; }
  catch { return false; }
}
let enabled = readPreference();
const listeners = new Set<() => void>();
function update(next: boolean) {
  if (enabled === next) return;
  enabled = next;
  listeners.forEach(notify => notify());
}
function sync(event: StorageEvent) {
  if (event.key === key || event.key === null) update(readPreference());
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) window.addEventListener('storage', sync);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) window.removeEventListener('storage', sync);
  };
}
export function usePagePinch() {
  return useSyncExternalStore(subscribe, () => enabled, () => false);
}
export function setPagePinch(next: boolean) {
  try {
    if (next) localStorage.setItem(key, 'true');
    else localStorage.removeItem(key);
  } catch { /* Keep the selection for this visit if storage is blocked. */ }
  update(next);
}

export function usePageGestures() {
  const allow = usePagePinch();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    // WebKit's legacy gesture events can bypass touch-action. Leave single
    // touches, keyboard and wheel events to the browser.
    function block(event: Event) {
      if (root.dataset.pagePinch === 'off' && event.cancelable && !event.defaultPrevented) {
        event.preventDefault();
      }
    }
    function blockMulti(event: TouchEvent) {
      if (event.touches.length > 1) block(event);
    }
    const touch = navigator.maxTouchPoints > 0;
    let frame = 0;
    function releaseGuard() {
      root.removeEventListener('touchstart', blockMulti);
    }
    function apply() {
      // Keep pinch available until a magnified page has returned to 1×.
      const mode = allow || (viewport?.scale ?? 1) > 1.01 ? 'on' : 'off';
      if (mode === root.dataset.pagePinch) return;
      root.dataset.pagePinch = mode;
      if (!touch || allow) return;
      // The compositor can still use the previous touch-action until paint.
      // Guard a second pinch in that interval only, then resume native scroll.
      root.addEventListener('touchstart', blockMulti, {passive: false});
      cancelAnimationFrame(frame);
      if (mode === 'off') {
        frame = requestAnimationFrame(() => { frame = requestAnimationFrame(releaseGuard); });
      }
    }
    apply();
    if (!allow) viewport?.addEventListener('resize', apply);
    if (!allow && touch) {
      root.addEventListener('gesturestart', block, {passive: false});
      root.addEventListener('gesturechange', block, {passive: false});
      if (!window.CSS?.supports('touch-action', 'pan-x pan-y')) {
        root.addEventListener('touchmove', blockMulti, {passive: false});
      }
    }
    return () => {
      cancelAnimationFrame(frame);
      releaseGuard();
      viewport?.removeEventListener('resize', apply);
      root.removeEventListener('gesturestart', block);
      root.removeEventListener('gesturechange', block);
      root.removeEventListener('touchmove', blockMulti);
      delete root.dataset.pagePinch;
    };
  }, [allow]);
}

type SwitchProps = {locale: ShellLocale; checked: boolean; onChange: (next: boolean) => void};
export function PageZoomSwitch({locale, checked, onChange}: SwitchProps) {
  return (
    <button type="button" className="page-zoom-switch" role="switch" aria-checked={checked}
      onClick={() => onChange(!checked)}>
      <span>{locale === 'ms' ? 'Cubit untuk zum halaman' : 'Pinch to zoom pages'}</span>
      <span className="page-zoom-track" aria-hidden="true"/>
    </button>
  );
}
