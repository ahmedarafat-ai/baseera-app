/* offline-audio.js — تنزيل تلاوة السور على الجهاز وتشغيلها بدون إنترنت
   التخزين في IndexedDB (Blob لكل آية)، والتشغيل من blob URL — بدون الاعتماد على الشبكة. */

const DB_NAME = 'baseera-audio';
const DB_VERSION = 1;
const STORE = 'ayahs';

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const st = db.createObjectStore(STORE, { keyPath: 'key' });
        st.createIndex('bySurah', ['reciter', 's'], { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const keyOf = (reciter, s, a) => `${reciter}/${s}/${a}`;

function wrap(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** معاملة قصيرة: كل عملية في معاملة مستقلة حتى لا تُغلق أثناء انتظار الشبكة */
async function withStore(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let out;
    try { out = fn(store); } catch (e) { reject(e); return; }
    t.oncomplete = () => resolve(out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

/** آية محفوظة على الجهاز (Blob) أو null */
export async function getAyahBlob(reciter, s, a) {
  try {
    const rec = await withStore('readonly', (st) => st.get(keyOf(reciter, s, a)));
    return rec ? rec.blob : null;
  } catch {
    return null;
  }
}

/** السور المحفوظة للقارئ الحالي: [{s, count, bytes}] */
export async function downloadedSurahs(reciter) {
  try {
    const rows = await withStore('readonly', (st) => st.index('bySurah').getAll(IDBKeyRange.bound([reciter, 1], [reciter, 114])));
    const map = new Map();
    for (const r of rows) {
      const cur = map.get(r.s) || { s: r.s, count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += r.size || 0;
      map.set(r.s, cur);
    }
    return [...map.values()].sort((x, y) => x.s - y.s);
  } catch {
    return [];
  }
}

/** عدد آيات سورة محفوظة فعلاً */
export async function savedCount(reciter, s) {
  try {
    return await withStore('readonly', (st) => st.index('bySurah').count(IDBKeyRange.only([reciter, s])));
  } catch {
    return 0;
  }
}

/** مساحة التخزين المتاحة والمسموح بها */
const withTimeout = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]);

export async function storageInfo() {
  try {
    if (!navigator.storage || !navigator.storage.estimate) return { usage: 0, quota: 0 };
    const est = await withTimeout(navigator.storage.estimate(), 1500, { usage: 0, quota: 0 });
    return { usage: est.usage || 0, quota: est.quota || 0 };
  } catch {
    return { usage: 0, quota: 0 };
  }
}

/** طلب تخزين دائم حتى لا يمسح النظام الملفات */
export async function askPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await withTimeout(navigator.storage.persist(), 1500, false);
    }
  } catch { /* تجاهل */ }
  return false;
}

/**
 * تنزيل تلاوة سورة كاملة
 * @param {string} reciter معرف القارئ
 * @param {number} surah رقم السورة
 * @param {(done:number,total:number,bytes:number)=>void} onProgress
 * @param {{cancelled:()=>boolean}} ctrl للتحكم في الإلغاء
 */
export async function downloadSurah(reciter, surah, urlFor, onProgress, ctrl = { cancelled: () => false }) {
  const { getSurah } = await import('./quran.js');
  const data = await getSurah(surah);
  const total = data.ayahs.length;
  let done = 0;
  let bytes = 0;
  for (const ay of data.ayahs) {
    if (ctrl.cancelled()) return { done, total, bytes, cancelled: true };
    const already = await withStore('readonly', (st) => st.get(keyOf(reciter, surah, ay.n)));
    if (already) {
      done += 1;
      bytes += already.size || 0;
      if (onProgress) onProgress(done, total, bytes);
      continue;
    }
    const url = urlFor(reciter, surah, ay.n);
    let res = null;
    try {
      res = await fetch(url, { mode: 'cors' });
    } catch {
      res = null;
    }
    if (!res || !res.ok) {
      if (onProgress) onProgress(done, total, bytes);
      continue;
    }
    const blob = await res.blob();
    if (!blob || blob.size < 500) continue;
    await withStore('readwrite', (st) => st.put({ key: keyOf(reciter, surah, ay.n), reciter, s: surah, a: ay.n, blob, size: blob.size, at: Date.now() }));
    done += 1;
    bytes += blob.size;
    if (onProgress) onProgress(done, total, bytes);
  }
  return { done, total, bytes, cancelled: false };
}

/** حذف تلاوة سورة */
export async function deleteSurah(reciter, surah) {
  try {
    const keys = await withStore('readonly', (st) => st.index('bySurah').getAllKeys(IDBKeyRange.only([reciter, surah])));
    for (const k of keys) {
      await withStore('readwrite', (st) => st.delete(k));
    }
    return true;
  } catch {
    return false;
  }
}

/** حجم تقريبي لكل آية بالبايت (لمعلومة الحجم قبل التنزيل) */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toAr = (x) => String(x).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);

export function humanSize(bytes) {
  if (!bytes) return '٠';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${toAr(mb.toFixed(1))} ميجا`;
  return `${toAr(Math.max(1, Math.round(bytes / 1024)))} كيلو`;
}

/* ====================== روابط التشغيل من الذاكرة ====================== */
const urlCache = new Map();

export function cachedUrl(reciter, s, a) {
  return urlCache.get(`${reciter}/${s}/${a}`) || null;
}

/** يعيد رابط blob للآية إن كانت محفوظة على الجهاز */
export async function ensureUrl(reciter, s, a) {
  const k = `${reciter}/${s}/${a}`;
  if (urlCache.has(k)) return urlCache.get(k);
  const blob = await getAyahBlob(reciter, s, a);
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  urlCache.set(k, u);
  return u;
}

/** تحميل روابط سورة كاملة في الخلفية (لتشغيل فوري بدون انتظار) */
export async function warmSurah(reciter, s) {
  const blobKeys = await withStore('readonly', (st) => st.index('bySurah').getAllKeys(IDBKeyRange.only([reciter, s])));
  if (!blobKeys || !blobKeys.length) return 0;
  let n = 0;
  for (const key of blobKeys) {
    if (urlCache.has(key)) { n += 1; continue; }
    const rec = await withStore('readonly', (st) => st.get(key));
    if (rec && rec.blob) {
      urlCache.set(key, URL.createObjectURL(rec.blob));
      n += 1;
    }
  }
  return n;
}

export function forgetSurah(reciter, s) {
  for (const [k, u] of urlCache) {
    if (k.startsWith(`${reciter}/${s}/`)) {
      try { URL.revokeObjectURL(u); } catch { /* تجاهل */ }
      urlCache.delete(k);
    }
  }
}
