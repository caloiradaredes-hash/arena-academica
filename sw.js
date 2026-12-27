/* Vai à rede primeiro, para apanhar versões novas; sem rede usa a cópia guardada. */
const C='arena-20',F=['./','index.html','sala.js','ordens.js','dev.js','peerjs.min.js','rubik-x.woff2','rubik-500.woff2','rubik-700.woff2','manifest.webmanifest','icone-192.png','icone-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!='GET'||new URL(e.request.url).origin!=location.origin||/\/admin\/|\/versao\.json|\.zip$|\.apk$/.test(new URL(e.request.url).pathname))return;const kept=()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode=='navigate'?caches.match('./'):undefined));
 /* pergunta sempre ao servidor se há versão nova, em vez de confiar na cópia do browser */
 const net=fetch(e.request,{cache:'no-cache'}).catch(()=>fetch(e.request)).then(r=>{if(r.ok){const q=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,q)))}return r});
 /* com rede muito lenta, ao fim de 3 segundos abre a cópia guardada */
 const slow=new Promise(ok=>setTimeout(ok,3000)).then(kept).then(r=>r||net);
 e.respondWith(Promise.race([net,slow]).catch(()=>kept().then(r=>r||Response.error())))});
