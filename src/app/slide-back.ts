import { flushSync } from 'react-dom';
import './slide-back.css';

let pending = false;

// Only explicit in-app Back actions use this. The browser owns history
// gestures, and existing guards decide whether a screen can be left.
export function slideBack(leave: () => void) {
  if (pending) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!document.startViewTransition || motion.matches || document.hidden ||
      document.querySelector('dialog[open]') || !window.matchMedia('(max-width: 1023px)').matches) {
    leave();
    return;
  }

  const root = document.documentElement;
  pending = true;
  root.dataset.slideBack = '';
  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    flushSync(leave);
  };
  const clear = () => {
    delete root.dataset.slideBack;
    pending = false;
  };
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(commit);
  } catch (error) {
    clear();
    if (committed) throw error;
    leave();
    return;
  }

  const skip = () => transition.skipTransition();
  const finish = () => {
    document.removeEventListener('visibilitychange', skip);
    window.removeEventListener('pagehide', skip);
    window.removeEventListener('hashchange', skip);
    motion.removeEventListener('change', skip);
    clear();
  };
  document.addEventListener('visibilitychange', skip);
  window.addEventListener('pagehide', skip);
  window.addEventListener('hashchange', skip);
  motion.addEventListener('change', skip);
  // Skipping the visual effect still commits the navigation once.
  void transition.ready.catch(() => {});
  void transition.finished.then(finish, finish);
}
