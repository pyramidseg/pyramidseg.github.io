// Pyramids app — offline support
// Push notifications (Firebase Cloud Messaging)
try{importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:"AIzaSyARDpOPa4qkTvUmImCs0dglYKlmywYwy34",authDomain:"technical-group-a622b.firebaseapp.com",projectId:"technical-group-a622b",messagingSenderId:"844431855738",appId:"1:844431855738:web:1748e9d3e31dd2435f2bc3"});
firebase.messaging();}catch(e){}
const C='pyr-v2';
const SHELL=['/','/privacy.html','/Technical-Group-App/manifest.json','/Technical-Group-App/icon-192.png','/Technical-Group-App/logo.png','/Technical-Group-App/mark.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const SKIP=/firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|apis\.google\.com|accounts\.google\.com|appleid\.apple\.com/;
const STATIC=/fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com|images\.unsplash\.com|images\.pexels\.com/;
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(SKIP.test(u.hostname)||u.pathname.startsWith('/__/'))return;
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})
      .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('/'))));
    return;
  }
  if(u.origin===location.origin||STATIC.test(u.hostname)){
    e.respondWith(caches.match(r).then(m=>{
      const net=fetch(r).then(res=>{if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>m);
      return m||net;
    }));
  }
});
