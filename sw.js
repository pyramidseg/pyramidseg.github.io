// Pyramids app — offline support
// Tapping a notification opens the app. Registered before Firebase's own handler, which
// does nothing when a push has no link. Order pushes open that order's tracking page,
// new-order pushes for admins open the admin panel.
self.addEventListener('notificationclick',e=>{
  const n=e.notification,d=n.data||{},m=d.FCM_MSG||{},md=m.data||{};
  const link=(m.fcmOptions&&m.fcmOptions.link)||(m.notification&&m.notification.click_action)||md.link||'';
  const id=md.id||md.orderId||d.id||'';
  const url=new URL(link||(md.newOrder?'/Technical-Group-App/admin.html':id?'/#track/'+encodeURIComponent(id):'/#orders'),self.location.origin).href;
  e.stopImmediatePropagation();n.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    const c=cs.find(x=>new URL(x.url).origin===self.location.origin);
    if(c)return(c.navigate?c.navigate(url).catch(()=>c):Promise.resolve(c)).then(w=>(w||c).focus());
    return clients.openWindow(url);
  }));
});
// Push notifications (Firebase Cloud Messaging)
try{importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:"AIzaSyARDpOPa4qkTvUmImCs0dglYKlmywYwy34",authDomain:"technical-group-a622b.firebaseapp.com",projectId:"technical-group-a622b",messagingSenderId:"844431855738",appId:"1:844431855738:web:1748e9d3e31dd2435f2bc3"});
firebase.messaging();}catch(e){}
const C='pyr-v3';          // app shell + same-origin files + fonts/SDK
const IMG='pyr-img-v1';    // product / banner photos, capped
const IMG_MAX=80;
const SHELL=['/','/privacy.html','/Technical-Group-App/manifest.json','/Technical-Group-App/icon-192.png','/Technical-Group-App/logo.png','/Technical-Group-App/mark.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==IMG).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const SKIP=/firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|apis\.google\.com|accounts\.google\.com|appleid\.apple\.com/;
const STATIC=/fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com/;
const PHOTOS=/images\.unsplash\.com|images\.pexels\.com/;
// Keep only the newest IMG_MAX photos.
const trim=async()=>{const c=await caches.open(IMG),k=await c.keys();for(let i=0;i<k.length-IMG_MAX;i++)await c.delete(k[i])};
// Cross-origin files are fetched in CORS mode so they are stored at their real size.
// "Opaque" (no-cors) responses are padded to ~7 MB each in Chrome's storage quota, so
// they are never stored.
const getCors=r=>fetch(r.url,{mode:'cors',credentials:'omit'}).catch(()=>fetch(r));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(SKIP.test(u.hostname)||u.pathname.startsWith('/__/'))return;
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})
      .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('/'))));
    return;
  }
  const same=u.origin===location.origin,photo=PHOTOS.test(u.hostname);
  if(!same&&!photo&&!STATIC.test(u.hostname))return;
  const name=photo?IMG:C;
  e.respondWith(caches.match(r.url).then(m=>{
    // Photos never change at the same URL: serve them from the cache without refetching.
    if(m&&photo)return m;
    const net=(same?fetch(r):getCors(r)).then(res=>{
      if(res&&res.ok&&res.type!=='opaque'){const cp=res.clone();caches.open(name).then(c=>c.put(r.url,cp)).then(()=>photo&&trim()).catch(()=>{})}
      return res}).catch(()=>m);
    // Everything else: answer from cache straight away and refresh it in the background.
    return m||net;
  }));
});
