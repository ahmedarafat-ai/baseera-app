/* fasting.js — صائمون: فضل صيام اليوم وأحاديثه، وتسجيل صيامك */

import { go } from './router.js';
import { esc, icon, ar, toast } from './ui.js';
import { state, save, todayKey, addPoints, touchStreak } from './store.js';
import { hijriParts } from './hijri.js';
import { cityById, methodById, prayerTimes } from './prayer.js';

const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const WEEK = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

let cache = null;

async function loadData() {
  if (cache) return cache;
  try {
    const res = await fetch(new URL('data/fasting.json', document.baseURI).href);
    cache = res.ok ? await res.json() : { general: null, days: [] };
  } catch {
    cache = { general: null, days: [] };
  }
  return cache;
}

/** يختار فضل اليوم: مناسبات هجرية أولاً ثم أيام الأسبوع ثم الفضل العام */
function pickDay(data, date) {
  const h = hijriParts(date);
  const dow = date.getDay();
  const days = data.days || [];
  const hit = days.find((d) => {
    if (d.kind === 'hijri_month') return h.m === d.month;
    if (d.kind === 'hijri_date') return h.m === d.month && d.days.includes(h.d);
    if (d.kind === 'hijri_day') return d.days.includes(h.d);
    if (d.kind === 'weekday') return d.weekdays.includes(dow);
    return false;
  });
  return hit || { ...(data.general || {}), id: 'general' };
}

function trackRecord(key) {
  if (!state.tracker) state.tracker = {};
  if (!state.tracker[key]) state.tracker[key] = { p: [false, false, false, false, false], f: false };
  return state.tracker[key];
}

function fmtCountdown(ms) {
  if (ms <= 0) return 'خلص الوقت';
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${ar(h)} ساعة و${ar(m)} دقيقة`;
  return `${ar(m)} دقيقة`;
}

export async function renderFasting(el) {
  const data = await loadData();
  let offset = 0; // 0 = اليوم، ١ = بكرة، -١ = إمبارح

  function draw() {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const h = hijriParts(date);
    const info = pickDay(data, date);
    const key = todayKey(date);
    const rec = trackRecord(key);
    const isToday = offset === 0;

    // العدّاد: للمغرب لو إحنا في النهار، ولو بعد المغرب يعد للفجر
    let label = 'باقي على المغرب';
    let target = null;
    try {
      const city = cityById(state.settings.city || 'cairo');
      const method = methodById(state.settings.method || 'egypt');
      const times = prayerTimes(date, city, method);
      if (times) {
        if (times.maghrib && now < times.maghrib && isToday) target = times.maghrib;
        else if (times.fajr) { label = 'باقي على الفجر'; target = times.fajr; }
      }
    } catch { /* تجاهل */ }

    const items = (info.items || []).map((it) => `
      <div class="fast-item">
        <p class="fast-text" ${it.type === 'ayah' ? 'style="font-family:var(--font-quran);font-size:19px;line-height:2.1"' : ''}>${esc(it.text)}</p>
        <span class="fast-src">${it.type === 'ayah' ? 'قرآن' : 'حديث'} • ${esc(it.source)}</span>
      </div>`).join('');

    el.innerHTML = `
      <div class="wrap fade-in">
        <div class="reader-bar">
          <button class="icon-btn" data-back>${icon('chevron-right')}</button>
          <div class="grow col" style="gap:0">
            <span class="strong">صائمون</span>
            <span class="tiny muted">فضل صيام اليوم وأحاديثه</span>
          </div>
        </div>

        <div class="card pad fast-head" style="margin-top:14px">
          <span class="fast-pill">${ar(h.d)} ${HIJRI_MONTHS[(h.m || 1) - 1] || ''} ${ar(h.y)}هـ</span>
          <p class="fast-day">${icon('moon', 'icon icon-sm')} ${WEEK[date.getDay()]}${isToday ? ' — النهارده' : ''}</p>
          ${target ? `<span class="fast-count">${label}: ${fmtCountdown(target - now)}</span>` : ''}
        </div>

        <div class="card pad" style="margin-top:12px">
          <h3 class="fast-title">${info.id === 'general' ? 'فضل الصيام' : `فضل صيام ${esc(info.title || 'هذا اليوم')}`}</h3>
          <p class="fast-body">${esc(info.body || '')}</p>
        </div>

        ${items ? `<div class="card pad" style="margin-top:12px">
          <h3 class="fast-title">آيات وأحاديث</h3>
          ${items}
        </div>` : ''}

        <div class="card pad" style="margin-top:12px">
          <div class="row between">
            <div class="col" style="gap:0">
              <span class="strong" style="font-size:14px">صمت ${isToday ? 'النهارده' : (offset > 0 ? 'اليوم ده' : 'اليوم ده')}؟</span>
              <span class="tiny muted">${rec.f ? 'مسجّل ✓ — يتعدّل في متتبع الصلاة' : 'سجّله في المتتبع'}</span>
            </div>
            <button class="switch ${rec.f ? 'on' : ''}" data-fast></button>
          </div>
        </div>

        <div class="row" style="gap:8px;margin-top:14px">
          <button class="btn btn-ghost grow" data-prev>${icon('chevron-right', 'icon icon-sm')} اليوم اللي قبله</button>
          <button class="btn btn-ghost grow" data-next>${icon('chevron-left', 'icon icon-sm')} اليوم اللي بعده</button>
        </div>

        <p class="tiny muted center" style="margin:16px 0;line-height:1.9">
          النصوص من القرآن الكريم والسنة، والمصدر مكتوب مع كل نص.<br>
          الفضائل مذكورة بأصلها، والتفاصيل تُراجع مع أهل العلم.
        </p>
      </div>`;

    el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
    el.querySelector('[data-prev]').addEventListener('click', () => { offset -= 1; draw(); });
    el.querySelector('[data-next]').addEventListener('click', () => { offset += 1; draw(); });
    el.querySelector('[data-fast]').addEventListener('click', (ev) => {
      const r = trackRecord(key);
      r.f = !r.f;
      save();
      ev.currentTarget.classList.toggle('on', r.f);
      if (r.f && isToday) {
        addPoints(3);
        touchStreak();
        toast('تسجّل صيامك — تقبل الله');
      } else {
        toast(r.f ? 'مسجّل' : 'اتشال');
      }
      draw();
    });
  }

  draw();
}
