/* worship.js — متتبع الصلاة والصيام + الختمة */

import { state, save, addPoints, touchStreak, todayKey } from './store.js';
import { go } from './router.js';
import { esc, icon, ar, toast, h, sheet, buzz } from './ui.js';

const PRAYERS = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const TOTAL_PAGES = 604;
const PAGES_PER_JUZ = TOTAL_PAGES / 30;

function ensure() {
  if (!state.tracker) state.tracker = {};
  return state.tracker;
}

function dayRec(key) {
  const t = ensure();
  if (!t[key]) t[key] = { p: [0, 0, 0, 0, 0], f: 0 };
  if (!Array.isArray(t[key].p)) t[key].p = [0, 0, 0, 0, 0];
  return t[key];
}

const prayedCount = (rec) => rec.p.filter(Boolean).length;
const isFull = (rec) => prayedCount(rec) === 5;

function streakDays() {
  const t = ensure();
  let n = 0;
  const d = new Date();
  for (;;) {
    const key = todayKey(d);
    const rec = t[key];
    if (rec && isFull(rec)) {
      n += 1;
      d.setDate(d.getDate() - 1);
    } else if (n === 0 && key === todayKey()) {
      // اليوم الحالي لم يكتمل بعد: نبدأ من أمس
      d.setDate(d.getDate() - 1);
      const y = t[todayKey(d)];
      if (y && isFull(y)) { n += 1; d.setDate(d.getDate() - 1); continue; }
      break;
    } else break;
  }
  return n;
}

/* ====================== متتبع الصلاة والصيام ====================== */
export function renderTracker(el) {
  let view = new Date();
  view.setDate(1);

  function draw() {
    const t = ensure();
    const y = view.getFullYear();
    const m = view.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const firstDow = new Date(y, m, 1).getDay(); // 0=الأحد
    // نبدأ الأسبوع بالسبت
    const lead = (firstDow + 1) % 7;

    let prayers = 0;
    let fasts = 0;
    let full = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const rec = t[todayKey(new Date(y, m, d))];
      if (!rec) continue;
      prayers += prayedCount(rec);
      if (rec.f) fasts += 1;
      if (isFull(rec)) full += 1;
    }
    const today = new Date();
    const daysPassed = (y === today.getFullYear() && m === today.getMonth())
      ? today.getDate()
      : (view < today ? daysInMonth : 0);
    const pct = daysPassed ? Math.round((prayers / (daysPassed * 5)) * 100) : 0;

    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const key = todayKey(new Date(y, m, d));
      const rec = t[key];
      const cnt = rec ? prayedCount(rec) : 0;
      const isToday = key === todayKey();
      const dots = Array.from({ length: 5 }, (_, i) => `<i style="width:5px;height:5px;border-radius:50%;display:inline-block;background:${rec && rec.p[i] ? 'var(--brand)' : 'var(--line-strong)'}"></i>`).join('');
      cells.push(`<button class="card" data-day="${d}" style="padding:6px 3px;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:64px;border-color:${isToday ? 'var(--gold)' : 'var(--line)'};${isFull(rec || { p: [] }) ? 'background:var(--brand-soft)' : ''}">
        <span style="font-size:12.5px;font-weight:800;color:${isToday ? 'var(--gold)' : 'var(--text)'}">${ar(d)}</span>
        <span style="display:flex;gap:2px">${dots}</span>
        <span style="font-size:10px;color:var(--muted)">${rec && rec.f ? '🌙' : ''}${isFull(rec || { p: [] }) ? ' ⭐' : ''}</span>
      </button>`);
    }

    el.innerHTML = `
      <div class="wrap fade-in">
        <div class="reader-bar">
          <button class="icon-btn" data-back>${icon('chevron-right')}</button>
          <div class="grow col" style="gap:0">
            <span class="strong">متتبع الصلاة والصيام</span>
            <span class="tiny muted">اضغط أي يوم لتسجيل صلواته وصيامه</span>
          </div>
        </div>

        <div class="card pad" style="margin-top:14px">
          <div class="row between">
            <button class="icon-btn" data-prev>${icon('chevron-right')}</button>
            <div class="col center" style="gap:0">
              <span class="strong">${MONTHS[m]} ${ar(y)}</span>
              <span class="tiny muted">${ar(full)} يوم كامل • ${ar(fasts)} يوم صيام</span>
            </div>
            <button class="icon-btn" data-next>${icon('chevron-left')}</button>
          </div>
          <div class="row" style="gap:10px;margin-top:12px">
            <div class="grow">
              <div class="progress"><i style="width:${Math.min(100, pct)}%"></i></div>
              <span class="tiny muted">${ar(pct)}٪ من صلوات الشهر (${ar(prayers)} من ${ar(daysPassed * 5)})</span>
            </div>
            <div class="center" style="min-width:64px">
              <div style="font-size:20px;font-weight:800">${ar(streakDays())}</div>
              <span class="tiny muted">يوم متواصل</span>
            </div>
          </div>
        </div>

        <div class="row" style="gap:4px;margin:14px 0 6px;justify-content:space-between">
          ${DAYS.map((d) => `<span class="tiny muted" style="flex:1;text-align:center">${d}</span>`).join('')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:5px">${cells.join('')}</div>

        <div class="card pad" style="margin-top:14px">
          <p class="small muted" style="line-height:1.9">
            كل يوم تُسجّل فيه الصلوات الخمس يحصل على ⭐، ويظهر القمر 🌙 عند تسجيل الصيام.
            بياناتك محفوظة على جهازك فقط، وتقدر ترجع لأي شهر فات وتسجّل فيه.
          </p>
        </div>
      </div>`;

    el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
    el.querySelector('[data-prev]').addEventListener('click', () => { view.setMonth(view.getMonth() - 1); draw(); });
    el.querySelector('[data-next]').addEventListener('click', () => { view.setMonth(view.getMonth() + 1); draw(); });
    el.querySelectorAll('[data-day]').forEach((b) => {
      b.addEventListener('click', () => openDay(new Date(y, m, Number(b.dataset.day)), draw));
    });
  }

  draw();
}

function openDay(date, onChange) {
  const key = todayKey(date);
  const rec = dayRec(key);
  const body = h(`<div class="col" style="gap:10px">
    <p class="small muted">${DAYS[(date.getDay() + 1) % 7]} ${ar(date.getDate())} ${MONTHS[date.getMonth()]}</p>
    ${PRAYERS.map((p, i) => `<div class="setting-row" style="border:0;padding:8px 0">
      <div class="sr-body"><div class="sr-title">${p}</div></div>
      <button class="switch ${rec.p[i] ? 'on' : ''}" data-p="${i}"></button>
    </div>`).join('')}
    <div class="setting-row" style="border:0;padding:8px 0">
      <div class="sr-body"><div class="sr-title">صيام</div><div class="sr-sub">رمضان أو تطوع</div></div>
      <button class="switch ${rec.f ? 'on' : ''}" data-f></button>
    </div>
    <button class="btn btn-primary btn-block" data-all>تسجيل الصلوات الخمس كلها</button>
  </div>`);
  const sh = sheet('تسجيل اليوم', body);

  const commit = () => {
    save();
    onChange && onChange();
  };

  body.querySelectorAll('[data-p]').forEach((b) => {
    b.addEventListener('click', () => {
      const i = Number(b.dataset.p);
      rec.p[i] = rec.p[i] ? 0 : 1;
      b.classList.toggle('on', !!rec.p[i]);
      buzz(8);
      commit();
    });
  });
  body.querySelector('[data-f]').addEventListener('click', (e) => {
    rec.f = rec.f ? 0 : 1;
    e.currentTarget.classList.toggle('on', !!rec.f);
    commit();
  });
  body.querySelector('[data-all]').addEventListener('click', () => {
    rec.p = [1, 1, 1, 1, 1];
    save();
    addPoints(2);
    touchStreak();
    body.querySelectorAll('[data-p]').forEach((b) => b.classList.add('on'));
    onChange && onChange();
    toast('تم تسجيل الصلوات الخمس ⭐');
  });
}

/* ====================== الختمة ====================== */
export function renderKhatma(el) {
  function ensureKhatma() {
    if (!state.khatma) state.khatma = { juz: [], target: '', start: '' };
    if (!Array.isArray(state.khatma.juz)) state.khatma.juz = [];
    return state.khatma;
  }

  function draw() {
    const k = ensureKhatma();
    const done = k.juz.length;
    const pct = Math.round((done / 30) * 100);
    const pagesDone = Math.round(done * PAGES_PER_JUZ);
    const pagesLeft = TOTAL_PAGES - pagesDone;

    let perDay = null;
    let daysLeft = null;
    if (k.target) {
      const target = new Date(k.target + 'T00:00:00');
      const now = new Date();
      daysLeft = Math.ceil((target - now) / 86400000);
      if (daysLeft > 0) perDay = Math.ceil(pagesLeft / daysLeft);
    }

    el.innerHTML = `
      <div class="wrap fade-in">
        <div class="reader-bar">
          <button class="icon-btn" data-back>${icon('chevron-right')}</button>
          <div class="grow col" style="gap:0">
            <span class="strong">الختمة</span>
            <span class="tiny muted">تابع ختمك للقرآن الكريم</span>
          </div>
          <button class="icon-btn" data-reset title="بدء ختمة جديدة">${icon('refresh')}</button>
        </div>

        <div class="next-prayer" style="margin-top:14px">
          <div class="np-label">أتممت</div>
          <div class="np-name">${ar(done)} <span style="font-size:16px">من ${ar(30)} جزءاً</span></div>
          <div class="np-time" style="font-size:34px">${ar(pct)}٪</div>
          <div class="np-left">${ar(pagesDone)} صفحة • باقي ${ar(pagesLeft)} صفحة</div>
        </div>

        <div class="card pad" style="margin-top:14px">
          <div class="progress"><i style="width:${pct}%"></i></div>
          <div class="row between" style="margin-top:10px">
            <span class="small muted">${perDay ? `لإتمامها في ${ar(daysLeft)} يوماً: ${ar(perDay)} صفحة يومياً` : 'حدد تاريخاً مستهدفاً لحساب الورد اليومي'}</span>
          </div>
          <div class="field" style="margin-top:12px">
            <label>تاريخ الختم المستهدف</label>
            <input class="input" type="date" data-target value="${esc(k.target || '')}">
          </div>
        </div>

        <p class="small strong" style="margin:18px 4px 8px">الجزء الذي أتممته</p>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px">
          ${Array.from({ length: 30 }, (_, i) => i + 1).map((n) => {
            const on = k.juz.includes(n);
            return `<button class="chip ${on ? 'on' : ''}" data-juz="${n}" style="justify-content:center;height:40px;font-weight:800">${ar(n)}</button>`;
          }).join('')}
        </div>

        <div class="card pad" style="margin-top:16px">
          <p class="small muted" style="line-height:1.9">
            الختمة تُحسب بالمصحف المدني (٦٠٤ صفحات، ٣٠ جزءاً، نحو ٢٠ صفحة للجزء).
            بياناتك محفوظة على جهازك.
          </p>
        </div>
      </div>`;

    el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
    el.querySelector('[data-target]').addEventListener('change', (e) => {
      k.target = e.target.value;
      save();
      draw();
    });
    el.querySelector('[data-reset]').addEventListener('click', () => {
      const body = h(`<div class="col" style="gap:12px">
        <p class="small">سيتم تصفير تقدم الختمة والبدء من جديد. التاريخ المستهدف يبقى.</p>
        <button class="btn btn-danger btn-block" data-yes>ابدأ ختمة جديدة</button></div>`);
      const sh = sheet('ختمة جديدة', body);
      body.querySelector('[data-yes]').addEventListener('click', () => {
        state.khatma = { juz: [], target: k.target || '', start: todayKey() };
        save();
        sh.close();
        draw();
        toast('بدأت ختمة جديدة');
      });
    });
    el.querySelectorAll('[data-juz]').forEach((b) => {
      b.addEventListener('click', () => {
        const n = Number(b.dataset.juz);
        const i = k.juz.indexOf(n);
        if (i >= 0) k.juz.splice(i, 1);
        else {
          k.juz.push(n);
          addPoints(3);
          buzz(12);
        }
        save();
        draw();
      });
    });
  }

  draw();
}
