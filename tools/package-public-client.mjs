// Temporary release transport for the already-public client bundle only.
// Exclude maps, server files, environment data and all other build output.
import {readdirSync,readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const files={};
for(const p of readdirSync('dist',{recursive:true})){
  if(!/^(?:index\.html|sw\.js|manifest\.webmanifest|brand\/(?:theme-init\.js|(?:app-icon|lockup-dark|lockup-light|monogram-light|monogram-dark)\.svg|app-icon-(?:180|192|512)\.png)|assets\/[A-Za-z0-9_-]+\.(?:js|css))$/.test(p))continue;
  const bytes=readFileSync('dist/'+p);
  const sha=createHash('sha256').update(bytes).digest('hex');
  files['/'+p]={sha,size:bytes.length,data:gzipSync(bytes,{level:9}).toString('base64')};
}
const data=JSON.stringify(files);
for(let i=0;i<data.length;i+=4096)console.log('CLIENT-FILE-'+i+'|'+data.slice(i,i+4096));
console.log('CLIENT-END|'+data.length);
