import {GlassButton} from '../../components/GlassButton';
import {useEffect,useRef,useState,type ReactNode,type RefObject} from 'react';
import {ArrowLeft,Check,LoaderCircle,LockKeyhole,X} from 'lucide-react';
import {Header} from '../Header/Header';
import './settings-editor.css';
import {useRetainedSheet,useSheetMotion} from './useSheetMotion';
export function SettingsFrame({locale,titleId,title,eyebrow,intro,back,onBack,busy,heading,children}:{locale:string;titleId:string;title:string;eyebrow:string;intro:string;back:string;onBack:()=>void;busy:boolean;heading:RefObject<HTMLHeadingElement|null>;children:ReactNode}){
 return <div className="milestone-editor" lang={locale}><Header locale={locale==='ms'?'ms':'en'} pageTitle={title}/><main className="milestone-main" aria-labelledby={titleId}><GlassButton type="button" className="milestone-back" onClick={onBack} disabled={busy}><ArrowLeft size={18} aria-hidden="true"/>{back}</GlassButton><header className="milestone-intro"><span>{eyebrow}</span><h1 id={titleId} ref={heading} tabIndex={-1}>{title}</h1><p>{intro}</p></header>{children}</main></div>;
}
export function SaveActions({dirty,saving,disabled,cleanText,dirtyText,saveText,savingText,privacy}:{dirty:boolean;saving:boolean;disabled:boolean;cleanText:string;dirtyText:string;saveText:string;savingText:string;privacy:string}){
 return <div className="milestone-actions"><span role="status" className="milestone-dirty">{dirty?dirtyText:cleanText}</span><button type="submit" className="milestone-save" disabled={disabled||saving}>{saving?<LoaderCircle size={19} className="milestone-spin" aria-hidden="true"/>:<Check size={19} aria-hidden="true"/>}{saving?savingText:saveText}</button><p className="milestone-privacy"><LockKeyhole size={14} aria-hidden="true"/>{privacy}</p></div>;
}
export function useUnsavedGuard(dirty:boolean,saving:boolean,alive:RefObject<boolean>){
 useEffect(()=>{if(!dirty&&!saving)return;const guard=(e:BeforeUnloadEvent)=>{if(!alive.current)return;e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[dirty,saving,alive]);
}
export function useDiscardSheet(){const [confirm,setConfirm]=useState<'leave'|'load'|null>(null);const trigger=useRef<HTMLElement|null>(null);function ask(next:'leave'|'load'){trigger.current=document.activeElement as HTMLElement;setConfirm(next);}return {confirm,setConfirm,trigger,ask};}
export function DiscardSheet({open,title,note,stayText,actionText,closeText,icon,onStay,onDiscard,trigger,id}:{open:boolean;title:string;note:string;stayText:string;actionText:string;closeText:string;icon:ReactNode;onStay:()=>void;onDiscard:()=>void;trigger:RefObject<HTMLElement|null>;id:string}){
 const dialog=useRef<HTMLDialogElement>(null),stay=useRef<HTMLButtonElement>(null);
 const content=useRetainedSheet(open,{title,note,stayText,actionText,icon});
 const motion=useSheetMotion({open,dialog,initial:stay,trigger});
 return <dialog ref={dialog} className="milestone-dialog romantika-sheet" aria-labelledby={id} onCancel={e=>motion.cancel(e,onStay)} onClick={e=>motion.backdrop(e,onStay)} onKeyDownCapture={motion.blockClosing} onClickCapture={motion.blockClosing} onSubmitCapture={motion.blockClosing}><span className="milestone-handle romantika-sheet-handle" aria-hidden="true" onPointerDown={motion.pointerDown} onPointerUp={e=>motion.pointerUp(e,onStay)} onPointerCancel={motion.pointerCancel}/><div className="milestone-dialog-top"><span className="milestone-icon">{content.icon}</span><GlassButton className="romantika-sheet-close" type="button" aria-label={closeText} onClick={onStay}><X size={20} aria-hidden="true"/></GlassButton></div><h2 id={id}>{content.title}</h2><p>{content.note}</p><button ref={stay} type="button" className="milestone-save" onClick={onStay}>{content.stayText}</button><button type="button" className="milestone-discard" onClick={onDiscard}>{content.actionText}</button></dialog>;
}

export function SettingsSheet({open,title,closeText,onClose,trigger,id,children}:{open:boolean;title:string;closeText:string;onClose:()=>void;trigger:RefObject<HTMLElement|null>;id:string;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null);
 const content=useRetainedSheet(open,{title,children});
 const motion=useSheetMotion({open,dialog,initial:heading,trigger});
 return <dialog ref={dialog} className="milestone-dialog settings-sheet romantika-sheet" aria-labelledby={id} onCancel={e=>motion.cancel(e,onClose)} onClick={e=>motion.backdrop(e,onClose)} onKeyDownCapture={motion.blockClosing} onClickCapture={motion.blockClosing} onSubmitCapture={motion.blockClosing}><span className="milestone-handle romantika-sheet-handle" aria-hidden="true" onPointerDown={motion.pointerDown} onPointerUp={e=>motion.pointerUp(e,onClose)} onPointerCancel={motion.pointerCancel}/><div className="milestone-dialog-top"><h2 id={id} ref={heading} tabIndex={-1}>{content.title}</h2><GlassButton className="romantika-sheet-close" type="button" onClick={onClose} aria-label={closeText}><X size={20}/></GlassButton></div>{content.children}</dialog>;
}
