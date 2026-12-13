import {useId} from 'react';

// The crossing belongs to the illustration, never to a balance or goal.
export function DuetRibbon(){
 const id=useId();
 return <svg className="duet-ribbon" viewBox="0 0 188 136" fill="none" aria-hidden="true" focusable="false">
  <defs>
   <linearGradient id={id+'rose'} x1=".25" y1=".15" x2=".75" y2=".88">
    <stop stopColor="var(--brand-rose)"/><stop offset=".44" stopColor="#A64269"/>
    <stop offset=".59" stopColor="#762140"/><stop offset="1" stopColor="#E8A1B2"/>
   </linearGradient>
   <linearGradient id={id+'fold'} x1=".16" y1="0" x2=".28" y2="1">
    <stop stopColor="#63237B"/><stop offset=".26" stopColor="#E1BCD9"/>
    <stop offset=".62" stopColor="#A564AC"/><stop offset=".87" stopColor="#633182"/>
    <stop offset="1" stopColor="#D2A6D3"/>
   </linearGradient>
   <linearGradient id={id+'edge'} x1="0" y1="0" x2="0" y2="1">
    <stop stopColor="#FCDCE7"/><stop offset="1" stopColor="#FBBCD5" stopOpacity="0"/>
   </linearGradient>
  </defs>
  <path fill={`url(#${id}rose)`} d="M1 122C58 104 150 47 133 19C119 -4 88 9 75 40L82 50C100 20 131 6 143 27C162 58 66 105 17 130Z"/>
  <path fill={`url(#${id}fold)`} d="M82 50C53 -16 5 7 24 49C50 104 146 103 208 57L202 42C140 91 65 109 30 44C12 8 53 -8 75 40Z"/>
  <path stroke={`url(#${id}edge)`} strokeWidth="1.4" d="M24 49C50 104 146 103 208 57M1 122C58 104 150 47 133 19"/>
  <path fill="currentColor" d="M20 0Q21 6 25 7Q21 8 20 14Q19 8 15 7Q19 6 20 0ZM144 92Q145 99 151 100Q145 101 144 108Q143 101 137 100Q143 99 144 92ZM162 13L165 18L162 23L159 18Z"/>
 </svg>;
}
