import { useLayoutEffect, useRef, useEffect, useState } from 'react';
import { sections, localizedSection, type SectionId } from '../../app/routes';
import {shellCopy,type ShellLocale} from '../../app/shell-locale';
import './bottom-navigation.css';

// Cutouts stay transparent in both themes, including the refracted lens texture.
const solidIcon: Record<SectionId, string> = {
  home: 'M2 10Q2 9 3 8L10.5 2Q12 .8 13.5 2L21 8Q22 9 22 10V20Q22 22 20 22H15V14H9V22H4Q2 22 2 20Z',
  savings: 'M2 6Q2 2 6 2H18Q20 2 20 4V7Q22 7 22 10V12H17A3 3 0 0 0 17 18H22V19Q22 22 19 22H5Q2 22 2 19ZM6 4Q4 4 4 5.5T6 7H18V4ZM17 13.5H23V16.5H17A1.5 1.5 0 0 1 17 13.5Z',
  wedding: 'M1 9L5.5 3H9L6.5 9ZM8 9L10.5 3H13.5L16 9ZM17.5 9L15 3H18.5L23 9ZM1 10.5H6.6L10.4 21ZM8.2 10.5H15.8L12 22.5ZM17.4 10.5H23L13.6 21Z',
  journey: 'M12 22C9 19 1 14 1 8.3C1 2.2 8 .1 12 5C16 .1 23 2.2 23 8.3C23 14 15 19 12 22Z',
  more: 'M1 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M18 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
};

type Props = { active: SectionId; locale?:ShellLocale };

// A fixed dock needs the compositor's live backdrop during momentum scrolling.
// Only the moving selection lens samples the tab track.
type Glass = {
  Lens: typeof import('../liquid-glass/glass-lens').GlassLens;
};

// Load the renderer only for a visible mobile dock. Keep navigation independent
// of chunk availability, GPU support and the first lens frame.
function useDockGlass() {
  const [glass, setGlass] = useState<Glass>();
  useEffect(() => {
    const media = matchMedia('(max-width: 1023px) and (forced-colors: none) and (prefers-contrast: no-preference)');
    const opaque = matchMedia('(prefers-reduced-transparency: reduce)');
    let mounted = true;
    const enabled = () => mounted && media.matches && !opaque.matches;
    function sync() {
      if (!enabled()) return setGlass(undefined);
      import('../liquid-glass/glass-lens')
      .then(({ GlassLens }) => {
        if (enabled()) setGlass({ Lens: GlassLens });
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
    <nav className="bottom-nav" aria-label={shellCopy[locale].navigation}>
      <div ref={track} data-glass-host="" data-dock-lens="" className="bottom-nav-track">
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
                <span className="bottom-nav-icon">
                  <Icon size={26} strokeWidth={1.8} aria-hidden="true"/>
                  <svg data-lens-fill="" aria-hidden="true" width="26" height="26" viewBox="0 0 24 24">
                    <path fill="currentColor" fillRule="evenodd" d={solidIcon[id]}/>
                  </svg>
                </span>
                <span className="bottom-nav-label">{label}</span>
              </span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
