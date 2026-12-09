import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import './header.css';
const options = [{value:'system', label:'System', Icon:Monitor},{value:'light',label:'Pearl',Icon:Sun},{value:'dark',label:'Midnight',Icon:Moon}] as const;
import {useAppearance} from '../../features/appearance/appearance';
export function Header({notificationAction}:{notificationAction?:ReactNode}={}){
  const {theme,setTheme}=useAppearance(); const [open,setOpen]=useState(false); const wrap=useRef<HTMLDivElement>(null); const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{ if(!open)return; const outside=(e:PointerEvent)=>{if(!wrap.current?.contains(e.target as Node))setOpen(false);}; const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}}; document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);}; },[open]);
  const Active=options.find(o=>o.value===theme)!.Icon;
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-lockup">
          <div className="brand-name">Romantika</div>
          <div className="brand-tag">A future we build together.</div>
        </div>
        <div className="header-actions">
          {notificationAction}
          <div className="theme-wrap" ref={wrap}>
            <button ref={trigger} className="theme-button" aria-label="Appearance"
              aria-expanded={open} aria-controls="appearance-panel" onClick={()=>setOpen(v=>!v)}>
              <span className="theme-button-face"><Active size={19} strokeWidth={1.65}/></span>
            </button>
            <div id="appearance-panel" className="theme-panel" hidden={!open} role="group" aria-label="Appearance options">
              <div className="theme-heading">Appearance</div>
              <div className="theme-description">Choose your preferred theme.</div>
              {options.map(({value,label,Icon})=>(
                <button key={value} className="theme-option" aria-pressed={theme===value}
                  onClick={()=>{setTheme(value);setOpen(false);trigger.current?.focus();}}>
                  <Icon size={18} strokeWidth={1.65}/><span>{label}</span><Check className="selection" size={16}/>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
