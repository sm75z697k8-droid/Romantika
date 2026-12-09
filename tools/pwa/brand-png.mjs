// Render the existing brand mark to PNG without introducing a runtime dependency.
// Same gradient, paths, transform and stroke widths as public/brand/app-icon.svg.
import {deflateSync} from 'node:zlib';
const paths=[
 {start:[25,48],curves:[[11,44,21,23,48,20],[71,17,96,25,92,41],[89,55,69,61,51,57],[67,61,65,83,82,87],[94,90,104,81,109,74]],color:[248,243,247],radius:2.3},
 {start:[64,27],curves:[[52,46,46,66,37,82],[29,97,16,98,15,90],[14,83,24,79,31,83]],color:[216,199,232],radius:2.75}
].map(p=>{let a=p.start,segments=[];for(const c of p.curves){let prev=a;for(let i=1;i<=32;i++){const t=i/32,u=1-t,next=[u**3*a[0]+3*u*u*t*c[0]+3*u*t*t*c[2]+t**3*c[4],u**3*a[1]+3*u*u*t*c[1]+3*u*t*t*c[3]+t**3*c[5]];segments.push([prev,next]);prev=next;}a=[c[4],c[5]];}return {...p,segments};});
function distance(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);}
function chunk(type,data){const tag=Buffer.from(type),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);let n=0xffffffff;for(const byte of Buffer.concat([tag,data])){n^=byte;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}crc.writeUInt32BE((n^0xffffffff)>>>0);return Buffer.concat([length,tag,data,crc]);}
export function brandPng(size){
 const pixels=Buffer.alloc(size*(size*3+1)),colors=[[101,0,0],[74,13,58],[91,42,134]];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const t=(x+y+1)/(2*size),i=t<.5?0:1,f=t*2-i,col=colors[i].map((v,j)=>v+(colors[i+1][j]-v)*f);
  const sx=((x+.5)*132/size-66)/.94+62,sy=((y+.5)*132/size-66)/.94+55;
  for(const p of paths){if(sx<8||sx>116||sy<12||sy>104)continue;let d=Infinity;for(const [a,b] of p.segments)d=Math.min(d,distance(sx,sy,a,b));const alpha=Math.max(0,Math.min(1,(p.radius-d)*size*.94/132+.5));for(let j=0;j<3;j++)col[j]+=(p.color[j]-col[j])*alpha;}
  for(let j=0;j<3;j++)pixels[y*(size*3+1)+1+x*3+j]=Math.round(col[j]);
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
