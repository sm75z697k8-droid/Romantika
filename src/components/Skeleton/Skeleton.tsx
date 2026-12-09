import type {CSSProperties,ReactNode} from 'react';
import './skeleton.css';
// Decorative, fixed-size shapes only. No sensitive values or fake controls.
export function Skeleton({width='100%',height='12px',round=false}:{width?:string;height?:string;round?:boolean}){
 return <span aria-hidden="true" className={'skeleton-block'+(round?' skeleton-round':'')} style={{width,height} as CSSProperties}/>;
}
export function SkeletonRegion({label,className='',children}:{label:string;className?:string;children:ReactNode}){
 return <div className={className} data-skeleton="true" role="status" aria-label={label}><div className="skeleton-layout" aria-hidden="true">{children}</div></div>;
}
