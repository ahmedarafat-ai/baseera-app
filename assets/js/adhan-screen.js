/* adhan-screen.js — شاشة الأذان بملء الشاشة (مظهر من اختيار المستخدم) */

import { state, setSetting, save } from './store.js';
import { esc, icon, ar, pad2, toast } from './ui.js';

/** مظاهر الأذان — كلها مرسومة داخل التطبيق (لا صور منسوخة من أحد) */
export const ADHAN_LOOKS = [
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
  return lookById(ADHAN_LOOKS.some((l) => l.id === id) ? id : 'layl');
}

const VERSE = 'إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا';

function skyline(accent, dark) {
  const o = dark ? 0.55 : 0.16;
  const o2 = dark ? 0.3 : 0.1;
  return `<svg class="ad-sky" viewBox="0 0 400 140" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <path d="M318 18a15 15 0 1 0 0 30 19 19 0 1 1 0-30z" fill="${accent}" opacity="${dark ? 0.55 : 0.3}"/>
    <g fill="${accent}" opacity="${o2}">
      <path d="M96 140V74h6V58h-2l-2-6-2 6h-2v16h6v66zM106 140V74h6V58h-2l-2-6-2 6h-2v16h6v66z"/>
      <path d="M292 140V74h6V58h-2l-2-6-2 6h-2v16h6v66zM302 140V74h6V58h-2l-2-6-2 6h-2v16h6v66z"/>
    </g>
    <g fill="${accent}" opacity="${o}">
      <path d="M120 140V96c0-26 36-30 36-58 0 28 36 32 36 58v44z"/>
      <path d="M118 100h40v-8h-40zM156 92h40v8h-40z"/>
      <rect x="112" y="104" width="88" height="36" rx="2"/>
      <path d="M96 140V92c0-14 10-18 10-30 0-6-4-8-4-8s12-2 12 8c0 6-4 8-4 14v64z"/>
      <path d="M294 140V92c0-14 10-18 10-30 0-6-4-8-4-8s12-2 12 8c0 6-4 8-4 14v64z"/>
      <path d="M0 140v-30h18v-8h6v8h16v-24c0-10 12-14 12-24 0 10 12 14 12 24v24h14v-6h8v6h20v30z"/>
      <path d="M330 140v-26h16v-8h6v8h14v-22c0-8 10-12 10-20 0 8 10 12 10 20v22h14v48z"/>
    </g>
    <g fill="${accent}" opacity="${dark ? 0.2 : 0.08}">
      <circle cx="150" cy="122" r="3"/><circle cx="168" cy="122" r="3"/><circle cx="186" cy="122" r="3"/>
    </g>
  </svg>`;
}

let overlayEl = null;
let iqamaTimer = null;

/** يبني شاشة الأذان ويعرضها */
export function showAdhanScreen(opts = {}) {
  hideAdhanScreen(true);
  const look = adhanLook();
  const name = opts.name || 'الصلاة';
  const timeText = opts.timeText || '';
  const iqamaMin = Number(opts.iqamaMinutes || 0);
  const onStop = typeof opts.onStop === 'function' ? opts.onStop : null;

  const el = document.createElement('div');
  el.className = `adhan-screen ${look.dark ? 'is-dark' : 'is-light'}`;
  el.style.setProperty('--ad-accent', look.accent);
  el.style.setProperty('--ad-ink', look.ink);
  el.style.background = `linear-gradient(180deg, ${look.sky[0]} 0%, ${look.sky[1]} 55%, ${look.sky[2]} 100%)`;
  el.innerHTML = `
    ${skyline(look.accent, look.dark)}
    <div class="ad-top">
      <span class="ad-brand">${icon('moon', 'icon icon-sm')} بصيرة</span>
      <button class="ad-x" data-ad-close aria-label="إغلاق">${icon('x', 'icon icon-sm')}</button>
    </div>
    <div class="ad-mid">
      <p class="ad-verse">${esc(VERSE)}</p>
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

  const stop = () => {
    if (onStop) onStop();
    hideAdhanScreen();
  };
  el.querySelector('[data-ad-stop]').addEventListener('click', stop);
  el.querySelectorAll('[data-ad-close]').forEach((b) => b.addEventListener('click', () => hideAdhanScreen()));

  if (iqamaMin > 0) startIqama(el.querySelector('[data-ad-iqama]'), iqamaMin);
  return el;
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
  showAdhanScreen({ name: names[id] || 'الصلاة', timeText: time });
  el.querySelector('.wrap').innerHTML = `<div class="card pad" style="margin-top:80px;text-align:center">
    <p class="small muted">شاشة الأذان مفتوحة. اقفل الصفحة للرجوع للتطبيق.</p>
    <button class="btn btn-primary btn-sm" data-preview-look style="margin-top:10px">عرض المظهر الحالي</button>
  </div>`;
  el.querySelector('[data-preview-look]').addEventListener('click', () => {
    showAdhanScreen({ name: names[id] || 'الصلاة', timeText: time });
  });
}

export function setAdhanLook(id) {
  setSetting('adhanLook', id);
  save();
}
