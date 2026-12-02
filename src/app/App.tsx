import { useEffect, useRef, useState } from 'react';
import { Header } from '../components/Header/Header';
import { BottomNavigation } from '../components/BottomNavigation/BottomNavigation';
import { readSection, sections } from './routes';

export function App(){
  const [active,setActive] = useState(readSection);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    function onHashChange(){
      setActive(readSection());
      window.scrollTo(0,0);
    }
    window.addEventListener('hashchange',onHashChange);
    return ()=>window.removeEventListener('hashchange',onHashChange);
  },[]);
  const section = sections.find(item=>item.id===active)!;
  useEffect(()=>{
    document.title = section.label + ' · Romantika';
  },[section.label]);
  return (
    <>
      <Header/>
      <main className="preview-stage" id="main-content" aria-labelledby="section-title">
        <div className="section-preview" key={active}>
          <small>Phase 2.2 · {section.label}</small>
          <h1 id="section-title" ref={titleRef}>{section.title}</h1>
          <p>{section.description}</p>
          <div className="preview-note">{section.phase} · Feature not built yet</div>
        </div>
      </main>
      <BottomNavigation active={active}/>
    </>
  );
}
