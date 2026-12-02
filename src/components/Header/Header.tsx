import { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import './header.css';
const options = [{value:'system', label:'System', Icon:Monitor},{value:'light',label:'Light',Icon:Sun},{value:'dark',label:'Dark',Icon:Moon}] as const;
type Theme = typeof options[number]['value'];
function readTheme(): Theme { try { const value=localStorage.getItem('romantika-theme'); if(value==='light'||value==='dark') return value; } catch {} return 'system'; }
function useAppearance() {
  const [theme,setTheme]=useState<Theme>(readTheme);
  useEffect(()=>{
    const root=document.documentElement, media=window.matchMedia('(prefers-color-scheme: dark)');
    const apply=()=>{ const resolved=theme==='system'?(media.matches?'dark':'light'):theme; root.dataset.theme=resolved; document.querySelector('meta[name="theme-color"]')?.setAttribute('content',resolved==='dark'?'#1F0B16':'#F8F3F7'); };
    apply(); try {localStorage.setItem('romantika-theme',theme);} catch {} media.addEventListener('change',apply); return()=>media.removeEventListener('change',apply);
  },[theme]);
  return {theme,setTheme};
}
export function Header(){
  const {theme,setTheme}=useAppearance(); const [open,setOpen]=useState(false); const wrap=useRef<HTMLDivElement>(null); const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{ if(!open)return; const outside=(e:PointerEvent)=>{if(!wrap.current?.contains(e.target as Node))setOpen(false);}; const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}}; document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);}; },[open]);
  const Active=options.find(o=>o.value===theme)!.Icon;
  return <header className="app-header"><div className="header-inner"><div className="brand-lockup"><svg className="brand-mark" viewBox="0 0 124 110" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M25 48 C11 44 21 23 48 20 C71 17 96 25 92 41 C89 55 69 61 51 57 C67 61 65 83 82 87 C94 90 104 81 109 74" stroke="currentColor" strokeWidth="4.6"/><path className="accent" d="M64 27 C52 46 46 66 37 82 C29 97 16 98 15 90 C14 83 24 79 31 83" strokeWidth="5.5"/></svg><div><div className="brand-name">Romantika</div><div className="brand-tag">A future we build together.</div></div></div><div className="header-actions"><div className="theme-wrap" ref={wrap}><button ref={trigger} className="theme-button" aria-label="Appearance" aria-expanded={open} aria-controls="appearance-panel" onClick={()=>setOpen(v=>!v)}><Active size={19} strokeWidth={1.7}/></button><div id="appearance-panel" className="theme-panel" hidden={!open} role="group" aria-label="Appearance options"><div className="theme-heading">Appearance</div>{options.map(({value,label,Icon})=><button key={value} className="theme-option" aria-pressed={theme===value} onClick={()=>{setTheme(value);setOpen(false);trigger.current?.focus();}}><Icon size={17} strokeWidth={1.7}/>{label}<Check className="selection" size={16}/></button>)}</div></div></div></div></header>;
}
