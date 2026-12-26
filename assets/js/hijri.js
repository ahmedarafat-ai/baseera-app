/* hijri.js — التقويم الهجري: عرض شهري مع الميلادي والمناسبات الإسلامية */

import { go } from './router.js';
import { esc, icon, ar, h } from './ui.js';
import { hijriDate } from './prayer.js';

const MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const WEEK = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

/* المناسبات: مفتاحها شهر-يوم هجري */
const EVENTS = {
  '1-1': 'رأس السنة الهجرية',
  '1-10': 'يوم عاشوراء',
  '3-12': 'المولد النبوي الشريف',
  '7-27': 'الإسراء والمعراج',
  '8-15': 'ليلة النصف من شعبان',
  '9-1': 'أول رمضان',
  '9-17': 'غزوة بدر',
  '9-21': 'فتح مكة',
  '9-27': 'ليلة القدر (المرجّحة)',
  '10-1': 'عيد الفطر المبارك',
  '12-9': 'يوم عرفة',
  '12-10': 'عيد الأضحى المبارك',
  '12-11': 'أيام التشريق',
  '12-12': 'أيام التشريق',
  '12-13': 'أيام التشريق',
};

const MONTH_NOTE = {
  1: 'من الأشهر الحرم',
  7: 'من الأشهر الحرم',
  9: 'شهر الصيام والقرآن',
  11: 'من الأشهر الحرم',
  12: 'شهر الحج',
};

const AR_MONTH_GRID = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

let fmtCache = null;
function hijriFmt() {
  if (!fmtCache) {
    fmtCache = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric', month: 'numeric', year: 'numeric',
    });
  }
  return fmtCache;
}

/** أجزاء التاريخ الهجري لليوم الميلادي المعطى */
export function hijriParts(date) {
  try {
    const parts = hijriFmt().formatToParts(date);
    const get = (t) => {
      const p = parts.find((x) => x.type === t);
      return p ? parseInt(p.value.replace(/[^\d]/g, ''), 10) : NaN;
    };
    return { y: get('year'), m: get('month'), d: get('day') };
  } catch {
    return { y: 0, m: 0, d: 0 };
  }
}

/** أول يوم من الشهر الهجري (بتاريخ ميلادي محلي) */
function firstDayOfHijriMonth(hy, hm) {
  // تقدير قريب: بداية التقويم الهجري ١٦ يوليو ٦٢٢م، والسنة ٣٥٤.٣٦٧ يوماً
  const base = new Date(622, 6, 16).getTime();
  const est = base + ((hy - 1) * 354.36707 + (hm - 1) * 29.53059) * 86400000;
  const guess = new Date(est);
  for (let i = -45; i <= 45; i += 1) {
    const d = new Date(guess.getFullYear(), guess.getMonth(), guess.getDate() + i);
    const p = hijriParts(d);
    if (p.y === hy && p.m === hm && p.d === 1) return d;
  }
  return null;
}

function monthLength(hy, hm) {
  const start = firstDayOfHijriMonth(hy, hm);
  if (!start) return 30;
  for (let i = 29; i <= 31; i += 1) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const p = hijriParts(d);
    if (p.m !== hm) return i;
  }
  return 30;
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function eventFor(hm, hd) {
  return EVENTS[`${hm}-${hd}`] || '';
}

/** أقرب المناسبات القادمة */
export function upcomingEvents(count = 4) {
  const out = [];
  const today = new Date();
  for (let i = 0; i < 400 && out.length < count; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const p = hijriParts(d);
    const ev = eventFor(p.m, p.d);
    if (ev) out.push({ date: d, name: ev, hijri: `${ar(p.d)} ${MONTHS[p.m - 1]} ${ar(p.y)}`, inDays: i });
  }
  return out;
}

export function renderHijri(el) {
  const today = new Date();
  const tp = hijriParts(today);
  let year = tp.y || 1447;
  let month = tp.m || 1;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">التقويم الهجري</span>
          <span class="tiny muted">${esc(hijriDate(today))}</span>
        </div>
        <button class="btn btn-ghost btn-sm" data-today>اليوم</button>
      </div>

      <div class="card pad" style="margin-top:14px">
        <div class="row between" style="align-items:center">
          <button class="icon-btn" data-prev aria-label="الشهر السابق">${icon('chevron-right')}</button>
          <div class="col center" style="gap:2px">
            <span class="strong" style="font-size:18px" data-title></span>
            <span class="tiny muted" data-sub></span>
          </div>
          <button class="icon-btn" data-next aria-label="الشهر التالي">${icon('chevron-left')}</button>
        </div>
        <div class="cal-week">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div>
        <div class="cal-grid" data-grid></div>
      </div>

      <div class="section" style="margin-top:18px">
        <div class="section-head"><span class="section-title">${icon('star', 'icon')} مناسبات الشهر</span></div>
        <div class="col" style="gap:8px" data-events></div>
      </div>

      <div class="section">
        <div class="section-head"><span class="section-title">${icon('calendar', 'icon')} المناسبات القادمة</span></div>
        <div class="col" style="gap:8px" data-upcoming></div>
        <p class="tiny muted" style="margin-top:10px;line-height:1.8">التواريخ الهجرية محسوبة بتقويم أم القرى المعتمد في التقويم الرسمي، وقد تختلف بداية الشهر يوماً واحداً عن الرؤية الشرعية في بلدك.</p>
      </div>
    </div>`;

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-prev]').addEventListener('click', () => shift(-1));
  el.querySelector('[data-next]').addEventListener('click', () => shift(1));
  el.querySelector('[data-today]').addEventListener('click', () => {
    year = tp.y; month = tp.m;
    draw();
  });

  function shift(delta) {
    month += delta;
    if (month > 12) { month = 1; year += 1; }
    if (month < 1) { month = 12; year -= 1; }
    draw();
  }

  function draw() {
    const start = firstDayOfHijriMonth(year, month);
    const len = monthLength(year, month);
    el.querySelector('[data-title]').textContent = `${MONTHS[month - 1]} ${ar(year)}هـ`;
    const grid = el.querySelector('[data-grid]');
    const eventsBox = el.querySelector('[data-events]');
    if (!start) {
      grid.innerHTML = '<p class="small muted center" style="grid-column:1/-1;padding:20px">تعذر حساب الشهر</p>';
      el.querySelector('[data-sub]').textContent = '';
      eventsBox.innerHTML = '';
      return;
    }
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + len - 1);
    el.querySelector('[data-sub]').textContent =
      `${AR_MONTH_GRID[start.getMonth()]} – ${AR_MONTH_GRID[end.getMonth()]} ${end.getFullYear()}`;

    const lead = start.getDay();
    const cells = [];
    for (let i = 0; i < lead; i += 1) cells.push('<span class="cal-cell empty"></span>');
    const monthEvents = [];
    for (let d = 1; d <= len; d += 1) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d - 1);
      const isToday = sameDay(date, today);
      const isFri = date.getDay() === 5;
      const ev = eventFor(month, d);
      if (ev) monthEvents.push({ d, ev, date });
      cells.push(`<button class="cal-cell${isToday ? ' today' : ''}${ev ? ' has-event' : ''}${isFri ? ' friday' : ''}" data-d="${d}">
        <span class="cal-h">${ar(d)}</span>
        <span class="cal-g">${ar(date.getDate())}</span>
        ${ev ? '<span class="cal-dot"></span>' : ''}
      </button>`);
    }
    grid.innerHTML = cells.join('');

    eventsBox.innerHTML = monthEvents.length
      ? monthEvents.map((x) => `<button class="cat-card" data-ed="${x.d}">
          <span class="cat-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('star', 'icon icon-sm')}</span>
          <span class="grow col" style="gap:0">
            <span class="strong" style="font-size:14px">${esc(x.ev)}</span>
            <span class="small muted">${ar(x.d)} ${MONTHS[month - 1]} — ${ar(x.date.getDate())} ${AR_MONTH_GRID[x.date.getMonth()]}</span>
          </span>
        </button>`).join('')
      : '<p class="small muted center" style="padding:8px">لا مناسبات مسجّلة في هذا الشهر</p>';

    el.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => openDay(Number(b.dataset.d), start)));
    el.querySelectorAll('[data-ed]').forEach((b) => b.addEventListener('click', () => openDay(Number(b.dataset.ed), start)));

    const up = upcomingEvents(4);
    el.querySelector('[data-upcoming]').innerHTML = up.map((u) => `<div class="row between" style="gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:14px;background:var(--surface)">
      <div class="col" style="gap:1px">
        <span class="strong" style="font-size:13.5px">${esc(u.name)}</span>
        <span class="tiny muted">${esc(u.hijri)}</span>
      </div>
      <span class="chip on">${u.inDays === 0 ? 'اليوم' : u.inDays === 1 ? 'غداً' : `بعد ${ar(u.inDays)} يوم`}</span>
    </div>`).join('');
  }

  function openDay(d, start) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d - 1);
    const ev = eventFor(month, d);
    const p = hijriParts(date);
    const body = h(`<div class="col" style="gap:14px">
      <div class="card pad" style="text-align:center;margin:0">
        <div class="strong" style="font-size:19px">${ar(p.d)} ${MONTHS[p.m - 1]} ${ar(p.y)}هـ</div>
        <div class="small muted" style="margin-top:4px">${AR_MONTH_GRID[date.getMonth()]} ${ar(date.getDate())}، ${ar(date.getFullYear())}م</div>
        <div class="tiny muted" style="margin-top:6px">${WEEK[date.getDay()]}</div>
      </div>
      ${ev ? `<div class="row" style="gap:10px">
        <span class="sr-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('star', 'icon icon-sm')}</span>
        <div class="sr-body"><div class="sr-title">${esc(ev)}</div><div class="sr-sub">مناسبة إسلامية</div></div>
      </div>` : '<p class="small muted center">لا مناسبة في هذا اليوم</p>'}
    </div>`);
    // نافذة سفلية بسيطة
    import('./ui.js').then(({ sheet }) => sheet('تفاصيل اليوم', body));
  }

  draw();
}

export { MONTHS as HIJRI_MONTHS, EVENTS as HIJRI_EVENTS };
