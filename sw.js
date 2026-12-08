// DAYBOOK：ネットが無くても開ける仕組み（サービスワーカー）
// - ページ・config.js：ネット優先・無い／遅い（3秒）ときは前回の控え
// - 字（Google Fonts）・アイコン：一度読めたものを控える
// - GAS（予定）は控えない（アプリが localStorage に前回の分を持つ）
const CACHE = 'daybook-v11';
const PAGE = './';
const WAIT_MS = 3000;
const CORE = ['./config.js', './manifest.webmanifest'];
const OPTIONAL = ['./icon-192-r.png', './icon-512-r.png', './icon-maskable-512-r.png', './favicon-32.png', './apple-touch-icon-r.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll([PAGE].concat(CORE));
    await Promise.all(OPTIONAL.map((u) => c.add(u).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
function netFirst(req, key) {
  return caches.open(CACHE).then((c) => new Promise((resolve) => {
    let done = false;
    const fallback = () => c.match(key || req).then((r) => { if (!done && r) { done = true; resolve(r); } });
    const t = setTimeout(fallback, WAIT_MS);
    fetch(req).then((res) => {
      clearTimeout(t);
      if (res && res.ok) c.put(key || req, res.clone());
      if (!done) { done = true; resolve(res); }
    }).catch(() => { clearTimeout(t); c.match(key || req).then((r) => { if (!done) { done = true; resolve(r || new Response('オフラインです。電波のある所で一度開いてください。', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })); } }); });
  }));
}
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;   // 予定は控えない
  if (req.mode === 'navigate') { e.respondWith(netFirst(req, PAGE)); return; }
  if (url.origin === location.origin) {
    if (/config\.js$/.test(url.pathname)) { e.respondWith(netFirst(req)); return; }
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone())); return res; })));
    return;
  }
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); } return res; })));
  }
});
