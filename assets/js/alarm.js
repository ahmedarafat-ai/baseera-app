/* alarm.js — منبه الفجر: نغمة مختارة + أسئلة لازم تجاوبها عشان يوقف (يعمل والتطبيق مفتوح) */

import { state, save } from './store.js';
import { esc, icon, ar, h, toast } from './ui.js';
import { speak, cancelVoice } from './tasmee3-voice.js';

let overlay = null;
let ringTimer = null;
let audioCtx = null;
let player = null;
let quizCache = null;
let previewTimer = null;

/** أيام الأسبوع بترتيب عربي يبدأ بالسبت (getDay: 0 = الأحد) */
export const ALARM_DAYS = [
  { d: 6, label: 'السبت', short: 'س' },
  { d: 0, label: 'الأحد', short: 'ح' },
  { d: 1, label: 'الاثنين', short: 'ن' },
  { d: 2, label: 'الثلاثاء', short: 'ث' },
  { d: 3, label: 'الأربعاء', short: 'ر' },
  { d: 4, label: 'الخميس', short: 'خ' },
  { d: 5, label: 'الجمعة', short: 'ج' },
];

export const ALARM_TONES = [
  { id: 'chime', name: 'نغمة مميزة (تُولَّد داخل التطبيق)' },
  { id: 'voice', name: 'نداء: الصلاة خير من النوم' },
];

function ctx() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { audioCtx = new AC(); } catch { audioCtx = null; }
  return audioCtx;
}

/** نغمة صاعدة مميزة (لا تُشبه الأذان) */
export function chime() {
  const ac = ctx();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const t0 = ac.currentTime;
  const notes = [659.25, 830.6, 987.77, 1318.5];
  notes.forEach((freq, i) => {
    const start = t0 + i * 0.32;
    [0, 0.012].forEach((detune, k) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = k === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(k === 0 ? 0.22 : 0.08, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.9);
      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(start + 1);
    });
  });
}

function vibrate() {
  if (navigator.vibrate) {
    try { navigator.vibrate([300, 200, 300, 200, 600]); } catch { /* تجاهل */ }
  }
}

/** إعدادات المنبه مع القيم الافتراضية */
export function alarmCfg() {
  const a = state.alarm || {};
  return {
    on: !!a.on,
    tone: a.tone || 'chime',
    questions: Number.isFinite(Number(a.questions)) ? Number(a.questions) : 3,
    days: Array.isArray(a.days) && a.days.length ? a.days : ALARM_DAYS.map((x) => x.d),
  };
}

export function setAlarm(patch) {
  state.alarm = { ...alarmCfg(), ...patch };
  save();
}

export function alarmEnabled() {
  return alarmCfg().on;
}

export function alarmDayOk(day) {
  return alarmCfg().days.includes(day);
}

/* ---------- الأصوات ---------- */

async function fajrAdhans() {
  try {
    const res = await fetch(new URL('data/adhan.json', document.baseURI).href);
    if (!res.ok) return [];
    const list = (await res.json()).adhan || [];
    return list.filter((x) => x.kind === 'fajr' && x.url && x.licence !== 'غير معلن في المصدر').slice(0, 8);
  } catch {
    return [];
  }
}

export async function toneList() {
  const adhans = await fajrAdhans();
  return [...ALARM_TONES, ...adhans.map((x) => ({ id: `adhan:${x.id}`, name: x.name, url: x.url }))];
}

export function stopTone() {
  if (previewTimer) { clearTimeout(previewTimer); previewTimer = null; }
  if (player) {
    try { player.pause(); } catch { /* تجاهل */ }
    player = null;
  }
  cancelVoice();
}

function playToneOnce(toneId, { loop = false } = {}) {
  stopTone();
  if (toneId === 'voice') {
    speak('الصلاة خير من النوم، الصلاة خير من النوم، حي على الصلاة، حي على الفلاح');
    return;
  }
  if (toneId && toneId.startsWith('adhan:')) {
    toneList().then((list) => {
      const item = list.find((x) => x.id === toneId);
      if (!item || !item.url) { chime(); return; }
      const au = new Audio(item.url);
      au.loop = loop;
      player = au;
      au.play().catch(() => { chime(); });
    });
    return;
  }
  chime();
}

/** سماع سريع للنغمة من شاشة الإعدادات */
export function previewTone(toneId) {
  playToneOnce(toneId, { loop: false });
  if (toneId === 'chime') previewTimer = setTimeout(stopTone, 4000);
}

export function alarmToneName() {
  const cfg = alarmCfg();
  if (cfg.tone === 'chime') return 'نغمة مميزة';
  if (cfg.tone === 'voice') return 'الصلاة خير من النوم';
  return 'أذان الفجر';
}

/* ---------- الأسئلة ---------- */

async function loadQuiz() {
  if (quizCache) return quizCache;
  try {
    const res = await fetch(new URL('data/quiz.json', document.baseURI).href);
    quizCache = res.ok ? (await res.json()).questions || [] : [];
  } catch {
    quizCache = [];
  }
  return quizCache;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeQuestions(bank, n) {
  return shuffle(bank).slice(0, n).map((q) => {
    const right = q.o[q.a];
    const wrongs = shuffle(q.o.filter((_, i) => i !== q.a)).slice(0, 2);
    return { q: q.q, options: shuffle([right, ...wrongs]), right };
  });
}

/* ---------- الرنين ---------- */

export function ringFajr() {
  if (overlay) return;
  const cfg = alarmCfg();
  const total = Math.max(0, Math.min(5, cfg.questions));

  overlay = h(`<div class="alarm-overlay" role="alertdialog" aria-modal="true">
    <div class="alarm-box">
      <span class="alarm-ic">${icon('bell', 'icon icon-lg')}</span>
      <h2 class="alarm-title">حان وقت صلاة الفجر</h2>
      <p class="alarm-sub">الصلاة خير من النوم</p>
      <p class="alarm-sub" data-clock>${esc(new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }))}</p>
      <div data-quiz></div>
      <button class="btn btn-primary btn-block" data-stop ${total ? 'disabled' : ''}>${total ? `جاوب ${ar(total)} أسئلة عشان توقف` : 'إيقاف المنبه'}</button>
      <button class="btn btn-ghost btn-block" data-snooze style="margin-top:8px">تأجيل ٥ دقائق</button>
      <p class="alarm-note">المنبه يعمل والتطبيق مفتوح فقط. لو قفلت التطبيق مش هيرن.</p>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  playToneOnce(cfg.tone, { loop: true });
  vibrate();
  ringTimer = setInterval(() => {
    if (cfg.tone === 'voice' || cfg.tone === 'chime') playToneOnce(cfg.tone);
    vibrate();
  }, 8000);

  overlay.querySelector('[data-stop]').addEventListener('click', (ev) => {
    if (ev.currentTarget.disabled) return;
    stopAlarm();
  });
  overlay.querySelector('[data-snooze]').addEventListener('click', () => {
    stopAlarm();
    setTimeout(() => { ringFajr(); }, 5 * 60 * 1000);
  });

  const quizEl = overlay.querySelector('[data-quiz]');
  const stopBtn = overlay.querySelector('[data-stop]');

  if (!total) return;

  loadQuiz().then((bank) => {
    if (!overlay || !quizEl) return;
    if (!bank.length) {
      stopBtn.disabled = false;
      stopBtn.textContent = 'إيقاف المنبه';
      return;
    }
    const qs = makeQuestions(bank, total);
    let idx = 0;

    const draw = () => {
      if (!overlay) return;
      const q = qs[idx];
      quizEl.innerHTML = `
        <div class="alarm-q">
          <p class="alarm-q-count">سؤال ${ar(idx + 1)} من ${ar(total)}</p>
          <p class="alarm-q-text">${esc(q.q)}</p>
          <div class="alarm-opts">
            ${q.options.map((o, i) => `<button class="alarm-opt" data-o="${i}">${esc(o)}</button>`).join('')}
          </div>
        </div>`;
      quizEl.querySelectorAll('[data-o]').forEach((b) => {
        b.addEventListener('click', () => {
          const chosen = q.options[Number(b.dataset.o)];
          if (chosen === q.right) {
            idx += 1;
            if (idx >= qs.length) {
              quizEl.innerHTML = '<p class="alarm-done">تمام — تقبل الله 🤲</p>';
              stopBtn.disabled = false;
              stopBtn.textContent = 'إيقاف المنبه';
            } else {
              draw();
            }
          } else {
            b.classList.add('bad');
            vibrate();
            setTimeout(() => b.classList.remove('bad'), 600);
          }
        });
      });
    };
    draw();
  });
}

export function stopAlarm() {
  if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
  stopTone();
  if (navigator.vibrate) { try { navigator.vibrate(0); } catch { /* تجاهل */ } }
  if (overlay) {
    overlay.classList.remove('open');
    const el = overlay;
    overlay = null;
    setTimeout(() => el.remove(), 240);
  }
}

export function alarmRinging() {
  return !!overlay;
}
