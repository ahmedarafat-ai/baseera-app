/* sw.js — عامل الخدمة: تشغيل بدون إنترنت لملفات التطبيق وبيانات المصحف */

const VERSION = 'baseera-v2.14.0';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;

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
  'assets/js/gender.js',
  'assets/js/worship.js',
  'assets/js/names.js',
  'assets/js/gallery.js',
  'assets/js/quran.js',
  'assets/js/prayer.js',
  'assets/js/reader.js',
  'assets/js/mushaf.js',
  'assets/js/splash.js',
  'assets/js/native.js',
  'assets/js/offline-audio.js',
  'assets/js/offline-ui.js',
  'assets/js/games.js',
  'assets/js/chat.js',
  'assets/js/adhkar.js',
  'assets/js/settings.js',
  'assets/js/studio.js',
  'assets/js/studio-scene.js',
  'assets/js/art-extra.js',
  'assets/js/hijri.js',
  'assets/js/mosques.js',
  'assets/js/profile.js',
  'assets/js/cards.js',
  'assets/js/library.js',
  'assets/js/header.js',
  'assets/js/alarm.js',
  'assets/js/sync.js',
  'assets/js/tasmee3.js',
  'assets/js/tasmee3-compare.js',
  'assets/js/tasmee3-voice.js',
  'assets/js/fasting.js',
  'assets/js/kb-match.js',
  'assets/js/adhan-screen.js',
  'assets/js/teach.js',
  'assets/js/permissions.js',
  'assets/js/dhikr.js',
  'assets/media/adhan-kaaba.mp4',
  'assets/media/adhan-kaaba-poster.jpg',
  'assets/vendor/mp4-muxer.mjs',
  'assets/fonts/cairo-arabic.woff2',
  'assets/fonts/cairo-latin.woff2',
  'assets/fonts/amiri-400-arabic.woff2',
  'assets/fonts/amiri-700-arabic.woff2',
  'assets/fonts/amiri-400-latin.woff2',
  'assets/fonts/amiri-700-latin.woff2',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/img/ed-hafs.png',
  'assets/img/ed-warsh.png',
  'assets/img/ed-qalun.png',
  'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png',
];

const DATA_FILES = [
  'data/quran/index.json',
  'data/quran/search.json',
  'data/quran/pages.json',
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
  'data/adhan-timing.json',
  'data/names.json',
  'data/library/index.json',
  'data/library/nawawi.json',
  'data/library/qudsi.json',
  'data/library/dehlawi.json',
  'data/fasting.json',
  'data/photos.json',
  'assets/photos/haram-1.jpg',
  'assets/photos/haram-2.jpg',
  'assets/photos/nabawi-1.jpg',
  'assets/photos/aqsa-1.jpg',
  'assets/photos/aqsa-2.jpg',
  'assets/photos/aqsa-3.jpg',
  'assets/photos/aqsa-4.jpg',
  'assets/photos/river-1.jpg',
  'assets/photos/river-2.jpg',
  'assets/photos/river-3.jpg',
  'assets/photos/clouds-1.jpg',
  'assets/photos/stars-1.jpg',
  'assets/photos/stars-2.jpg',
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // التنقل: أعطِ الصفحة من الكاش عند انقطاع الشبكة
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const net = await fetch(req);
        const type = (net.headers.get('content-type') || '').toLowerCase();
        // لا نخزّن إلا صفحة HTML حقيقية — وإلا حفظنا ملف APK أو صفحة خطأ مكان التطبيق
        if (net.ok && type.includes('text/html')) {
          const cache = await caches.open(SHELL);
          cache.put(abs('index.html'), net.clone());
        }
        return net;
      } catch {
        const cache = await caches.open(SHELL);
        return (await cache.match(abs('index.html'))) || (await cache.match(abs('./'))) || Response.error();
      }
    })());
    return;
  }

  // التلاوات والأذان: تمرّ للشبكة مباشرة (المتصفح يتعامل مع النطاق والتحميل الجزئي)
  if (url.origin !== location.origin) return;

  // ملفات التنزيل (الأبلكيشن): لا تُخزَّن ولا تُقدَّم من الكاش — دايماً من الشبكة
  if (/\.apk$/i.test(url.pathname) || url.pathname.includes('/download/')) return;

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
