import {useEffect,useSyncExternalStore} from 'react';
export type Theme='system'|'light'|'dark';
function readTheme():Theme{try{const v=localStorage.getItem('romantika-theme');if(v==='light'||v==='dark')return v;}catch{}return 'system';}
let theme=readTheme();
const listeners=new Set<()=>void>();
const subscribe=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn);};};
const snapshot=()=>theme;
function apply(){const resolved=theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme;document.documentElement.dataset.theme=resolved;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',resolved==='dark'?'#1F0B16':'#F8F3F7');}
function notify(){apply();listeners.forEach(fn=>fn());}
export function setAppearance(next:Theme){theme=next;try{localStorage.setItem('romantika-theme',next);}catch{}notify();}
export function useAppearance(){
 const value=useSyncExternalStore(subscribe,snapshot,()=> 'system' as Theme);
 useEffect(()=>{apply();const media=matchMedia('(prefers-color-scheme: dark)');const storage=(e:StorageEvent)=>{if(e.key==='romantika-theme'||e.key===null){theme=readTheme();notify();}};media.addEventListener('change',apply);window.addEventListener('storage',storage);return()=>{media.removeEventListener('change',apply);window.removeEventListener('storage',storage);};},[]);
 return {theme:value,setTheme:setAppearance};
}
