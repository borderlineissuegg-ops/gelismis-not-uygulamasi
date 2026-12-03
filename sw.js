// Dosyaları değiştirince sürüm numarasını artır (v3 -> v4)
const SURUM = 'uygulama-v3';
const DOSYALAR = ['./', 'index.html', 'app.js', 'manifest.json', 'icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(adlar =>
    Promise.all(adlar.filter(a => a.startsWith('uygulama-') && a !== SURUM).map(a => caches.delete(a)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
