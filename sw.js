/* sw.js — عامل الخدمة: تشغيل بدون إنترنت لملفات التطبيق وبيانات المصحف */

const VERSION = 'baseera-v2.0.0';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;
const MEDIA = `${VERSION}-media`;

const scope = self.registration ? self.registration.scope : self.location.href.replace(/sw\.js.*$/, '');
const abs = (p) => new URL(p, scope).href;

const SHELL_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/app.css',
  'assets/js/app.js',
  'assets/js/ui.js',
  'assets/js/store.js',
  'assets/js/router.js',
  'assets/js/quran.js',
  'assets/js/prayer.js',
  'assets/js/reader.js',
  'assets/js/games.js',
  'assets/js/chat.js',
  'assets/js/adhkar.js',
  'assets/js/settings.js',
  'assets/js/studio.js',
  'assets/js/studio-scene.js',
  'assets/vendor/mp4-muxer.mjs',
  'assets/fonts/cairo-arabic.woff2',
  'assets/fonts/cairo-latin.woff2',
  'assets/fonts/amiri-400-arabic.woff2',
  'assets/fonts/amiri-700-arabic.woff2',
  'assets/fonts/amiri-400-latin.woff2',
  'assets/fonts/amiri-700-latin.woff2',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png',
];

const DATA_FILES = [
  'data/quran/index.json',
  'data/quran/search.json',
  'data/quran/001.json',
  'data/quran/002.json',
  'data/quran/018.json',
  'data/quran/036.json',
  'data/quran/055.json',
  'data/quran/067.json',
  'data/quran/078.json',
  'data/quran/103.json',
  'data/quran/112.json',
  'data/quran/113.json',
  'data/quran/114.json',
  'data/adhkar.json',
  'data/quiz.json',
  'data/kb.json',
  'data/reciters.json',
  'data/adhan.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(async (f) => {
      try { await shell.add(new Request(abs(f), { cache: 'reload' })); } catch { /* تجاهل الملف الناقص */ }
    }));
    const data = await caches.open(DATA);
    await Promise.all(DATA_FILES.map(async (f) => {
      try { await data.add(new Request(abs(f), { cache: 'reload' })); } catch { /* تجاهل */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/** تقييد حجم كاش الصوت */
async function trimCache(name, maxEntries) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  for (const k of keys.slice(0, keys.length - maxEntries)) await cache.delete(k);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // التنقل: أعطِ الصفحة من الكاش عند انقطاع الشبكة
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const net = await fetch(req);
        const cache = await caches.open(SHELL);
        cache.put(abs('index.html'), net.clone());
        return net;
      } catch {
        const cache = await caches.open(SHELL);
        return (await cache.match(abs('index.html'))) || (await cache.match(abs('./'))) || Response.error();
      }
    })());
    return;
  }

  // التلاوات: كاش أولاً مع حد أقصى
  if (url.hostname.endsWith('everyayah.com') || url.hostname.endsWith('islamic.network')) {
    event.respondWith((async () => {
      const cache = await caches.open(MEDIA);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const net = await fetch(req, { mode: 'cors' });
        if (net.ok) {
          cache.put(req, net.clone());
          trimCache(MEDIA, 160);
        }
        return net;
      } catch {
        return new Response('', { status: 504 });
      }
    })());
    return;
  }

  // ملفات التطبيق والبيانات: من الكاش مع تحديث في الخلفية
  if (url.origin === location.origin) {
    event.respondWith((async () => {
      const cacheName = url.pathname.includes('/data/') ? DATA : SHELL;
      const cache = await caches.open(cacheName);
      const hit = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      return hit || (await network) || new Response('', { status: 504 });
    })());
  }
});
