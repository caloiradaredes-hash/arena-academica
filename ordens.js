/* Ordens do administrador no site: avisos, prendas e ajustes. São as mesmas da app Android, no mesmo canal.
   Só contam se vierem assinadas pela chave da app ou por um administrador da lista de versao.json, e o número só pode subir. */
window.ORDENS=(()=>{'use strict';const MARK='ARENA-ORDENS-1',N=/^\{"n":(\d{1,12}),/,E=new TextEncoder(),D=new TextDecoder(),EC={name:'ECDSA',namedCurve:'P-256'},SIG={name:'ECDSA',hash:'SHA-256'},RSA={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''),bytes=h=>{h=String(h).trim();if(!h||h.length%2||/[^0-9a-f]/i.test(h))throw Error('hex');return Uint8Array.from(h.match(/../g),x=>parseInt(x,16))};
/* o Android assina em DER e o browser em r||s */
const raw=d=>{let i=2;if(d[0]!=48||d[1]>127)throw Error('der');const n=()=>{if(d[i++]!=2)throw Error('der');const l=d[i++];let v=d.slice(i,i+l);i+=l;while(v.length>32&&!v[0])v=v.slice(1);if(v.length>32)throw Error('der');const o=new Uint8Array(32);o.set(v,32-v.length);return o},r=n(),s=n(),o=new Uint8Array(64);o.set(r);o.set(s,32);return o};
const der=s=>{const n=v=>{let i=0;while(i<31&&!v[i])i++;v=[...v.slice(i)];if(v[0]>127)v.unshift(0);return[2,v.length,...v]},b=[...n(s.slice(0,32)),...n(s.slice(32))];return new Uint8Array([48,b.length,...b])};
const signed=j=>E.encode(MARK+'\n'+j);let info=null;
const dados=async()=>{if(info)return info;const r=await fetch(new URL('versao.json',BASE),{cache:'no-store'});if(!r.ok)throw Error('dados');return info=await r.json()},BASE=document.currentScript.src;
async function read(t){try{if(typeof t!='string'||t.length>8000)return null;const l=t.trim().split('\n');if(l.length!=3||l[0]!=MARK)return null;const m=N.exec(l[1]);if(!m)return null;const i=await dados(),what=signed(l[1]),sig=bytes(l[2]);let ok=false;
  try{ok=await crypto.subtle.verify(RSA,await crypto.subtle.importKey('spki',bytes(i.chave),RSA,false,['verify']),sig,what)}catch(e){}
  for(const a of i.admins)if(!ok)try{ok=await crypto.subtle.verify(SIG,await crypto.subtle.importKey('spki',bytes(a),EC,false,['verify']),raw(sig),what)}catch(e){}
  return ok?{n:+m[1],json:l[1],text:t.trim()}:null}catch(e){return null}}
const kept=()=>{try{const t=localStorage.getItem('arena-ordens')||'',l=t.split('\n'),m=N.exec(l[1]||'');return m?{n:+m[1],json:l[1],text:t}:null}catch(e){return null}},json=()=>{try{return JSON.parse(kept()?.json||'{}')}catch(e){return{}}};
/* guarda se for mais recente: 1 novas, 0 as mesmas ou mais antigas, -1 não são de confiança */
async function receive(t){const o=await read(t);if(!o)return-1;const k=kept();if(k&&k.n>=o.n)return 0;try{localStorage.setItem('arena-ordens',o.text)}catch(e){return-1}return 1}
/* canal: liga aos dois servidores, avisa quando chegam ordens novas e volta a pôr lá as que lá faltarem */
async function canal(got=()=>{}){if(!window.sala||!crypto.subtle)return null;const i=await dados(),K=await crypto.subtle.importKey('raw',bytes(i.k),'AES-GCM',false,['encrypt','decrypt']),st=new Map(),t0=new Map(),eco=new Set();let shut=false,q=Promise.resolve(),pubs=0,visto=0;
  const pack=async t=>{const iv=crypto.getRandomValues(new Uint8Array(12)),x=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},K,E.encode(t))),o=new Uint8Array(12+x.length);o.set(iv);o.set(x,12);return o};
  const cs=sala.brokers.map(u=>sala.mqtt(u,[i.t],(c,t,b)=>{if(shut||b.length<30||b.length>16000)return;q=q.then(async()=>{let x='';try{x=D.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},K,b.slice(12)))}catch(e){}let r=x?await receive(x):-1;if(r<0&&x&&!visto){/* pode ser de um administrador autorizado há pouco: vê a lista outra vez */visto=1;info=null;r=await receive(x)}const k=kept();if(x&&k&&x.trim()==k.text){st.set(c,2);for(const f of[...eco])f(k.text)}else st.set(c,r<0||r==0?-1:2);if(r==1&&!shut)got()}).catch(()=>{})}));
  const w=setInterval(async()=>{const n=performance.now();for(const c of cs){if(!c.on){st.delete(c);t0.delete(c);continue}if(!t0.has(c))t0.set(c,n);const k=kept();if(k&&pubs<8&&(st.get(c)==-1||!st.has(c)&&n-t0.get(c)>1500)){pubs++;st.set(c,1);c.pub(i.t,await pack(k.text),true)}}},250);
  return{on:()=>cs.some(c=>c.on),visto:()=>cs.some(c=>c.on&&(st.has(c)||performance.now()-(t0.get(c)??1/0)>1500)),
   /* publica e espera pelo eco, que é a prova de que o servidor as tem */
   manda:t=>new Promise(async ok=>{let n=0;const f=x=>{if(x==t&&!n++){eco.delete(f);clearTimeout(z);ok(true)}},z=setTimeout(()=>{eco.delete(f);ok(false)},7000);eco.add(f);const b=await pack(t);for(const c of cs)if(c.on){st.set(c,1);c.pub(i.t,b,true)}}),
   close(){shut=true;clearInterval(w);for(const c of cs)c.close()}}}
return{MARK,hex,bytes,raw,der,signed,dados,read,kept,json,receive,canal}})();
