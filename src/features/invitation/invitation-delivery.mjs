// Draft a message locally. Never send automatically or claim delivery.
export function invitationEmailDraft({recipient,link,origin,locale,displayName}){
 if(typeof recipient!=='string'||recipient.length>254||! /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(recipient))return null;
 let u;try{u=new URL(link);}catch{return null;}
 if(u.origin!==origin||u.protocol!=='https:'||u.username||u.password||u.pathname!=='/login'||u.search||!/^#invite=[a-f0-9]{64}$/.test(u.hash))return null;
 const name=typeof displayName==='string'?displayName.replace(/[\r\n\u0000-\u001f\u007f]/g,' ').trim().slice(0,120):'';
 const ms=locale==='ms';
 const subject=ms?'Romantika — Jemputan untuk berdua':'Romantika — An invitation for two';
 const body=ms?['Romantika','Masa depan yang kita bina bersama.','','Saya menjemput anda ke ruang peribadi kita.','','Sebelum menyertai, aktifkan akaun anda melalui e-mel pengaktifan berasingan (jika belum diaktifkan). Kemudian log masuk menggunakan alamat e-mel jemputan ini.','','Buka jemputan peribadi: '+u.href,'','Pautan ini sah sehingga tamat tempoh jemputan (maksimum 24 jam dari penciptaan), sekali guna dan khusus untuk anda. Jangan majukan pautan ini.','',name].join('\r\n'):['Romantika','A future we build together.','','I’d love you to join our private space.','','Before joining, activate your account using the separate activation email if you haven’t already. Then sign in with the email address this invitation was sent to.','','Open your private invitation: '+u.href,'','This link is valid until the invitation expires (at most 24 hours from creation), single-use and intended only for you. Please do not forward it.','',name].join('\r\n');
 return 'mailto:'+encodeURIComponent(recipient).replace('%40','@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}

// Only provider-confirmed submission or persisted activation advances this step.
export function invitationEmailView({enabled,activated,status,cooldown}){
 const state=status==='submitted'?'submitted':activated?'activated':status==='account_exists'?'account_exists':status==='rate_limited'?'rate_limited':status==='failed'?'failed':status==='unknown'?'unknown':enabled?'ready':'unavailable';
 return {state,complete:state==='submitted'||state==='activated',canSend:!!enabled&&!activated&&!['submitted','account_exists'].includes(status),coolingDown:cooldown>0};
}
