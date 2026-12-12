import type {MouseEventHandler,ReactNode} from 'react';
import {ChevronRight} from 'lucide-react';
type Props={icon:ReactNode;title:string;value?:string;detail?:ReactNode;onClick:MouseEventHandler<HTMLButtonElement>;id?:string;disabled?:boolean;tail?:ReactNode};
/** A single native button: labels, values and status remain readable together;
 * decorative icons never create additional focus stops. */
export function SettingsRow({icon,title,value,detail,onClick,id,disabled,tail}:Props){
 return <button id={id} className="more-row" data-has-value={!!value} type="button" onClick={onClick} disabled={disabled}><span className="more-row-icon" aria-hidden="true">{icon}</span><span className="more-row-copy"><strong>{title}</strong>{detail&&<span>{detail}</span>}</span>{value&&<span className="more-value">{value}</span>}{tail??<ChevronRight size={17} className="more-chevron" aria-hidden="true"/>}</button>;
}
