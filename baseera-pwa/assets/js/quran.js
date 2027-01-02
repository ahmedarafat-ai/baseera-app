/* quran.js — تحميل بيانات المصحف، البحث، التلاوات */

import { state } from './store.js';

const ROOT = new URL('../../', import.meta.url);
const DATA = new URL('data/quran/', ROOT);

let indexPromise = null;
let recitersPromise = null;
let searchPromise = null;
const surahCache = new Map();
const offsets = new Map(); // رقم السورة → أول رقم آية عالمي

/* ---------- أدوات نصية ---------- */
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u06E1\u06E2\u06E5\u06E6\u0640]/g;

export function bare(s) {
  return String(s || '')
    .replace(/\u0671/g, 'ا')
    .replace(DIACRITICS, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** تطبيع كلمة للبحث (يطابق بناء فهرس البحث) */
export function normWord(w) {
  let x = bare(w).replace(/[^\u0621-\u064A]/g, '');
  if (x.length < 3) return '';
  if (x.startsWith('ال') && x.length > 4) x = x.slice(2);
  if (/(ون|ين|ات|ان)$/.test(x)) x = x.slice(0, -2);
  return x;
}

export function normQuery(q) {
  return bare(q)
    .split(/[^\u0621-\u064A]+/)
    .map(normWord)
    .filter(Boolean);
}

/* ---------- الفهرس ---------- */
export async function getIndex() {
  if (!indexPromise) {
    indexPromise = fetch(new URL('index.json', DATA)).then((r) => {
      if (!r.ok) throw new Error('تعذر تحميل فهرس السور');
      return r.json();
    }).then((list) => {
      let off = 0;
      list.forEach((s) => { offsets.set(s.n, off + 1); off += s.count; });
      return list;
    });
  }
  return indexPromise;
}

export async function getSurahMeta(n) {
  const idx = await getIndex();
  return idx.find((s) => s.n === Number(n));
}

/* ---------- الروايات ---------- */
export const EDITIONS = {
  hafs: { id: 'hafs', name: 'حفص عن عاصم', sub: 'مصحف المدينة — ٦٠٤ صفحة', file: null },
  warsh: { id: 'warsh', name: 'ورش عن نافع', sub: 'نص مصحف المدينة — عرض آية آية', file: 'editions/warsh.json' },
  qalun: { id: 'qalun', name: 'قالون عن نافع', sub: 'نص مصحف المدينة — عرض آية آية', file: 'editions/qalun.json' },
  indopak: { id: 'indopak', name: 'مصحف الهندوباك', sub: 'خط نسخ شائع في جنوب آسيا — عرض آية آية', file: 'editions/indopak.json' },
};

const editionCache = new Map();

export function currentRiwaya() {
  const id = state && state.settings && state.settings.riwaya;
  return EDITIONS[id] ? id : 'hafs';
}

export function riwayaName(id = currentRiwaya()) {
  return (EDITIONS[id] || EDITIONS.hafs).name;
}

/** هل صفحات المصحف المدني متاحة للرواية الحالية؟ (الفهرس محسوب على حفص) */
export function pagesAvailable() {
  return currentRiwaya() === 'hafs';
}

/** تحميل نص رواية كامل (١١٤ سورة) — يُحمَّل مرة واحدة ويُحفظ في الذاكرة */
export async function getEdition(id) {
  if (id === 'hafs' || !EDITIONS[id]) return null;
  if (editionCache.has(id)) return editionCache.get(id);
  const p = fetch(new URL(EDITIONS[id].file, DATA))
    .then((r) => {
      if (!r.ok) throw new Error('تعذر تحميل نص الرواية');
      return r.json();
    })
    .then((d) => {
      editionCache.set(id, d);
      return d;
    });
  editionCache.set(id, p);
  return p;
}

export async function getSurah(n) {
  n = Number(n);
  const r = currentRiwaya();
  const key = `${r}:${n}`;
  if (surahCache.has(key)) return surahCache.get(key);
  if (r === 'hafs') return getSurahHafs(n);
  const base = await getSurahHafs(n);
  let ed = null;
  try { ed = await getEdition(r); } catch { ed = null; }
  const texts = ed && ed.ch ? ed.ch[n - 1] || [] : [];
  const merged = {
    ...base,
    riwaya: r,
    ayahs: base.ayahs.map((a, i) => ({ ...a, t: texts[i] || a.t })),
  };
  surahCache.set(key, merged);
  return merged;
}

async function getSurahHafs(n) {
  n = Number(n);
  const key = `hafs:${n}`;
  if (surahCache.has(key)) return surahCache.get(key);
  const p = fetch(new URL(`${String(n).padStart(3, '0')}.json`, DATA))
    .then((r) => {
      if (!r.ok) throw new Error('تعذر تحميل السورة');
      return r.json();
    })
    .then((d) => {
      surahCache.set(key, d);
      return d;
    });
  surahCache.set(key, p);
  return p;
}

/** نص آية واحدة */
export async function getAyah(s, a) {
  const surah = await getSurah(s);
  return surah.ayahs.find((x) => x.n === Number(a)) || null;
}

/** رقم الآية العالمي من (سورة، آية) */
export function posToGlobal(s, a) {
  const off = offsets.get(Number(s));
  if (!off) return null;
  return off + Number(a) - 1;
}

/** موضع (سورة، آية) من رقم آية عالمي */
export function globalToPos(gid, idxList) {
  let off = 1;
  for (const s of idxList) {
    if (gid < off + s.count) return { s: s.n, a: gid - off + 1 };
    off += s.count;
  }
  return { s: 114, a: 1 };
}

/* ---------- البحث في المصحف ---------- */
export async function getSearchIndex() {
  if (!searchPromise) {
    searchPromise = fetch(new URL('search.json', DATA))
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  }
  return searchPromise;
}

/**
 * بحث لغوي في المصحف كله
 * @returns {Promise<Array<{s:number,a:number,score:number}>>}
 */
export async function searchQuran(query, limit = 24) {
  const tokens = normQuery(query);
  if (!tokens.length) return [];
  const idx = await getSearchIndex();
  const idxList = await getIndex();
  const scores = new Map();
  const totalAyahs = 6236;
  for (const t of tokens) {
    const postings = idx[t];
    if (!postings) continue;
    const idf = Math.log(1 + totalAyahs / postings.length);
    for (const gid of postings) {
      scores.set(gid, (scores.get(gid) || 0) + idf);
    }
  }
  // بحث حرفي داخل نص الآيات المُحمّلة كتعزيز
  const results = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit * 3)
    .map(([gid, score]) => ({ ...globalToPos(gid, idxList), score }));

  // إثراء: أولوية للآيات التي تحتوي كل الكلمات
  return results.slice(0, limit);
}

/* ---------- صفحات المصحف المدني (٦٠٤) ---------- */
let pagesPromise = null;

export async function getPages() {
  if (!pagesPromise) {
    pagesPromise = fetch(new URL('pages.json', DATA))
      .then((r) => {
        if (!r.ok) throw new Error('تعذر تحميل فهرس الصفحات');
        return r.json();
      })
      .then((d) => d.pages);
  }
  return pagesPromise;
}

/** رقم الصفحة التي تقع فيها آية معيّنة */
export async function pageOf(s, a) {
  const pages = await getPages();
  s = Number(s);
  a = Number(a) || 1;
  for (const p of pages) {
    for (const [ps, from, to] of p.r) {
      if (ps === s && a >= from && a <= to) return p.p;
    }
  }
  return 1;
}

/* ---------- القرّاء والتلاوات ---------- */
export async function getReciters() {
  if (!recitersPromise) {
    recitersPromise = fetch(new URL('data/reciters.json', ROOT))
      .then((r) => r.json())
      .catch(() => ({ base: 'https://everyayah.com/data/', default: 'Alafasy_128kbps', reciters: [] }))
      .then((data) => {
        reciterMap.clear();
        (data.reciters || []).forEach((r) => reciterMap.set(r.id, r));
        return data;
      });
  }
  return recitersPromise;
}

const reciterMap = new Map();
let recitersData = null;
let indexReady = false;

/** تحميل مسبق للفهرس والقرّاء حتى يصبح بناء رابط الصوت متزامناً */
export async function preloadAudioMeta() {
  const [idx, data] = await Promise.all([getIndex(), getReciters()]);
  indexReady = true;
  recitersData = data;
  return idx;
}

/** رابط صوت آية واحد — متزامن إن كان التحميل المسبق قد تم */
export function audioUrlSync(reciterId, s, a) {
  const base = recitersData ? recitersData.base : 'https://everyayah.com/data/';
  const def = recitersData ? recitersData.default : 'Alafasy_128kbps';
  const folder = reciterMap.has(reciterId) ? reciterId : def;
  const pad = (n) => String(n).padStart(3, '0');
  return `${base}${folder}/${pad(s)}${pad(a)}.mp3`;
}

/** بديل HTTPS عبر شبكة islamic.network للقرّاء المتوفرين هناك */
const NETWORK_IDS = {
  Alafasy_128kbps: 'ar.alafasy',
  Husary_128kbps: 'ar.husary',
  Minshawy_Murattal_128kbps: 'ar.minshawi',
  Muhammad_Ayyoub_128kbps: 'ar.muhammadayyoub',
  Hudhaify_128kbps: 'ar.hudhaify',
  MaherAlMuaiqly128kbps: 'ar.mahermuaiqly',
  'Abu_Bakr_Ash-Shaatree_128kbps': 'ar.shaatree',
  Muhammad_Jibreel_128kbps: 'ar.muhammadjibreel',
  'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net': 'ar.ahmedajamy',
};

export function altAudioUrl(reciterId, s, a) {
  const ident = NETWORK_IDS[reciterId];
  const gid = posToGlobal(s, a);
  if (!ident || !gid) return '';
  return `https://cdn.islamic.network/quran/audio/128/${ident}/${gid}.mp3`;
}

/** رابط صوت آية واحدة (everyayah) */
export async function audioUrl(reciterId, s, a) {
  const data = await getReciters();
  let folder = reciterId;
  if (!reciterMap.has(folder)) folder = data.default;
  const pad = (n) => String(n).padStart(3, '0');
  return `${data.base}${folder}/${pad(s)}${pad(a)}.mp3`;
}

export function reciterName(id) {
  const r = reciterMap.get(id);
  return r ? r.name : id;
}

/** روابط تلاوة سورة كاملة من mp3quran (احتياطي لبعض القراء) */
export const AUDIO_NOTE = '';

/* ---------- سور قصيرة شائعة ---------- */
export const POPULAR_SURAHS = [1, 2, 3, 18, 19, 36, 55, 56, 67, 78, 112, 113, 114];
export const SHORT_SURAHS = [1, 36, 55, 67, 78, 87, 88, 91, 93, 94, 95, 97, 99, 100, 103, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114];
