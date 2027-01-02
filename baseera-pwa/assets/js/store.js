/* store.js — الحالة المحلية للتطبيق (localStorage) بدون أي سيرفر */

const KEY = 'baseera.state.v2';

const DEFAULTS = {
  v: 2,
  name: '',
  gender: '',
  points: 0,
  streak: { count: 0, last: '', best: 0 },
  lastRead: { surah: 1, ayah: 1, at: 0 },
  lastPage: 1,
  bookmarks: [],
  quiz: { played: 0, best: 0, correct: 0, wrong: 0, byCat: {} },
  settings: {
    theme: 'auto',
    quranSize: 27,
    pageSize: 24,
    riwaya: 'hafs',
    readBg: 'paper',
    adhanLook: 'kaaba',
    adhkarCfg: null,
    readFont: 'amiri',
    tafsirOn: true,
    reciter: 'Alafasy_128kbps',
    city: 'cairo',
    method: 'egypt',
    adhanOn: false,
    adhanUrl: '',
    adhanId: 'haram_dhuhr',
    iqamaOn: true,
    iqamaMinutes: 10,
    iqamaText: 'qadqamat',
    iqamaUrl: '',
    preAdhanMinutes: 10,
    duaAfterAdhan: true,
    adhanPer: {},
    salawatOn: false,
    salawatEvery: 5,
    salawatCount: 0,
    salawatLast: 0,
    repeat: 1,
    adhanPrayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
    reminderOn: false,
    reminderTime: '20:00',
    assistantEndpoint: '',
    assistantToken: '',
    lastOfflineAt: 0,
  },
  adhkar: {},
  tracker: {},
  khatma: { juz: [], target: '', start: '' },
  namesFav: [],
  cardFavs: [],
  stats: { games: 0, cards: 0, adhkar: 0 },
  awards: {},
  alarm: { on: false },
  tasbih: { count: 0, target: 33, phrase: 0, total: 0 },
  onboarded: false,
  createdAt: Date.now(),
};

function deepMerge(base, patch) {
  if (Array.isArray(base) || Array.isArray(patch)) return patch === undefined ? base : patch;
  if (typeof base !== 'object' || base === null) return patch === undefined ? base : patch;
  const out = { ...base };
  for (const k of Object.keys(patch || {})) {
    out[k] = deepMerge(base[k], patch[k]);
  }
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw);
    return deepMerge(structuredClone(DEFAULTS), parsed);
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export const state = load();

const listeners = new Set();
let saveTimer = null;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try { fn(state); } catch (e) { console.warn(e); }
  }
}

export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('تعذر الحفظ المحلي', e);
    }
  }, 60);
  emit();
}

/** تحديث جزئي ثم حفظ */
export function update(patch) {
  Object.assign(state, deepMerge(state, patch));
  save();
  return state;
}

export function setSetting(key, value) {
  state.settings[key] = value;
  save();
}

/** اليوم بصيغة YYYY-MM-DD محلياً */
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a, b) {
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db - da) / 86400000);
}

/**
 * يحدّث سلسلة الأيام (streak) عند أي نشاط يومي
 * @returns {number} طول السلسلة بعد التحديث
 */
export function touchStreak() {
  const t = todayKey();
  const s = state.streak;
  if (s.last === t) return s.count;
  const gap = s.last ? daysBetween(s.last, t) : null;
  if (gap === 1) s.count += 1;
  else s.count = 1;
  s.last = t;
  s.best = Math.max(s.best || 0, s.count);
  save();
  return s.count;
}

export function addPoints(n) {
  state.points = Math.max(0, (state.points || 0) + n);
  save();
  return state.points;
}

/* ---------- المحفوظات ---------- */
export function isBookmarked(s, a) {
  return state.bookmarks.some((b) => b.s === s && b.a === a);
}

export function toggleBookmark(s, a) {
  const i = state.bookmarks.findIndex((b) => b.s === s && b.a === a);
  if (i >= 0) {
    state.bookmarks.splice(i, 1);
    save();
    return false;
  }
  state.bookmarks.unshift({ s, a, at: Date.now() });
  if (state.bookmarks.length > 500) state.bookmarks.length = 500;
  save();
  return true;
}

export function setLastPage(page) {
  state.lastPage = Math.max(1, Number(page) || 1);
  save();
}

export function setLastRead(surah, ayah) {
  state.lastRead = { surah, ayah, at: Date.now() };
  noteVerseRead(surah, ayah);
  save();
}

/* ---------- إحصاءات ونقاط ---------- */
/** يسجّل أقصى آية وصل إليها المستخدم في كل سورة */
export function noteVerseRead(surah, ayah) {
  state.stats.verses = state.stats.verses || {};
  const cur = state.stats.verses[surah] || 0;
  if (ayah > cur) state.stats.verses[surah] = ayah;
}

/** مجموع الآيات التي وصل إليها المستخدم */
export function versesRead() {
  const v = (state.stats && state.stats.verses) || {};
  return Object.values(v).reduce((n, x) => n + (Number(x) || 0), 0);
}

export function bumpStat(key, n = 1) {
  state.stats = state.stats || {};
  state.stats[key] = (state.stats[key] || 0) + n;
  save();
  return state.stats[key];
}

/**
 * يمنح نقاطاً مرة واحدة لكل مفتاح (أو مرة في اليوم إن طُلب)
 * @returns {number} النقاط الممنوحة فعلاً
 */
export function award(key, points, { once = '' } = {}) {
  state.awards = state.awards || {};
  const k = once === 'day' ? `${key}:${todayKey()}` : key;
  if (state.awards[k]) return 0;
  state.awards[k] = Date.now();
  state.points = Math.max(0, (state.points || 0) + points);
  save();
  return points;
}

/* ---------- الأذكار ---------- */
export function adhkarProgress(catId, itemId) {
  return (state.adhkar[catId] && state.adhkar[catId][itemId]) || 0;
}

export function bumpAdhkar(catId, itemId, max) {
  state.adhkar[catId] = state.adhkar[catId] || {};
  const cur = state.adhkar[catId][itemId] || 0;
  const next = cur >= max ? 0 : cur + 1;
  state.adhkar[catId][itemId] = next;
  save();
  return next;
}

export function resetAdhkarCategory(catId, items) {
  state.adhkar[catId] = {};
  items.forEach((it) => { state.adhkar[catId][it.id] = 0; });
  save();
}

/* ---------- تصفير ---------- */
export function resetAll() {
  Object.keys(state).forEach((k) => { delete state[k]; });
  Object.assign(state, structuredClone(DEFAULTS));
  save();
}
