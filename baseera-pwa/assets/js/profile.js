/* profile.js — الملف الشخصي والنقاط والإحصاءات (كلها محلية) */

import { go } from './router.js';
import { esc, icon, ar, h } from './ui.js';
import { state, versesRead } from './store.js';
import { G } from './gender.js';
import { hijriDate } from './prayer.js';

const LEVELS = [
  { at: 0, name: 'بداية الطريق' },
  { at: 100, name: 'مواصل' },
  { at: 300, name: 'مجتهد' },
  { at: 600, name: 'مثابر' },
  { at: 1000, name: 'مُنيب' },
  { at: 1600, name: 'من أهل القرآن' },
  { at: 2500, name: 'علامة' },
];

export function levelFor(points) {
  let cur = LEVELS[0];
  let next = null;
  for (const l of LEVELS) {
    if (points >= l.at) cur = l;
    else { next = l; break; }
  }
  return { cur, next };
}

function trackerStats() {
  const t = state.tracker || {};
  let prayerMarks = 0;
  let fullDays = 0;
  let fastDays = 0;
  Object.values(t).forEach((rec) => {
    const p = (rec && rec.p) || [];
    const n = p.filter(Boolean).length;
    prayerMarks += n;
    if (n === 5) fullDays += 1;
    if (rec && rec.f) fastDays += 1;
  });
  return { prayerMarks, fullDays, fastDays };
}

export function renderProfile(el) {
  const t = trackerStats();
  const khatma = state.khatma || { juz: [] };
  const khatmaPct = Math.round(((khatma.juz || []).length / 30) * 100);
  const verses = versesRead();
  const points = state.points || 0;
  const { cur, next } = levelFor(points);
  const progress = next ? Math.round(((points - cur.at) / (next.at - cur.at)) * 100) : 100;
  const quiz = state.quiz || { played: 0, correct: 0, wrong: 0, best: 0 };
  const accuracy = quiz.correct + quiz.wrong > 0
    ? Math.round((quiz.correct / (quiz.correct + quiz.wrong)) * 100) : 0;
  const name = state.name || '';

  const cards = [
    { icon: 'prayer', label: 'صلوات متتبَّعة', value: t.prayerMarks, sub: `${ar(t.fullDays)} يوم كامل` },
    { icon: 'moon', label: 'أيام صيام', value: t.fastDays, sub: 'من متتبع الصيام' },
    { icon: 'book-open', label: 'الختمة', value: `${ar(khatmaPct)}%`, sub: `${ar((khatma.juz || []).length)} من ٣٠ جزءاً` },
    { icon: 'book', label: 'آيات قرأتها', value: verses, sub: 'حسب آخر آية وصلت إليها في كل سورة' },
    { icon: 'trophy', label: 'ألعاب فزت بها', value: state.stats.gamesWon || 0, sub: `${ar(quiz.played)} لعبة لُعبت` },
    { icon: 'beads', label: 'تسبيحات', value: state.tasbih.total || 0, sub: `${ar(state.tasbih.count || 0)} في الجلسة الحالية` },
    { icon: 'flame', label: 'أطول سلسلة', value: state.streak.best || state.streak.count || 0, sub: `الحالية ${ar(state.streak.count || 0)} يوم` },
    { icon: 'heart', label: 'محفوظات', value: (state.bookmarks || []).length, sub: `${ar((state.cardFavs || []).length)} كرت مفضّل` },
  ];

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow"><span class="strong">ملفي</span></div>
        <button class="icon-btn" data-settings aria-label="الإعدادات">${icon('settings')}</button>
      </div>

      <section class="hero" style="margin-top:14px">
        <div class="hero-top">
          <div>
            <div class="hero-salam">${esc(name ? `أهلاً ${G.welcomeName(name)}` : G.welcome())}</div>
            <div class="hero-name">${esc(cur.name)}</div>
            <div class="hero-date">${esc(hijriDate(new Date()))}</div>
          </div>
          <span class="hero-badge">${icon('star', 'icon')} ${ar(points)} نقطة</span>
        </div>
        <div class="hero-badges">
          <span class="hero-badge flame">${icon('flame', 'icon')} ${ar(state.streak.count || 0)} يوم متواصل</span>
          <span class="hero-badge">${icon('check', 'icon')} دقة الألعاب ${ar(accuracy)}%</span>
        </div>
        <div style="margin-top:16px">
          <div class="row between tiny" style="color:rgba(244,248,245,.8);margin-bottom:6px">
            <span>${esc(cur.name)}</span>
            <span>${next ? `${ar(points)} / ${ar(next.at)}` : 'أعلى مستوى'}</span>
          </div>
          <div class="bar" style="background:rgba(255,255,255,.18)"><span style="width:${progress}%;background:#e6c988"></span></div>
          ${next ? `<p class="tiny" style="color:rgba(244,248,245,.72);margin-top:6px">باقي ${ar(Math.max(0, next.at - points))} نقطة للوصول إلى «${esc(next.name)}»</p>` : ''}
        </div>
      </section>

      <div class="grid-2" style="margin-top:14px">
        ${cards.map((c) => `<div class="card pad" style="margin:0">
          <div class="row between" style="align-items:flex-start">
            <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon(c.icon, 'icon icon-sm')}</span>
          </div>
          <div class="strong" style="font-size:22px;margin-top:8px">${ar(c.value)}</div>
          <div class="small">${esc(c.label)}</div>
          <div class="tiny muted" style="margin-top:2px">${esc(c.sub)}</div>
        </div>`).join('')}
      </div>

      <div class="section">
        <div class="section-head"><span class="section-title">${icon('sparkles', 'icon')} كيف تُحسب النقاط</span></div>
        <div class="card pad" style="margin:0">
          ${[
            ['صلاة تُعلّمها في المتتبع', '+٥'],
            ['يوم صيام تُعلّمه', '+١٠'],
            ['جزء من الختمة', '+٢٠'],
            ['لعبة تفوز بها', '+١٥'],
            ['ذكر تُكمله', '+١'],
            ['تسبيح ٣٣', '+٢'],
            ['قراءة صفحة من المصحف', '+١'],
          ].map(([label, pts]) => `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)">
            <span class="small">${esc(label)}</span>
            <span class="chip on">${esc(pts)}</span>
          </div>`).join('')}
          <p class="tiny muted" style="margin-top:10px;line-height:1.8">النقاط كلها على جهازك، لا حساب ولا سيرفر، ولا تُقارن بأحد. الغرض تشجيع الاستمرار لا المسابقة.</p>
        </div>
      </div>

      <div class="row" style="gap:8px;margin:16px 0 26px">
        <button class="btn btn-ghost grow" data-tracker>${icon('check', 'icon icon-sm')} المتتبع</button>
        <button class="btn btn-ghost grow" data-games>${icon('trophy', 'icon icon-sm')} الألعاب</button>
      </div>
    </div>`;

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-settings]').addEventListener('click', () => go('#/settings'));
  el.querySelector('[data-tracker]').addEventListener('click', () => go('#/tracker'));
  el.querySelector('[data-games]').addEventListener('click', () => go('#/games'));
}
