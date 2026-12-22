import { useLayoutEffect, useRef, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { sections, localizedSection, type SectionId } from '../../app/routes';
import {shellCopy,type ShellLocale} from '../../app/shell-locale';
import './bottom-navigation.css';

type Props = { active: SectionId; locale?:ShellLocale };

type Layer = typeof import('../liquid-glass/glass-layer').GlassLayer;

// Load the renderer only for a visible mobile dock. Keep navigation independent
// of chunk availability, GPU support and the first painted glass frame.
function DockGlass() {
  const [Layer, setLayer] = useState<Layer>();
  useEffect(() => {
    const media = matchMedia('(max-width: 1023px) and (forced-colors: none) and (prefers-contrast: no-preference)');
    const opaque = matchMedia('(prefers-reduced-transparency: reduce)');
    let mounted = true;
    const enabled = () => mounted && media.matches && !opaque.matches;
    function sync() {
      if (!enabled()) return setLayer(undefined);
      import('../liquid-glass/glass-layer').then(({ GlassLayer }) => {
        if (enabled()) setLayer(() => GlassLayer);
      }).catch(() => { /* The CSS surface remains fully functional offline. */ });
    }
    sync();
    media.addEventListener('change', sync);
    opaque.addEventListener('change', sync);
    return () => {
      mounted = false;
      media.removeEventListener('change', sync);
      opaque.removeEventListener('change', sync);
    };
  }, []);
  return Layer ? <Layer material="clear" tint={0.72} blur={12} swell={false} pull={false}/> : null;
}

export function BottomNavigation({ active,locale='en' }: Props) {
  const activeIndex = sections.findIndex(section => section.id === active);
  const previousIndex = useRef(activeIndex);
  const bubbleRef = useRef<HTMLSpanElement>(null);

  // Position is handled by a CSS transition; independently deform the bubble.
  // Keeping one position element allows rapid navigation to retarget smoothly.
  useLayoutEffect(() => {
    const from = previousIndex.current;
    previousIndex.current = activeIndex;
    const bubble = bubbleRef.current;
    if (!bubble || from === activeIndex || typeof bubble.animate !== 'function') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;
    const stretch = 1 + Math.min(Math.abs(activeIndex - from) * 0.06, 0.18);
    const direction = activeIndex > from ? 'left center' : 'right center';
    const animation = bubble.animate([
      { transform: 'scale(1, 1)', transformOrigin: direction, offset: 0 },
      { transform: `scale(${stretch}, .94)`, transformOrigin: direction, offset: .28 },
      { transform: 'scale(.97, 1.015)', transformOrigin: direction, offset: .76 },
      { transform: 'scale(1, 1)', transformOrigin: direction, offset: 1 },
    ], { duration: 420, easing: 'cubic-bezier(.2,.65,.3,1)' });
    const onPreferenceChange = () => { if (reducedMotion.matches) animation.cancel(); };
    reducedMotion.addEventListener('change', onPreferenceChange);
    return () => {
      animation.cancel();
      reducedMotion.removeEventListener('change', onPreferenceChange);
    };
  }, [activeIndex]);

  return (
    <nav data-glass-host="" className="bottom-nav" aria-label={shellCopy[locale].navigation}>
      <DockGlass/>
      <div className="bottom-nav-track" style={{ '--active-index': activeIndex } as CSSProperties}>
        <div className="bottom-nav-indicator" aria-hidden="true"><span ref={bubbleRef}/></div>
        {sections.map(({ id, Icon }) => (
          <a key={id} href={'#' + id} className="bottom-nav-link"
            aria-current={active === id ? 'page' : undefined}>
            <span className="bottom-nav-icon"><Icon size={21} strokeWidth={active === id ? 1.9 : 1.55} aria-hidden="true"/></span>
            <span className="bottom-nav-label">{localizedSection(id,locale).label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
