// Chain of migrations shared by the local rehearsal and a new, empty test DB.
import {readFileSync,readdirSync} from 'node:fs';
const dir=new URL('../../server/migrations/',import.meta.url);
const files=readdirSync(dir).filter(n=>/^0(0[1-9]|1[0-2])_.*\.sql$/.test(n)).sort().map(n=>new URL(n,dir));
if(files.length!==12)throw Error('migration list');
files.splice(9,0,new URL('fixture.sql',import.meta.url));
files.push(new URL('check.sql',import.meta.url));
export const schema=files.flatMap(file=>{
 let buf='',trigger=false;
 const commands=[];
 for(const line of readFileSync(file,'utf8').split('\n')){
  const l=line.trim();if(!l||l.startsWith('--'))continue;
  if(/^CREATE TRIGGER/i.test(l))trigger=true;
  buf+=line+'\n';
  if(trigger?!/END;$/i.test(l)||!(/^END;$/i.test(l)||/^CREATE TRIGGER/i.test(l)):!l.endsWith(';'))continue;
  commands.push(buf.trim());buf='';trigger=false;
 }
 if(buf)throw Error('incomplete statement');
 return commands;
});
