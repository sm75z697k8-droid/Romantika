import type { CSSProperties } from 'react';
import { sections, type SectionId } from '../../app/routes';
import './bottom-navigation.css';

type Props = { active: SectionId };

export function BottomNavigation({ active }: Props) {
  const activeIndex = sections.findIndex(section => section.id === active);
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <div className="bottom-nav-track" style={{ '--active-index': activeIndex } as CSSProperties}>
        <div className="bottom-nav-indicator" aria-hidden="true"><span/></div>
        {sections.map(({ id, label, Icon }) => (
          <a key={id} href={'#' + id} className="bottom-nav-link"
            aria-current={active === id ? 'page' : undefined}>
            <span className="bottom-nav-icon"><Icon size={21} strokeWidth={active === id ? 1.9 : 1.65} aria-hidden="true"/></span>
            <span className="bottom-nav-label">{label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
