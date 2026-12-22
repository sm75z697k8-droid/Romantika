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

// A dialog can hand focus back after a tap and still match :focus-visible.
// Keep the actual focus for navigation. Only change how actions are painted.
function usePointerFocus() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    function reset() { delete root.dataset.pointerFocus; }
    function pointer(event: PointerEvent) {
      if (event.isPrimary && event.button === 0) root.dataset.pointerFocus = '';
    }
    function activate(event: MouseEvent) {
      // Keyboard and assistive activations can arrive without a pointer.
      if (event.isTrusted && event.detail === 0) reset();
    }
    window.addEventListener('pointerdown', pointer, true);
    window.addEventListener('keydown', reset, true);
    window.addEventListener('click', activate, true);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('pointerdown', pointer, true);
      window.removeEventListener('keydown', reset, true);
      window.removeEventListener('click', activate, true);
      window.removeEventListener('blur', reset);
      reset();
    };
  }, []);
}

export function usePageGestures() {
  usePointerFocus();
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
    const fallback = !window.CSS?.supports('touch-action', 'pan-x pan-y');
    let frame = 0;
    let guarded = false;
    function releaseGuard() {
      root.removeEventListener('touchstart', blockMulti);
      root.removeEventListener('touchmove', blockMulti);
      guarded = false;
      frame = 0;
    }
    function apply() {
      // Keep pinch available until a magnified page has returned to 1×.
      const magnified = (viewport?.scale ?? 1) > 1.01;
      const mode = allow || magnified ? 'on' : 'off';
      if (root.dataset.pagePinch !== mode) root.dataset.pagePinch = mode;
      if (!touch) return;
      // Set up the fallback while zoomed, before a rapid second pinch can
      // reach a frame with stale touch-action. Leave normal scroll native.
      if (magnified || (fallback && !allow)) {
        cancelAnimationFrame(frame);
        frame = 0;
        if (guarded) return;
        root.addEventListener('touchstart', blockMulti, {passive: false});
        root.addEventListener('touchmove', blockMulti, {passive: false});
        guarded = true;
      } else if (guarded && !frame) {
        frame = requestAnimationFrame(() => { frame = requestAnimationFrame(releaseGuard); });
      }
    }
    apply();
    viewport?.addEventListener('resize', apply);
    if (!allow && touch) {
      root.addEventListener('gesturestart', block, {passive: false});
      root.addEventListener('gesturechange', block, {passive: false});
    }
    return () => {
      cancelAnimationFrame(frame);
      releaseGuard();
      viewport?.removeEventListener('resize', apply);
      root.removeEventListener('gesturestart', block);
      root.removeEventListener('gesturechange', block);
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
