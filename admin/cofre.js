'use strict';
/* A área do administrador no site. A chave nasce neste aparelho e fica guardada duas vezes cifrada: com a palavra-passe e com uma chave
   do próprio browser que não se consegue copiar. Só fica aberta na memória, e no máximo cinco minutos. */
if(top!==self){document.documentElement.hidden=true;try{top.location=location.href}catch(e){}}
window.WEB=(()=>{const O=ORDENS,$=i=>document.getElementById(i),E=new TextEncoder(),OPEN=3e5,MIN=8,VOLTAS=6e5;let rec=null,key=null,until=0,info=null,net=null,cartas={},erros=0,espera=0,marca='',ocupado=false;
const db=()=>new Promise((y,n)=>{const r=indexedDB.open('arena-cofre',1);r.onupgradeneeded=()=>r.result.createObjectStore('c');r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)}),
 lida=async()=>{const d=await db();try{return await new Promise((y,n)=>{const r=d.transaction('c').objectStore('c').get('chave');r.onsuccess=()=>y(r.result||null);r.onerror=()=>n(r.error)})}finally{d.close()}},
 grava=async v=>{const d=await db();try{await new Promise((y,n)=>{const t=d.transaction('c','readwrite');v?t.objectStore('c').put(v,'chave'):t.objectStore('c').delete('chave');t.oncomplete=y;t.onerror=t.onabort=()=>n(t.error)})}finally{d.close()}};
const deriva=async(p,sal)=>crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:sal,iterations:VOLTAS},await crypto.subtle.importKey('raw',E.encode(p.normalize('NFC')),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']),rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const manda=()=>!!rec&&!!info&&info.admins.includes(rec.pub),aberto=()=>{if(key&&Date.now()>=until)key=null;return!!key},fecha=()=>{key=null;until=0;if(net){net.close();net=null}},limpa=()=>{$('sen').value=$('sen2').value=''};
const vez=async f=>{if(ocupado)return;ocupado=true;$('faz').disabled=true;try{await f()}finally{ocupado=false;$('faz').disabled=false}};
const lim=(v,a,b)=>Math.max(a,Math.min(b,Math.trunc(+v)||0));
/* antes de assinar passa tudo a limpo: só saem campos conhecidos e dentro dos limites (igual à app) */
function limpo(x){const o={},t=Math.floor(Date.now()/1000),a=String(x.aviso||'').replace(/\s+/g,' ').trim().slice(0,200);if(a)o.aviso=a;if(+x.dobro>t)o.dobro=Math.min(Math.trunc(+x.dobro),t+31*86400);
 if(x.prenda){const p={id:Math.max(1,Math.trunc(+x.prenda.id)||1),ins:lim(x.prenda.ins,0,50),apt:lim(x.prenda.apt,0,100),tr:lim(x.prenda.tr,0,150)};if(p.ins+p.apt+p.tr>0)o.prenda=p}
 const c={};for(const[k,v]of Object.entries(x.cartas||{})){if(!Object.hasOwn(cartas,k)||!v)continue;const w={};for(const[f,A,B]of[['c',1,9],['hp',50,200],['dmg',50,200],['sp',50,200],['rng',50,150],['rate',50,200]])if(v[f]!=null)w[f]=lim(v[f],A,B);if(Object.keys(w).length)c[k]=w}if(Object.keys(c).length)o.cartas=c;
 if(x.natal===0)o.natal=0;if(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(x.fonte||''))o.fonte=x.fonte;const e=(Array.isArray(x.evitar)?x.evitar:[]).slice(0,10).map(Number).filter(n=>n>0&&Number.isSafeInteger(n));if(e.length)o.evitar=e;o.versao={codigo:info.codigo,nome:info.nome};return o}
window.Cofre={
 estado(){const o={trinco:true,chave:rec?.pub||'',marca,autorizado:manda(),aberto:aberto()&&manda(),claude:false,versao:info?.nome||'',codigo:info?.codigo||0,original:false};if(o.aberto)o.ordens=O.json();return JSON.stringify(o)},
 criar:()=>vez(async()=>{const p=$('sen').value;if(p.length<MIN)return mudou('A palavra-passe tem de ter pelo menos '+MIN+' caracteres.');if(p!=$('sen2').value)return mudou('As duas palavras-passe não são iguais.');mudou('A criar a chave...');
  try{const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),pub=O.hex(await crypto.subtle.exportKey('spki',k.publicKey)),pk=await crypto.subtle.exportKey('pkcs8',k.privateKey),sal=rnd(16),i1=rnd(12),i2=rnd(12),dk=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const c1=await crypto.subtle.encrypt({name:'AES-GCM',iv:i1},await deriva(p,sal),pk),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:i2},dk,c1);new Uint8Array(pk).fill(0);const v={pub,sal,i1,i2,dk,ct};await grava(v);rec=v;await impressao();navigator.storage?.persist?.().catch(()=>{});limpa();mudou('')}catch(e){mudou('Este browser não conseguiu guardar a chave. Se estás em navegação privada, abre o site numa janela normal.')}}),
 entrar:()=>vez(async()=>{const s=Math.ceil((espera-Date.now())/1000);if(s>0)return mudou('Espera '+s+' s e tenta outra vez.');const p=$('sen').value;if(!p)return mudou('Escreve a tua palavra-passe.');mudou('A abrir...');let k=null;
  try{const c1=await crypto.subtle.decrypt({name:'AES-GCM',iv:rec.i2},rec.dk,rec.ct),pk=await crypto.subtle.decrypt({name:'AES-GCM',iv:rec.i1},await deriva(p,rec.sal),c1);k=await crypto.subtle.importKey('pkcs8',pk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);new Uint8Array(pk).fill(0)}catch(e){erros++;if(erros>=3)espera=Date.now()+Math.min(3e5,5e3*2**(erros-3));limpa();return mudou('Essa palavra-passe não está certa.')}
  erros=0;limpa();try{if(!net)net=await O.canal(()=>window.novas?.())}catch(e){}for(let i=0;i<24&&net&&!net.visto();i++)await new Promise(r=>setTimeout(r,250));await new Promise(r=>setTimeout(r,500));key=k;until=Date.now()+OPEN;mudou(net&&net.on()?'':'Não consegui chegar aos servidores das ordens. Podes preparar tudo, mas só envias quando houver ligação.')}),
 trancar(){fecha();mudou('')},sair(){fecha();location.href='../'},
 async codigo(){const t='ARENA-ADMIN '+rec.pub;try{await navigator.clipboard.writeText(t);say('Código copiado. Cola-o na conversa do Claude.')}catch(e){prompt('Copia este código:',t)}},
 /* assina, publica e só diz que correu bem quando um servidor devolver as ordens */
 async enviar(j){if(!aberto())return'entrar';if(!manda())return'Este aparelho não está autorizado.';if(!net||!net.on())return'Não consegui chegar aos servidores. Vê se tens internet e tenta outra vez.';
  try{const n=(O.kept()?.n||0)+1,b='{"n":'+n+','+JSON.stringify(limpo(JSON.parse(j))).slice(1),s=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,O.signed(b))),t=O.MARK+'\n'+b+'\n'+O.hex(O.der(s));if(t.length>7900)return'São mudanças a mais de uma só vez. Repõe algumas cartas.';if(await O.receive(t)!=1)return'Não consegui guardar as ordens.';return await net.manda(t)?'':'Ficou guardado aqui, mas o servidor ainda não confirmou. Deixa esta página aberta um minuto: ela continua a tentar.'}catch(e){return'Não consegui assinar as ordens.'}},
 async apagar(){if(!confirm('Apagar a chave deste aparelho? Para voltares a mandar a partir daqui, precisas de criar outra e de a autorizar outra vez.'))return;fecha();await grava(null);rec=null;marca='';try{localStorage.removeItem('arena-chefe')}catch(e){}mudou('Chave apagada deste aparelho.')},
 ficheiro(){},claude(){},claudeGuardar:()=>'',claudeApagar(){},abrirClaude(){}};
const impressao=async()=>{marca=rec?O.hex(await crypto.subtle.digest('SHA-256',O.bytes(rec.pub))).slice(0,8).toUpperCase():''};
addEventListener('pagehide',fecha);addEventListener('pageshow',e=>{if(e.persisted)mudou('')});
return{MIN,cartas:'cartas.json',
 /* que campos se mostram em cada passo */
 passo(q){$('fse').hidden=q=='falta';$('se2').hidden=q!='criar';$('sen').autocomplete=q=='criar'?'new-password':'current-password';$('apg').hidden=q=='criar'},
 async pronto(){if(!window.isSecureContext||!crypto.subtle||!window.indexedDB)throw Error('Este browser não serve para mandar. Usa uma versão recente do Chrome, Safari, Edge ou Firefox.');info=await O.dados();cartas=await(await fetch('cartas.json')).json();rec=await lida();await impressao();try{manda()?localStorage.setItem('arena-chefe',rec.pub):localStorage.removeItem('arena-chefe')}catch(e){}},
 /* a aba Testes: o jogo pergunta se pode abrir em modo de testes, e avisa quando precisa do ecrã todo */
 testes:()=>manda()&&!!document.querySelector('#testes iframe'),cheio(v){document.body.classList.toggle('cheio',!!v)},
 abreTestes(){const f=document.createElement('iframe');f.title='Jogo em modo de testes';f.src='../';$('testes').replaceChildren(f);f.focus()},fechaTestes(){$('testes').replaceChildren();document.body.classList.remove('cheio')},
 nova:()=>location.hash=='#nova'}})();
