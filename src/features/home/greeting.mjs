const zone='Asia/Kuala_Lumpur';
const hours=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',hourCycle:'h23'});
const dates={
 en:new Intl.DateTimeFormat('en-GB',{timeZone:zone,weekday:'long',day:'numeric',month:'long'}),
 ms:new Intl.DateTimeFormat('ms-MY',{timeZone:zone,weekday:'long',day:'numeric',month:'long'})
};
const civil=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
const words={
 en:{morning:'Good morning',afternoon:'Good afternoon',evening:'Good evening',night:'Good evening',notes:{morning:'A new day, a little closer to forever.',afternoon:'Every little step brings us closer.',evening:'Another day of building our tomorrow.',night:'Our dreams are worth every little step.'},solo:'Every beautiful future begins somewhere.'},
 ms:{morning:'Selamat pagi',afternoon:'Selamat tengah hari',evening:'Selamat petang',night:'Selamat malam',notes:{morning:'Hari baharu, selangkah lagi menuju selamanya.',afternoon:'Setiap langkah kecil mendekatkan kita.',evening:'Sehari lagi membina masa depan bersama.',night:'Setiap langkah kecil bermakna untuk impian kita.'},solo:'Setiap masa depan yang indah bermula dengan satu langkah.'}
};
export function homeGreeting(now,locale,displayName,connected=false){
 const lang=locale==='ms'?'ms':'en';
 const hour=Number(hours.formatToParts(now).find(p=>p.type==='hour').value);
 const afternoonEnd=lang==='ms'?15:18;
 const period=hour>=5&&hour<12?'morning':hour>=12&&hour<afternoonEnd?'afternoon':hour>=afternoonEnd&&hour<19?'evening':'night';
 const name=typeof displayName==='string'?displayName.trim():'';
 const dateParts=Object.fromEntries(civil.formatToParts(now).map(p=>[p.type,p.value]));
 const parts=Object.fromEntries(dates[lang].formatToParts(now).map(p=>[p.type,p.value]));
 return {greeting:words[lang][period],name,date:parts.weekday+', '+parts.day+' '+parts.month,dateTime:dateParts.year+'-'+dateParts.month+'-'+dateParts.day,period,note:connected===true?words[lang].notes[period]:words[lang].solo};
}
