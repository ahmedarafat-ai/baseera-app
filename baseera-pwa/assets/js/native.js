/* native.js — الجسر مع تطبيق أندرويد (APK). في المتصفح لا يفعل شيئاً. */

import { state } from './store.js';
import { cityById, methodById, prayerTimes } from './prayer.js';

const ORDER = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];

export function native() {
  return (typeof window !== 'undefined' && window.AndroidApp) ? window.AndroidApp : null;
}

export function isNative() {
  return !!native();
}

/** يرسل جدول الصلوات لـ٣٠ يوماً للتطبيق الأصلي حتى يؤذن والتطبيق مغلق. */
export function pushSchedule() {
  const app = native();
  if (!app || typeof app.setSchedule !== 'function') return;
  try {
    const city = cityById(state.settings.city);
    const method = methodById(state.settings.method);
    const prayers = state.settings.adhanPrayers || ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const now = Date.now();
    const out = [];
    const today = new Date();
    for (let i = 0; i < 30; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i, 12, 0, 0, 0);
      const t = prayerTimes(d, city, method);
      for (const [id, name] of ORDER) {
        if (!prayers.includes(id)) continue;
        const dt = t[id];
        if (!dt || dt.getTime() < now + 30000) continue;
        out.push({ ms: dt.getTime(), id, name });
      }
    }
    app.setSchedule(JSON.stringify(out));
    pushAlarmCfg();
  } catch { /* تجاهل */ }
}

export function nativeStatus() {
  const app = native();
  if (!app || typeof app.status !== 'function') return null;
  try { return JSON.parse(app.status()); } catch { return null; }
}

export function setNativePrefs(patch) {
  const app = native();
  if (app && typeof app.setPrefs === 'function') {
    try { app.setPrefs(JSON.stringify(patch)); } catch { /* تجاهل */ }
  }
}

export function testPre(seconds = 30) {
  const app = native();
  if (app && typeof app.testPre === 'function') app.testPre(seconds);
}

export function testFajr(seconds = 30) {
  const app = native();
  if (app && typeof app.testFajr === 'function') app.testFajr(seconds);
}

export function stopNativeAdhan() {
  const app = native();
  if (app && typeof app.stopAdhan === 'function') app.stopAdhan();
}

export function pushAlarmCfg() {
  const app = native();
  if (!app || typeof app.setAlarmCfg !== 'function') return;
  try {
    const a = state.alarm || {};
    app.setAlarmCfg(JSON.stringify({
      fajrOn: !!a.on,
      fajrDays: Array.isArray(a.days) && a.days.length ? a.days.join(',') : '0,1,2,3,4,5,6',
    }));
  } catch { /* تجاهل */ }
}

export function canOverlay() {
  const app = native();
  if (!app || typeof app.canOverlay !== 'function') return false;
  try { return !!app.canOverlay(); } catch { return false; }
}

export function openOverlaySettings() {
  const app = native();
  if (app && typeof app.openOverlaySettings === 'function') {
    try { app.openOverlaySettings(); } catch { /* تجاهل */ }
  }
}

export function overlayRunning() {
  const app = native();
  if (!app || typeof app.overlayRunning !== 'function') return false;
  try { return !!app.overlayRunning(); } catch { return false; }
}

/** يشغّل/يوقف الذكر العائم فوق التطبيقات (أندرويد فقط). */
export function setNativeOverlay(on, rateMinutes, texts, times) {
  const app = native();
  if (!app || typeof app.setOverlay !== 'function') return false;
  try {
    app.setOverlay(JSON.stringify({
      on: !!on,
      rate: Number(rateMinutes) || 120,
      texts: JSON.stringify(texts || []),
      times: JSON.stringify(times || []),
    }));
    return true;
  } catch { return false; }
}

/** أوقات أذكار الصباح/المساء/النوم اللي المستخدم مفعّلها — عشان الشريط العائم يظهر فيها. */
export function overlayTimes(adhkar) {
  const KIND = { morning: 0, evening: 1, sleep: 2 };
  const out = [];
  for (const k of Object.keys(KIND)) {
    const c = adhkar && adhkar[k];
    if (!c || !c.on || !c.time) continue;
    const [h, m] = String(c.time).split(':').map((n) => parseInt(n, 10));
    if (Number.isNaN(h) || Number.isNaN(m)) continue;
    out.push({ h, m, kind: KIND[k] });
  }
  return out;
}

export function canFullScreen() {
  const app = native();
  if (!app || typeof app.canFullScreen !== 'function') return true;
  try { return !!app.canFullScreen(); } catch { return true; }
}

export function openFullScreenSettings() {
  const app = native();
  if (app && typeof app.openFullScreenSettings === 'function') {
    try { app.openFullScreenSettings(); } catch { /* تجاهل */ }
  }
}

export function testAdhan(seconds = 60) {
  const app = native();
  if (app && typeof app.testIn === 'function') app.testIn(seconds);
}

export function openExactSettings() {
  const app = native();
  if (app && typeof app.openExactSettings === 'function') app.openExactSettings();
}

export function openNotificationSettings() {
  const app = native();
  if (app && typeof app.openNotificationSettings === 'function') app.openNotificationSettings();
}

/** يرسل رابط الأذان المختار لتنزيله داخل التطبيق ليعمل بدون إنترنت. */
export function cacheAdhan(url) {
  const app = native();
  if (app && typeof app.setAdhanUrl === 'function' && url) app.setAdhanUrl(url);
}
