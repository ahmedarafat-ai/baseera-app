/* adhan-screen.js — شاشة الأذان بملء الشاشة: خلفية متحركة وكلمات الأذان مع المؤذن */

import { state, setSetting, save } from './store.js';
import { esc, icon, ar, pad2, toast } from './ui.js';
import { native } from './native.js';

/** مظاهر الأذان — الأول فيديو حقيقي، والباقي مرسوم داخل التطبيق */
export const ADHAN_LOOKS = [
  { id: 'kaaba', name: 'الحرم ليلاً (فيديو)', video: 'assets/media/adhan-kaaba.mp4', accent: '#e8c877', ink: '#fff8e6', dark: true },
  { id: 'layl', name: 'ليل الحرم', sky: ['#03120c', '#0a3a29', '#04170f'], accent: '#e8c877', ink: '#fff8e6', dark: true },
  { id: 'fajr', name: 'فجر', sky: ['#101a33', '#3f3f6b', '#8a5a63'], accent: '#f4d79b', ink: '#fff6e4', dark: true },
  { id: 'gold', name: 'ذهب', sky: ['#150f06', '#3d2c11', '#120c05'], accent: '#ecc97e', ink: '#fdf2d8', dark: true },
  { id: 'waraq', name: 'ورق', sky: ['#f6f1e3', '#eee4cd', '#e2d6ba'], accent: '#0e5b45', ink: '#123c2e', dark: false },
];

export function lookById(id) {
  return ADHAN_LOOKS.find((l) => l.id === id) || ADHAN_LOOKS[0];
}

export function adhanLook() {
  const id = state.settings.adhanLook;
  return lookById(ADHAN_LOOKS.some((l) => l.id === id) ? id : 'kaaba');
}

/* ---------- كلمات الأذان ---------- */
const PHRASES = [
  'الله أكبر',
  'الله أكبر',
  'أشهد أن لا إله إلا الله',
  'أشهد أن لا إله إلا الله',
  'أشهد أن محمداً رسول الله',
  'أشهد أن محمداً رسول الله',
  'حي على الصلاة',
  'حي على الصلاة',
  'حي على الفلاح',
  'حي على الفلاح',
  'الله أكبر',
  'لا إله إلا الله',
];

const FAJR_PHRASES = [
  'الله أكبر',
  'الله أكبر',
  'أشهد أن لا إله إلا الله',
  'أشهد أن لا إله إلا الله',
  'أشهد أن محمداً رسول الله',
  'أشهد أن محمداً رسول الله',
  'حي على الصلاة',
  'حي على الصلاة',
  'حي على الفلاح',
  'حي على الفلاح',
  'الصلاة خير من النوم',
  'الصلاة خير من النوم',
  'الله أكبر',
  'لا إله إلا الله',
];

let TIMINGS = null;
async function loadTimings() {
  if (TIMINGS) return TIMINGS;
  try {
    const res = await fetch(new URL('data/adhan-timing.json', document.baseURI).href);
    TIMINGS = res.ok ? await res.json() : {};
  } catch { TIMINGS = {}; }
  return TIMINGS;
}

function skyline(accent, dark) {
  const o = dark ? 0.5 : 0.15;
  return `<svg class="ad-sky" viewBox="0 0 400 140" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <path d="M318 18a15 15 0 1 0 0 30 19 19 0 1 1 0-30z" fill="${accent}" opacity="${dark ? 0.5 : 0.28}"/>
    <g fill="${accent}" opacity="${o}">
      <path d="M120 140V96c0-26 36-30 36-58 0 28 36 32 36 58v44z"/>
      <rect x="112" y="104" width="88" height="36" rx="2"/>
      <path d="M96 140V92c0-14 10-18 10-30 0-6-4-8-4-8s12-2 12 8c0 6-4 8-4 14v64z"/>
      <path d="M294 140V92c0-14 10-18 10-30 0-6-4-8-4-8s12-2 12 8c0 6-4 8-4 14v64z"/>
      <path d="M0 140v-30h18v-8h6v8h16v-24c0-10 12-14 12-24 0 10 12 14 12 24v24h14v-6h8v6h20v30z"/>
      <path d="M330 140v-26h16v-8h6v8h14v-22c0-8 10-12 10-20 0 8 10 12 10 20v22h14v48z"/>
    </g>
  </svg>`;
}

let overlayEl = null;
let iqamaTimer = null;
let phraseTimer = null;
let videoEl = null;

/** يبني شاشة الأذان ويعرضها */
export function showAdhanScreen(opts = {}) {
  hideAdhanScreen(true);
  const look = adhanLook();
  const name = opts.name || 'الصلاة';
  const timeText = opts.timeText || '';
  const iqamaMin = Number(opts.iqamaMinutes || 0);
  const onStop = typeof opts.onStop === 'function' ? opts.onStop : null;
  const adhanId = opts.adhanId || state.settings.adhanId || 'doha_dhuhr';

  const el = document.createElement('div');
  el.className = `adhan-screen ${look.dark === false ? 'is-light' : 'is-dark'}`;
  el.style.setProperty('--ad-accent', look.accent);
  el.style.setProperty('--ad-ink', look.ink);
  if (!look.video) {
    el.style.background = `linear-gradient(180deg, ${look.sky[0]} 0%, ${look.sky[1]} 55%, ${look.sky[2]} 100%)`;
  } else {
    el.style.background = '#04120d';
  }
  el.innerHTML = `
    ${look.video ? `<video class="ad-video" data-ad-video src="${esc(look.video)}" poster="assets/media/adhan-kaaba-poster.jpg" muted playsinline loop preload="auto" aria-hidden="true"></video>
      <div class="ad-veil"></div>` : ''}
    ${look.video ? '' : skyline(look.accent, look.dark !== false)}
    <div class="ad-top">
      <span class="ad-brand">${icon('moon', 'icon icon-sm')} بصيرة</span>
      <button class="ad-x" data-ad-close aria-label="إغلاق">${icon('x', 'icon icon-sm')}</button>
    </div>
    <div class="ad-mid">
      <p class="ad-verse" data-ad-phrase>الله أكبر</p>
      <div class="ad-ring"><span class="ad-prayer">${esc(name)}</span></div>
      <p class="ad-time">${esc(timeText)}</p>
      <p class="ad-iqama" data-ad-iqama ${iqamaMin > 0 ? '' : 'hidden'}></p>
    </div>
    <div class="ad-bot">
      <button class="ad-stop" data-ad-stop>${icon('pause', 'icon icon-sm')} إيقاف الأذان</button>
      <button class="ad-ghost" data-ad-close>إغلاق</button>
    </div>`;
  document.body.appendChild(el);
  overlayEl = el;
  requestAnimationFrame(() => el.classList.add('in'));

  videoEl = el.querySelector('[data-ad-video]');
  if (videoEl) {
    videoEl.muted = true;
    const p = videoEl.play();
    if (p && p.catch) p.catch(() => { /* المتصفح منع التشغيل التلقائي */ });
  }

  const stop = () => {
    if (onStop) onStop();
    hideAdhanScreen();
  };
  el.querySelector('[data-ad-stop]').addEventListener('click', stop);
  el.querySelectorAll('[data-ad-close]').forEach((b) => b.addEventListener('click', () => hideAdhanScreen()));

  if (iqamaMin > 0) startIqama(el.querySelector('[data-ad-iqama]'), iqamaMin);
  startPhrases(el, adhanId, name);
  return el;
}

/** يتبع المؤذن: يظهر العبارة عند بدء مقطعها ويخفيها في السكوت */
async function startPhrases(el, adhanId, prayerName) {
  clearInterval(phraseTimer);
  const node = el.querySelector('[data-ad-phrase]');
  if (!node) return;
  const isFajr = /fajr|فجر/.test(adhanId) || /الفجر/.test(prayerName);
  const list = isFajr ? FAJR_PHRASES : PHRASES;
  const timings = await loadTimings();
  const entry = timings[adhanId];
  let segs = entry && Array.isArray(entry.s) ? entry.s : null;
  let duration = entry ? entry.d : 0;

  const audio = document.getElementById('audio');
  const app = native();
  const nativePos = () => {
    if (!app || typeof app.adhanPos !== 'function') return -1;
    try { return Number(app.adhanPos()); } catch { return -1; }
  };

  let lastIdx = -1;
  let hiddenAt = 0;
  const tick = () => {
    let pos = nativePos();
    if (pos < 0 && audio && !audio.paused) pos = audio.currentTime * 1000;
    if (pos < 0) pos = 0;
    const t = pos / 1000;

    let idx = -1;
    if (segs && segs.length >= 6 && segs.length <= 20) {
      for (let i = 0; i < segs.length; i++) {
        const [s, e] = segs[i];
        if (t >= s && t < e) { idx = i; break; }
      }
      if (idx < 0 && t > 0) {
        // في السكوت بين المقاطع: أخفِ الكلمة
        if (node.textContent && Date.now() - hiddenAt > 300) { node.classList.remove('on'); }
        return;
      }
      if (idx >= 0) {
        const mapped = Math.min(list.length - 1, Math.round(idx * (list.length - 1) / Math.max(1, segs.length - 1)));
        if (mapped !== lastIdx) {
          lastIdx = mapped;
          node.textContent = list[mapped];
          node.classList.remove('on');
          void node.offsetWidth;
          node.classList.add('on');
          hiddenAt = Date.now();
        }
      }
      return;
    }

    // بدون توقيتات: توزيع متساوٍ على مدة الأذان
    if (!duration && audio && audio.duration) duration = audio.duration;
    if (!duration) duration = 180;
    const per = duration / list.length;
    const i = Math.min(list.length - 1, Math.floor(t / per));
    if (i !== lastIdx) {
      lastIdx = i;
      node.textContent = list[i];
      node.classList.remove('on');
      void node.offsetWidth;
      node.classList.add('on');
    }
  };
  tick();
  phraseTimer = setInterval(tick, 400);
}

function startIqama(node, minutes) {
  clearInterval(iqamaTimer);
  const end = Date.now() + minutes * 60000;
  const draw = () => {
    const left = Math.max(0, end - Date.now());
    const m = Math.floor(left / 60000);
    const s = Math.floor((left % 60000) / 1000);
    node.textContent = left > 0
      ? `الإقامة بعد ${ar(m)}:${pad2(s)}`
      : 'حان وقت الإقامة';
    if (left <= 0) clearInterval(iqamaTimer);
  };
  draw();
  iqamaTimer = setInterval(draw, 1000);
}

export function hideAdhanScreen(silent = false) {
  clearInterval(iqamaTimer);
  clearInterval(phraseTimer);
  if (videoEl) {
    try { videoEl.pause(); videoEl.removeAttribute('src'); videoEl.load(); } catch { /* تجاهل */ }
    videoEl = null;
  }
  if (!overlayEl) return;
  const el = overlayEl;
  overlayEl = null;
  if (silent) { el.remove(); return; }
  el.classList.remove('in');
  setTimeout(() => el.remove(), 220);
}

export function adhanScreenOpen() {
  return !!overlayEl;
}

/** صفحة #/adhan — تُفتح من الإشعار في التطبيق الأصلي */
export async function renderAdhanRoute(el, params) {
  const id = params.get('p') || 'dhuhr';
  const names = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
  const time = params.get('t') || '';
  el.innerHTML = '<div class="wrap fade-in"></div>';
  showAdhanScreen({ name: names[id] || 'الصلاة', timeText: time, adhanId: `doha_${id}` });
  el.querySelector('.wrap').innerHTML = `<div class="card pad" style="margin-top:80px;text-align:center">
    <p class="small muted">شاشة الأذان مفتوحة. اقفل الصفحة للرجوع للتطبيق.</p>
    <button class="btn btn-primary btn-sm" data-preview-look style="margin-top:10px">عرض المظهر الحالي</button>
  </div>`;
  el.querySelector('[data-preview-look]').addEventListener('click', () => {
    showAdhanScreen({ name: names[id] || 'الصلاة', timeText: time, adhanId: `doha_${id}` });
  });
}

export function setAdhanLook(id) {
  setSetting('adhanLook', id);
  save();
}
