import { sections, type SectionId } from '../../app/routes';
import './desktop-sidebar.css';

type Props = { active: SectionId };

export function DesktopSidebar({ active }: Props) {
  return (
    <aside className="desktop-sidebar">
      <nav className="desktop-sidebar-nav" aria-label="Main navigation">
        <div className="sidebar-caption">Our space</div>
        {sections.map(({ id, label, Icon }) => (
          <a key={id} href={'#' + id}
            className={'sidebar-link' + (id === 'more' ? ' sidebar-link-more' : '')}
            aria-current={active === id ? 'page' : undefined}>
            <Icon size={21} strokeWidth={active === id ? 1.9 : 1.55} aria-hidden="true"/>
            <span>{label}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar-signature">
        <div className="sidebar-monogram" aria-hidden="true"/>
        <p>Every little step<br/>brings us closer.</p>
      </div>
    </aside>
  );
}
