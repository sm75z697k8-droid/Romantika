import { useLayoutEffect, useRef, useEffect, useState } from 'react';
import { sections, localizedSection, type SectionId } from '../../app/routes';
import {shellCopy,type ShellLocale} from '../../app/shell-locale';
import './bottom-navigation.css';

type Props = { active: SectionId; locale?:ShellLocale };

// Keep the light fixed as a finger moves. The dock CSS supplies a single
// contact shadow for both the rendered glass and the low-transparency surface.
const dockOptics = {
  cursorLight: false, shadow: 0,
  bevel: 0.48, rim: 0.22, rimWidth: 0.62, fresnel: 0.24,
  inner: 0.18, reflection: 0.35, caustic: 0.08, mirror: 0.16,
  outlineColor: '#343039', outlineAlpha: 0.19, outlineWidth: 0.7,
  dark: { tint: 0.67, outlineColor: '#F8F3F7', outlineAlpha: 0.17 },
};

type Glass = {
  Layer: typeof import('../liquid-glass/glass-layer').GlassLayer;
  Lens: typeof import('../liquid-glass/glass-lens').GlassLens;
};

// Load the renderer only for a visible mobile dock. Keep navigation independent
// of chunk availability, GPU support and the first painted glass frame.
function useDockGlass() {
  const [glass, setGlass] = useState<Glass>();
  useEffect(() => {
    const media = matchMedia('(max-width: 1023px) and (forced-colors: none) and (prefers-contrast: no-preference)');
    const opaque = matchMedia('(prefers-reduced-transparency: reduce)');
    let mounted = true;
    const enabled = () => mounted && media.matches && !opaque.matches;
    function sync() {
      if (!enabled()) return setGlass(undefined);
      Promise.all([import('../liquid-glass/glass-layer'), import('../liquid-glass/glass-lens')])
      .then(([{ GlassLayer }, { GlassLens }]) => {
        if (enabled()) setGlass({ Layer: GlassLayer, Lens: GlassLens });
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
  return glass;
}

export function BottomNavigation({ active,locale='en' }: Props) {
  const glass = useDockGlass();
  const track = useRef<HTMLDivElement>(null);
  const [wrapped, setWrapped] = useState(false);

  // The horizontal lens cannot resolve two rows at enlarged text sizes.
  useLayoutEffect(() => {
    const row = track.current!;
    const measure = () => {
      const links = row.querySelectorAll('a');
      setWrapped(links[0].offsetTop !== links[links.length - 1].offsetTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  return (
    <nav data-glass-host="" className="bottom-nav" aria-label={shellCopy[locale].navigation}>
      {glass && <glass.Layer material="clear" optics={dockOptics} tint={0.61} blur={1.6} swell={false} pull={false}/>}
      <div ref={track} data-glass-host="" className="bottom-nav-track">
        {glass && !wrapped && <glass.Lens value={active} orientation="horizontal"/>}
        {sections.map(({ id, Icon }) => {
          const label = localizedSection(id,locale).label;
          const selected = active === id;
          return (
            <a key={id} href={'#' + id} className="bottom-nav-link" draggable={false}
              aria-label={label} aria-current={selected ? 'page' : undefined}>
              {/* The lens measures visual tab faces. Assistive technology sees only the native links. */}
              <span className="bottom-nav-face" role="tab" aria-hidden="true">
                {selected && <span data-glass-highlight="" className="bottom-nav-indicator"/>}
                <span className="bottom-nav-icon"><Icon size={21} strokeWidth={selected ? 2.15 : 1.8} aria-hidden="true"/></span>
                <span className="bottom-nav-label">{label}</span>
              </span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
