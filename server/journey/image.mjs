// Bounded JPEG structural sanitizer. Only baseline/progressive 8-bit JPEGs,
// no application/comment segments retained. Not a full entropy decoder.
export const MAX_BYTES=2000000,MAX_EDGE=1600;
export async function readBounded(request,max=MAX_BYTES){
 const declared=request.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))return null;
 if(!request.body)return null;
 const reader=request.body.getReader(),chunks=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();return null}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}return bytes;
}
export function sanitizeJpeg(b){
 if(!(b instanceof Uint8Array)||b.length<4||b.length>MAX_BYTES||b[0]!==255||b[1]!==216)return null;
 const parts=[b.subarray(0,2)];let i=2,width=0,height=0,scans=0,markers=0;
 while(i<b.length&&++markers<4096){
  const start=i;if(b[i++]!==255)return null;while(b[i]===255)i++;const m=b[i++];
  if(m===217){if(i!==b.length||!width||!scans)return null;parts.push(Uint8Array.of(255,217));const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let k=0;for(const p of parts){out.set(p,k);k+=p.length}return {bytes:out,width,height}}
  if(i+2>b.length)return null;const len=b[i]*256+b[i+1],end=i+len;if(len<2||end>b.length)return null;
  if(m===192||m===194){if(width||len<11||b[i+2]!==8)return null;height=b[i+3]*256+b[i+4];width=b[i+5]*256+b[i+6];const components=b[i+7];if(!width||!height||width>MAX_EDGE||height>MAX_EDGE||![1,3].includes(components)||len!==8+3*components)return null}
  else if(m===218){const components=b[i+2];if(!width||![1,2,3].includes(components)||len!==6+2*components||++scans>32)return null}
  else if(![196,219,221,254].includes(m)&&!(m>=224&&m<=239))return null;
  if(!(m>=224&&m<=239)&&m!==254)parts.push(b.subarray(start,end));
  i=end;
  if(m===218){const scan=i;while(i<b.length){if(b[i++]!==255)continue;const ff=i-1;while(b[i]===255)i++;const code=b[i];if(code===0||(code>=208&&code<=215)){i++;continue}i=ff;break}if(i<=scan||i>=b.length)return null;parts.push(b.subarray(scan,i))}
 }
 return null;
}
