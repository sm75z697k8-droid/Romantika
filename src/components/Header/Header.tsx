import {GlassButton} from '../../components/GlassButton';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import './header.css';
import {PageZoomSwitch, setPagePinch, usePagePinch} from '../../features/appearance/PageZoom';
import {shellCopy,type ShellLocale} from '../../app/shell-locale';
const options = [{value:'system', Icon:Monitor},{value:'light',Icon:Sun},{value:'dark',Icon:Moon}] as const;
import {useAppearance} from '../../features/appearance/appearance';
export function Header({notificationAction,locale='en',pageTitle}:{notificationAction?:ReactNode;locale?:ShellLocale;pageTitle?:string}={}){
  const c=shellCopy[locale];
  const pagePinch=usePagePinch();
  useLayoutEffect(()=>{document.documentElement.lang=locale;if(pageTitle)document.title=pageTitle+' · Romantika';},[locale,pageTitle]);
  const {theme,setTheme}=useAppearance(); const [open,setOpen]=useState(false); const wrap=useRef<HTMLDivElement>(null); const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{ if(!open)return; const outside=(e:PointerEvent)=>{if(!wrap.current?.contains(e.target as Node))setOpen(false);}; const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}}; document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);}; },[open]);
  const Active=options.find(o=>o.value===theme)!.Icon;
  return (
    <header className="app-header" lang={locale}>
      <div className="header-inner">
        <div className="brand-lockup">
          <div className="brand-name">Romantika</div>
          <div className="brand-tag" lang="en">A future we build together.</div>
        </div>
        <div className="header-actions">
          {notificationAction}
          <div className="theme-wrap" ref={wrap}>
            <GlassButton ref={trigger} className="theme-button" aria-label={c.appearance}
              aria-expanded={open} aria-controls="appearance-panel" onClick={()=>setOpen(v=>!v)}>
              <span className="theme-button-face"><Active size={19} strokeWidth={1.65} aria-hidden="true"/></span>
            </GlassButton>
            <div id="appearance-panel" className="theme-panel" hidden={!open} role="group" aria-label={c.appearanceOptions}>
              <div className="theme-heading">{c.appearance}</div>
              <div className="theme-description">{c.appearanceHint}</div>
              {options.map(({value,Icon})=>(
                <button key={value} className="theme-option" aria-pressed={theme===value}
                  onClick={()=>{setTheme(value);setOpen(false);trigger.current?.focus();}}>
                  <Icon size={18} strokeWidth={1.65} aria-hidden="true"/><span lang={value==='system'?locale:'en'}>{c[value]}</span><Check className="selection" size={16} aria-hidden="true"/>
                </button>
              ))}
              <PageZoomSwitch locale={locale} checked={pagePinch} onChange={setPagePinch}/>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
