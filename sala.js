/* Salas online sem contas: o primeiro a entrar num código guarda a sala, os outros ligam-se a ele.
   Se ele sair, outro toma o lugar com o mesmo código.
   Caminho normal: ligação direta entre aparelhos, com a biblioteca PeerJS (licença MIT) e o servidor público dela só para se encontrarem.
   Caminho de reserva, quando a rede não deixa: as mensagens passam por um servidor MQTT público, cifradas com uma chave feita a partir do código.
   Para usar servidores próprios: window.SALA_PEER={host:'...',port:443,path:'/',secure:true} e window.SALA_MQTT=['wss://...'] */
(()=>{const PRE='arena-viana-',ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789',QUIET=6500,MAX=6000,BROK=window.SALA_MQTT||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
const wait=ms=>new Promise(r=>setTimeout(r,ms)),rnd=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>ABC[b%ABC.length]).join('');
const tidy=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8),E=new TextEncoder(),D=new TextDecoder();
/* cliente MQTT 3.1.1 mínimo, só com QoS 0 */
const txt=s=>{const b=E.encode(s);return[b.length>>8,b.length&255,...b]},join8=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o};
const frame=(t,b)=>{let n=b.length;const h=[t];do{let d=n&127;n>>=7;if(n)d|=128;h.push(d)}while(n);return join8(h,b)};
function mqtt(url,topics,got){const c={on:false,url};let ws=null,ping=0,again=0,shut=false,buf=new Uint8Array(0);
 const open=()=>{if(shut)return;buf=new Uint8Array(0);try{ws=new WebSocket(url,'mqtt')}catch(e){return}ws.binaryType='arraybuffer';ws.onopen=()=>ws.send(frame(16,[...txt('MQTT'),4,2,0,60,...txt('arena'+rnd(14))]));
  ws.onmessage=e=>{buf=join8(buf,new Uint8Array(e.data));for(;;){let i=1,n=0,s=0,b;do{if(i>=buf.length)return;b=buf[i++];n|=(b&127)<<s;s+=7}while(b&128&&s<28);if(buf.length<i+n)return;const k=buf[0]>>4,ret=buf[0]&1,p=buf.slice(i,i+n);buf=buf.slice(i+n);
    if(k==2){if(p[1])return ws.close();ws.send(frame(130,[0,1,...topics.flatMap(t=>[...txt(t),0])]))}else if(k==9){c.on=true;clearInterval(ping);ping=setInterval(()=>{try{ws.send(new Uint8Array([192,0]))}catch(e){}},25000)}else if(k==3){const l=p[0]<<8|p[1];got(c,D.decode(p.slice(2,2+l)),p.slice(2+l),ret)}}};
  ws.onclose=()=>{c.on=false;clearInterval(ping);if(!shut)again=setTimeout(open,2500)};ws.onerror=()=>{}};
 c.pub=(t,b,keep)=>{if(c.on&&ws.readyState==1&&ws.bufferedAmount<262144)ws.send(frame(keep?49:48,join8(txt(t),b)))};c.close=()=>{shut=true;c.on=false;clearTimeout(again);clearInterval(ping);try{ws&&ws.close()}catch(e){}};open();return c}
const keys=async code=>{const k=await crypto.subtle.importKey('raw',E.encode('arena:'+code),'PBKDF2',false,['deriveBits']),b=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:E.encode('arena-academica'),iterations:120000},k,512));return{key:await crypto.subtle.importKey('raw',b.slice(0,32),'AES-GCM',false,['encrypt','decrypt']),topic:'arena-viana/'+Array.from(b.slice(32,46),x=>x.toString(16).padStart(2,'0')).join('')}};
const S={why:'',code:'',tidy,novo:()=>rnd(5),mqtt,brokers:BROK};window.sala=S;
S.open=async(code,bg)=>{const V=bg?{why:'',code:'',live:false}:S;V.why='';const p2p=typeof Peer!='undefined'&&!!window.RTCPeerConnection,alt=!!(crypto.subtle&&BROK.length);if(!p2p&&!alt){V.why='Este aparelho não suporta partidas online.';return null}
 code=tidy(code)||S.novo();V.code=code;const me=rnd(10),people=new Map(),hears=new Set(),ears=new Set();let mine={},peer=null,hub=false,conns=new Map(),up=null,heard=0,since=0,dead=false,ok=false,st=0,ft=0,busy=false,rel=[],K=null,seen=null,wq=Promise.resolve(),rq=Promise.resolve(),pend=0;
 const snap=(id,p)=>Object.freeze({peer:id,by:null,isMe:id==me,sameTab:id==me,kind:'viewer',guest:false,presence:Object.freeze(p),updatedAt:Date.now()});people.set(me,{s:snap(me,{}),t:Infinity});
 const list=()=>[...people.values()].map(x=>x.s),fire=()=>{if(!ft)ft=setTimeout(()=>{ft=0;const peers=list();for(const h of hears)try{h({peers})}catch(e){console.error(e)}},12)};
 /* reserva: g = da sala para todos, h = de cada um para a sala */
 const put=(c,w,m)=>{if(!K||pend>40)return;pend++;const o=E.encode(JSON.stringify({f:me,m}));wq=wq.then(async()=>{const iv=crypto.getRandomValues(new Uint8Array(12)),x=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},K.key,o));c.pub(K.topic+'/'+w,join8(iv,x))}).catch(()=>{}).then(()=>{pend--})};
 const relayOn=async()=>{if(rel.length||!alt||dead)return;if(!K)try{K=await keys(code)}catch(e){return}if(rel.length||dead)return;rel=BROK.map(u=>mqtt(u,[K.topic+'/g',K.topic+'/h'],(c,t,b)=>{if(b.length<29||b.length>40000)return;rq=rq.then(async()=>{const o=JSON.parse(D.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},K.key,b.slice(12))));if(!dead&&o&&typeof o.f=='string'&&/^[A-Z0-9]{10}$/.test(o.f)&&o.f!=me&&o.m)heardOn(c,t.slice(-1),o.f,o.m)}).catch(()=>{})}))};
 const relayOff=()=>{for(const c of rel)c.close();rel=[];seen=null};
 const heardOn=(c,w,f,m)=>{if(w=='g'){if(m.k=='l'){if(hub){if((m.s?0:1)+f<(peer?0:1)+me)drop();return}seen={c,id:f,t:Date.now()}}if(up&&up.relay&&up.c==c&&up.h==f)take(m)}
  else if(hub){let v=null;for(const q of conns.keys())if(q.relay&&q.f==f&&q.c==c)v=q;if(!v){if(m.k!='p'||conns.size>=15)return;v={relay:true,open:true,f,c,close(){}};conns.set(v,'');for(const[i,x]of people)put(c,'g',{k:'p',id:i,p:x.s.presence})}if(m.id==f)from(v,m)}};
 const tell=(m,skip)=>{if(hub){const via=new Map();for(const[c]of conns)if(c.relay){const v=via.get(c.c)||[];v.push(c);via.set(c.c,v)}else if(c!=skip&&c.open)try{c.send(m)}catch(e){}for(const[c,v]of via)if(v.length>1||v[0]!=skip)put(c,'g',m)}else if(up&&up.open)try{up.send(m)}catch(e){}};
 const push=()=>{clearTimeout(st);st=0;tell({k:'p',id:me,p:mine})};
 const learn=(id,p)=>{if(typeof id!='string'||!/^[A-Z0-9]{10}$/.test(id)||id==me||!p||typeof p!='object'||Array.isArray(p)||JSON.stringify(p).length>MAX)return false;if(!people.has(id)&&people.size>=16)return false;const o=people.get(id);people.set(id,{s:o&&JSON.stringify(o.s.presence)==JSON.stringify(p)?o.s:snap(id,p),t:Date.now()});fire();return true};
 const forget=id=>{if(id&&id!=me&&people.delete(id)){fire();if(hub)tell({k:'x',id})}};
 /* mensagens de um aparelho para outro (d), que quem guarda a sala encaminha */
 const post=m=>{if(!m||typeof m.to!='string'||JSON.stringify(m.d||0).length>14000)return;if(m.to==me){for(const h of ears)try{h(m.id,m.d)}catch(e){console.error(e)}return}if(!hub){if(m.id==me&&up&&up.open)try{up.send(m)}catch(e){}return}for(const[c,id]of conns)if(id==m.to){if(c.relay)put(c.c,'g',m);else if(c.open)try{c.send(m)}catch(e){}return}};
 const from=(c,m)=>{const id=conns.get(c);if(m&&m.k=='d'&&id&&m.id==id)return post(m);if(!m||m.k!='p'||id&&m.id!=id)return;if(learn(m.id,m.p)){conns.set(c,m.id);tell({k:'p',id:m.id,p:m.p},c)}};
 const take=m=>{heard=Date.now();if(m&&m.k=='p')learn(m.id,m.p);else if(m&&m.k=='x')forget(m.id);else if(m&&m.k=='d'){if(m.to==me)post(m)}else if(m&&m.k=='l'&&Array.isArray(m.ids)&&Date.now()-since>5000)for(const i of[...people.keys()])if(!m.ids.includes(i))forget(i)};
 const mk=id=>new Promise((yes,no)=>{let done=false;const q=id?new Peer(id,{...window.SALA_PEER}):new Peer({...window.SALA_PEER}),end=(f,v)=>{if(!done){done=true;clearTimeout(t);f(v)}},t=setTimeout(()=>{q.destroy();end(no,{type:'network'})},9000);q.on('open',()=>end(yes,q));q.on('error',e=>{if(!done){q.destroy();end(no,e)}})});
 const lead=()=>{hub=true;up=null;conns=new Map();for(const[i,x]of people)if(i!=me)x.t=Date.now()+1500};
 const serve=q=>{lead();q.on('connection',c=>{const bye=()=>{const id=conns.get(c);if(conns.delete(c)&&id)forget(id)};c.on('open',()=>{if(!hub||conns.size>=15)return c.close();conns.set(c,'');for(const[i,x]of people)c.send({k:'p',id:i,p:x.s.presence})});c.on('data',m=>{if(conns.has(c))from(c,m)});c.on('close',bye);c.on('error',bye)});
  q.on('disconnected',()=>{if(!dead&&peer==q&&!q.destroyed)setTimeout(()=>{try{q.reconnect()}catch(e){}},1500)})};
 const attach=b=>{hub=false;up={relay:true,open:true,c:b.c,h:b.id,send(m){put(b.c,'h',m)},close(){}};heard=since=Date.now();push()},fresh=()=>seen&&seen.c.on&&Date.now()-seen.t<4000;
 /* tenta a ligação direta; se demorar e a sala já se ouvir pela reserva, segue por aí */
 const join=q=>new Promise((yes,no)=>{let done=false;const c=q.connect(PRE+code.toLowerCase(),{reliable:true,serialization:'json'}),t0=Date.now(),end=(f,v)=>{if(!done){done=true;clearInterval(t);f(v)}},t=setInterval(()=>{const n=Date.now()-t0;if(n>4500&&fresh()){c.close();end(yes,seen)}else if(n>11000){c.close();end(no,{type:'timeout'})}},250);q.on('error',e=>end(no,e));
   c.on('open',()=>{if(done)return c.close();hub=false;up=c;heard=since=Date.now();push();end(yes,null)});c.on('data',m=>{if(up==c)take(m)});c.on('close',()=>{if(up==c)drop()})});
 const spare=async may=>{if(!alt)return false;await relayOn();for(let i=0;i<24&&!dead&&!rel.some(c=>c.on);i++)await wait(250);if(dead||!rel.some(c=>c.on))return false;for(let i=0;i<15&&!dead&&!fresh();i++)await wait(250);if(dead)return false;if(fresh()){attach(seen);return true}if(!may)return false;lead();return true};
 const off=()=>{const q=peer;peer=null;try{q&&q.destroy()}catch(e){}};
 const link=async()=>{if(busy||dead)return;busy=true;relayOn();for(let i=0;!dead;i++){let bad='network';try{if(!p2p)throw{type:'network'};let q;try{q=await mk(PRE+code.toLowerCase());if(dead){q.destroy();break}peer=q;serve(q)}catch(e){if(e.type!='unavailable-id')throw e;q=await mk();peer=q;const b=await join(q);if(b){off();attach(b)}else relayOff()}ok=true;break}
   catch(e){ok=false;off();bad=e&&e.type}
   const server=['network','server-error','socket-error','socket-closed'].includes(bad);/* o lugar pode ficar preso a um aparelho que desapareceu de repente: nesse caso recomeça-se pela reserva */if(await spare(server||bg||V.live&&i>=1)){ok=true;break}
   V.why=server?'Não consegui chegar ao servidor das salas. Vê se tens internet e tenta outra vez.':'Não consegui ligar a essa sala. Vê se o código está certo e se quem a criou ainda lá está.';if(!V.live&&i>=1)break;await wait(700+Math.random()*1300)}busy=false;fire()};
 const drop=()=>{if(dead||!ok)return;up=null;hub=false;ok=false;conns=new Map();seen=null;off();fire();setTimeout(link,Math.random()*600)};
 const beat=setInterval(()=>{push();const n=Date.now();if(hub){for(const[c,id]of[...conns]){const x=people.get(id);if(x&&n-x.t>QUIET){conns.delete(c);forget(id);try{c.close()}catch(e){}}}
   for(const[i,x]of[...people])if(i!=me&&n-x.t>QUIET)forget(i);const m={k:'l',ids:[...people.keys()],s:peer?1:0};for(const[c]of conns)if(!c.relay&&c.open)try{c.send(m)}catch(e){}for(const c of rel)if(c.on)put(c,'g',m)}
   else if(up&&n-heard>QUIET)drop()},1500);
 const leave=()=>{if(dead)return;dead=true;clearInterval(beat);clearTimeout(st);removeEventListener('pagehide',leave);hears.clear();ears.clear();V.live=false;relayOff();off()};addEventListener('pagehide',leave);
 V.live=false;await link();if(!ok){const w=V.why;leave();V.why=w;return null}V.live=true;V.why='';
 return{code,isHub:()=>hub,via:()=>hub?peer?'dono':'dono-reserva':up&&up.relay?'reserva':'direta',async presence(p){const n={...mine,...p};for(const k in n)if(n[k]===null)delete n[k];mine=n;people.set(me,{s:snap(me,{...n}),t:Infinity});fire();if(!st)st=setTimeout(push,30)},peers:list,onPeers(h){hears.add(h);fire();return()=>hears.delete(h)},connected:()=>ok&&!dead,send(to,d){post({k:'d',id:me,to,d})},onData(h){ears.add(h);return()=>ears.delete(h)},leave}};
/* passar versões e ordens de telemóvel em telemóvel. A é a ponte da app: é ela que confirma as assinaturas, aqui só se transportam pedaços.
   on: orders() chegaram ordens novas; line(texto,percentagem); done() versão guardada; busy() não é boa altura; name(id) */
S.troca=(A,room,on)=>{const vc=+A.code(),bad=new Set(),said=new Set(),wait=new Map();let have=new Set(),src='',n=0,t0=0,sent='',ready=false;
 const num=()=>{const m=/^\{"n":(\d+),/.exec(A.orders()||'');return m?+m[1]:0},pres=id=>room.peers().find(p=>p.peer==id)?.presence,reset=()=>{src='';have=new Set();wait.clear();n=0};
 const ask=()=>{if(!src||ready||on.busy())return;const now=Date.now();for(const[i,w]of wait)if(now-w>5000)wait.delete(i);for(let i=0;i<(n||1)&&wait.size<4;i++)if(!have.has(i)&&!wait.has(i)){wait.set(i,now);room.send(src,{t:'q',i})}on.line('A receber a versão nova de '+(on.name(src)||'um amigo')+'...',n?have.size/n*100:0)};
 const off=room.onData((id,d)=>{if(!d||typeof d!='object')return;const i=Math.max(0,Math.min(1000,d.i|0));
  if(d.t=='o'&&typeof d.x=='string'){if(A.receive(d.x)==1)on.orders()}
  else if(d.t=='q'){const x=A.piece(i);if(x)room.send(id,{t:'b',i,n:A.pieces(),x})}
  else if(d.t=='b'&&id==src&&!ready&&typeof d.x=='string'&&wait.delete(i)){n=Math.max(1,Math.min(1000,d.n|0));have.add(i);const r=A.gather(i,n,d.x);if(r=='nova'){ready=true;on.done()}else if(r){bad.add(src);reset();on.line(r=='app'?'Há uma app nova. Pede o ficheiro ao grupo e instala-o por cima desta.':'')}else ask()}});
 const t=setInterval(()=>{const me=num(),k=vc+'/'+me;if(k!=sent){sent=k;room.presence({vc,cn:me})}const ps=room.peers().filter(p=>!p.isMe);
  if(me)for(const p of ps){const c=p.presence?.cn,s=p.peer+'/'+me;if(typeof c=='number'&&c<me&&!said.has(s)){said.add(s);room.send(p.peer,{t:'o',x:A.ordersText()})}}
  if(ready)return;if(src&&!pres(src)){reset();on.line('')}
  if(!src){const p=ps.filter(p=>typeof p.presence?.vc=='number'&&p.presence.vc>vc&&p.presence.vc<1e10&&!bad.has(p.peer)).sort((a,b)=>b.presence.vc-a.presence.vc)[0];if(p){src=p.peer;t0=Date.now()}}else if(!have.size&&Date.now()-t0>25000&&!on.busy()){bad.add(src);reset();on.line('')}ask()},700);
 return()=>{clearInterval(t);off()}};
/* o armazém: uma sala só da app, sempre a mesma, onde qualquer telemóvel com a app aberta serve os outros */
S.armazem=async A=>{if(!crypto.subtle)return null;const b=new Uint8Array(await crypto.subtle.digest('SHA-256',E.encode('armazem:'+A.group())));return S.open(Array.from(b.slice(0,8),x=>ABC[x%ABC.length]).join(''),true)};
/* grupo: canal da malta, cifrado com a chave do grupo. Cantos: t = registo de cada conta na liga, o = quem está online,
   a/para/de = amizades, c/para = convites na hora. got(canto, de, objeto, guardado) recebe o que lá estava e o que for chegando */
S.grupo=async(k,me,got)=>{if(!crypto.subtle||!BROK.length)return null;const K=await keys('liga:'+k),T=K.topic,ID=/^[a-z0-9]{4,12}$/;let shut=false,rq=Promise.resolve();me=ID.test(me)?me:'';
 const cs=BROK.map(u=>{const have=new Map(),c=mqtt(u,[T+'/t/+',T+'/o/+',...(me?[T+'/a/'+me+'/+',T+'/c/'+me]:[])],(q,t,b,ret)=>{const w=t.slice(T.length+1).split('/'),kind=w[0],id=w[w.length-1];if(shut||!ID.test(id)||b.length<29||b.length>900)return;rq=rq.then(async()=>{const o=JSON.parse(D.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},K.key,b.slice(12))));if(!o||typeof o!='object'||!ID.test(o.i)||kind!='c'&&o.i!==id)return;if(kind=='t')have.set(id,Math.max(have.get(id)||0,+o.t||0));if(!shut&&o.i!==me||kind=='t'&&!shut)got(kind,o.i,o,ret)}).catch(()=>{})});return{c,have}});
 const send=async(c,t,o,keep)=>{const iv=crypto.getRandomValues(new Uint8Array(12)),x=await crypto.subtle.encrypt({name:'AES-GCM',iv},K.key,E.encode(JSON.stringify(o)));c.pub(T+'/'+t,join8(iv,new Uint8Array(x)),keep)};
 return{on:()=>cs.some(x=>x.c.on),put(o){for(const{c,have}of cs)if(c.on&&(have.get(o.i)||0)<o.t){have.set(o.i,o.t);send(c,'t/'+o.i,o,true).catch(()=>have.delete(o.i))}},say(kind,to,o){for(const{c}of cs)if(c.on)send(c,kind=='a'?'a/'+to+'/'+me:kind+'/'+to,o,kind!='c').catch(()=>{})},close(){shut=true;setTimeout(()=>{for(const x of cs)x.c.close()},250)}}};
/* fio: canal privado e cifrado entre os aparelhos da mesma conta. O último recado fica guardado no servidor para quem chegar depois.
   tenho() diz o que pôr lá se o servidor não tiver nada */
S.fio=async(nome,got,tenho=()=>null)=>{if(!crypto.subtle||!BROK.length)return null;const K=await keys('fio:'+nome),st=new Map();let shut=false,rq=Promise.resolve();
 const cs=BROK.map(u=>mqtt(u,[K.topic],(c,t,b,ret)=>{if(shut||b.length<29||b.length>90000)return;const s=st.get(c);if(s)s.v=1;rq=rq.then(async()=>{const o=JSON.parse(D.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},K.key,b.slice(12))));if(!shut&&o&&typeof o=='object')got(o,ret)}).catch(()=>{})}));
 const pub=async(L,o,keep)=>{const iv=crypto.getRandomValues(new Uint8Array(12)),x=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},K.key,E.encode(JSON.stringify(o))));for(const c of L)if(c.on)c.pub(K.topic,join8(iv,x),keep)};
 const w=setInterval(()=>{const n=Date.now();for(const c of cs){if(!c.on){st.delete(c);continue}let s=st.get(c);if(!s)st.set(c,s={t:n,v:0});if(!s.v&&n-s.t>1500){s.v=1;const o=tenho();if(o)pub([c],o,true).catch(()=>{})}}},300);
 return{on:()=>cs.some(c=>c.on),visto:()=>cs.some(c=>c.on&&st.get(c)?.v),put:(o,keep=true)=>pub(cs,o,keep).catch(()=>{}),limpa(){for(const c of cs)if(c.on)c.pub(K.topic,new Uint8Array(0),true)},close(){shut=true;clearInterval(w);setTimeout(()=>{for(const c of cs)c.close()},300)}}};
/* fonte: um sítio fixo, no GitHub, onde são postas as versões novas ("utilizador/projeto"). Só chega ao jogo o que vier com a assinatura certa, que é a app que confirma.
   Devolve nova:1 se ficou uma versão guardada, app:{code,url} se houver uma app Android mais recente, erro:1 se não deu para ver. */
S.baixa=0;S.fontes=t=>{const m=/^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/.exec(String(t||'').trim());return m?['https://raw.githubusercontent.com/'+m[1]+'/'+m[2]+'/main/','https://'+m[1].toLowerCase()+'.github.io/'+m[2]+'/']:[]};
S.procura=async(A,fonte,line=()=>{},avoid=[])=>{if(S.baixa||!A.gather)return{};const out={},pull=async(u,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{cache:'no-store',signal:c.signal});if(!r.ok)throw 0;return r}finally{clearTimeout(t)}};let base='',l='';
 for(const b of S.fontes(fonte)){try{l=(await(await pull(b+'atualizacao.txt?'+Math.floor(Date.now()/6e4),7000)).text()).slice(0,4000);base=b;break}catch(e){}}if(!base)return{erro:1};
 const top=re=>Math.max(0,...[...l.matchAll(re)].map(m=>+m[1])),app=top(/app-(\d{10})\.zip/g),jogo=top(/arena-(\d{10})\.zip/g);if(app&&A.appCode&&app>+A.appCode())out.app={code:app,url:base+'app-'+app+'.zip'};
 let mau=0;try{mau=+localStorage.getItem('arena-fonte-ma')||0}catch(e){}if(!(jogo>+A.code())||jogo==mau||avoid.includes(jogo)||S.baixa)return out;
 S.baixa=1;try{line(0);const r=await fetch(base+'arena-'+jogo+'.zip',{cache:'no-store'});if(!r.ok)throw 0;const z=+r.headers.get('content-length')||0,k=[];let n=0;const rd=r.body.getReader();for(;;){const{done,value}=await rd.read();if(done)break;k.push(value);n+=value.length;if(n>8e6)throw 0;if(z)line(Math.min(96,n/z*96))}
  const all=join8(...k),P=8700,T=Math.ceil(n/P);let w='';for(let i=0;i<T;i++){const q=all.subarray(i*P,i*P+P);let x='';for(let j=0;j<q.length;j+=2048)x+=String.fromCharCode(...q.subarray(j,j+2048));w=A.gather(i,T,btoa(x))}
  if(w=='nova')out.nova=1;else{try{localStorage.setItem('arena-fonte-ma',jogo)}catch(e){}if(w=='app')out.velha=1;else out.erro=1}}catch(e){out.erro=1}S.baixa=0;return out};
window.claude={use:async()=>null}})();
