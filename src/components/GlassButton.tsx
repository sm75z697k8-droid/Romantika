import {useEffect, useState, type ComponentPropsWithRef, type ReactNode} from 'react';
import './glass-button.css';

type Renderer = typeof import('./liquid-glass/glass-layer').GlassLayer;
type Tone = 'paper' | 'photo' | 'fund';

const optics = {
  cursorLight:false, shadow:0.24, shadowOffset:0.38, shadowSoftness:0.65,
  bevel:0.58, rim:0.46, rimWidth:0.7, inner:0.25, fresnel:0.36,
  caustic:0.13, mirror:0.18, reflection:0.5,
  outlineColor:'#38202F', outlineAlpha:0.16, outlineWidth:0.75,
  dark:{outlineColor:'#FFFFFF',outlineAlpha:0.21},
};

// Use the same first-child GlassLayer as the kit's clear button. Keep native
// button activation, forms, forwarded refs and focus restoration intact.
function Surface({tone,group=false}:{tone:Tone;group?:boolean}){
  const [Layer,setLayer]=useState<Renderer>();
  useEffect(()=>{
    const opaque=matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)');
    let live=true;
    function sync(){
      if(opaque.matches) return setLayer(undefined);
      import('./liquid-glass/glass-layer').then(({GlassLayer})=>{
        if(live&&!opaque.matches)setLayer(()=>GlassLayer);
      }).catch(()=>{ /* The control retains its CSS surface offline. */ });
    }
    sync();
    opaque.addEventListener('change',sync);
    return ()=>{live=false;opaque.removeEventListener('change',sync)};
  },[]);
  return Layer ? <Layer material="clear" optics={optics} tint={tone==='photo'?0.69:tone==='fund'?0.48:0.6}
    blur={1.5} pull={false} swell={!group}/> : null;
}

export function GlassButton({tone='paper',children,type='button',...props}:ComponentPropsWithRef<'button'>&{tone?:Tone}){
  return <button {...props} type={type} data-glass-host="" data-control-glass={tone}>
    <Surface tone={tone}/>{children}
  </button>;
}

export function GlassGroup({tone='paper',className,children}:{tone?:Tone;className:string;children:ReactNode}){
  return <div className={className} data-glass-host="" data-control-glass={tone}>
    <Surface tone={tone} group/>{children}
  </div>;
}
