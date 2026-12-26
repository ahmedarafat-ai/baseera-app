/* alarm.js — منبه الفجر: نغمة مميزة تُولَّد داخل التطبيق (يعمل والتطبيق مفتوح) */

import { state } from './store.js';
import { esc, icon, ar, h } from './ui.js';

let overlay = null;
let ringTimer = null;
let audioCtx = null;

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

/** يرن المنبه ويُظهر شاشة إيقاف */
export function ringFajr() {
  if (overlay) return;
  overlay = h(`<div class="alarm-overlay" role="alertdialog" aria-modal="true">
    <div class="alarm-box">
      <span class="alarm-ic">${icon('bell', 'icon icon-lg')}</span>
      <h2 class="alarm-title">حان وقت صلاة الفجر</h2>
      <p class="alarm-sub">${esc(new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }))} — حيّ على الصلاة، حيّ على الفلاح</p>
      <p class="alarm-note">المنبه يعمل والتطبيق مفتوح فقط. لو قفلت التطبيق مش هيرن.</p>
      <button class="btn btn-primary btn-block" data-stop>إيقاف المنبه</button>
      <button class="btn btn-ghost btn-block" data-snooze style="margin-top:8px">تأجيل ٥ دقائق</button>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  chime();
  vibrate();
  ringTimer = setInterval(() => { chime(); vibrate(); }, 6000);

  overlay.querySelector('[data-stop]').addEventListener('click', stopAlarm);
  overlay.querySelector('[data-snooze]').addEventListener('click', () => {
    stopAlarm();
    setTimeout(() => { ringFajr(); }, 5 * 60 * 1000);
  });
}

export function stopAlarm() {
  if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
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

export function alarmEnabled() {
  return !!(state.alarm && state.alarm.on);
}
