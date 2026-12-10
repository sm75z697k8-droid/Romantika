import { sections, localizedSection, type SectionId } from '../../app/routes';
import {shellCopy,type ShellLocale} from '../../app/shell-locale';
import './desktop-sidebar.css';

type Props = { active: SectionId; locale?:ShellLocale };

export function DesktopSidebar({ active,locale='en' }: Props) {
  return (
    <aside className="desktop-sidebar">
      <nav className="desktop-sidebar-nav" aria-label={shellCopy[locale].navigation}>
        <div className="sidebar-caption">{shellCopy[locale].space}</div>
        {sections.map(({ id, Icon }) => (
          <a key={id} href={'#' + id}
            className={'sidebar-link' + (id === 'more' ? ' sidebar-link-more' : '')}
            aria-current={active === id ? 'page' : undefined}>
            <Icon size={21} strokeWidth={active === id ? 1.9 : 1.55} aria-hidden="true"/>
            <span>{localizedSection(id,locale).label}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar-signature">
        <div className="sidebar-monogram" aria-hidden="true"/>
        <p>{shellCopy[locale].signatureFirst}<br/>{shellCopy[locale].signatureSecond}</p>
      </div>
    </aside>
  );
}
