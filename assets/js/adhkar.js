/* adhkar.js — الأذكار والأدعية مع عدّاد لكل ذكر */

import { state, bumpAdhkar, resetAdhkarCategory, touchStreak, addPoints } from './store.js';
import { go } from './router.js';
import { esc, icon, ar, toast, copy, buzz } from './ui.js';
import { t } from './gender.js';

const ROOT = new URL('../../', import.meta.url);
let data = null;

const ICONS = {
  sunrise: 'sunrise', sunset: 'sunset', moon: 'moon', prayer: 'prayer',
  heart: 'heart', repent: 'refresh', quran: 'book-open', travel: 'compass',
  mosque: 'mosque', heal: 'shield',
};

export async function loadAdhkar() {
  if (!data) data = await fetch(new URL('data/adhkar.json', ROOT)).then((r) => r.json());
  return data;
}

function catProgress(cat) {
  const done = cat.items.filter((it) => (state.adhkar[cat.id]?.[it.id] || 0) >= it.repeat).length;
  return { done, total: cat.items.length };
}

export async function renderAdhkarList(el) {
  const d = await loadAdhkar();
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="page-head">
        <h1 class="page-title">الأذكار والأدعية</h1>
        <p class="page-sub">أذكار الصباح والمساء والنوم والصلاة والهمّ — مع عدّاد لكل ذكر</p>
      </div>
      <div class="col" style="gap:10px;margin-top:6px">
        ${d.categories.map((c) => {
          const p = catProgress(c);
          return `<button class="cat-card" data-cat="${c.id}">
            <span class="cat-ic">${icon(ICONS[c.icon] || 'heart', 'icon icon-lg')}</span>
            <span class="grow col" style="gap:1px">
              <span class="strong" style="font-size:14.5px">${esc(c.title)}</span>
              <span class="small muted">${esc(c.note || '')}</span>
            </span>
            <span class="pill ${p.done === p.total ? 'ok' : ''}">${ar(p.done)}/${ar(p.total)}</span>
          </button>`;
        }).join('')}
      </div>
      <p class="tiny muted" style="margin:18px 4px;line-height:1.8">
        تُحفظ علامات الإنجاز على جهازك فقط. الأذكار مأخوذة من السنة الصحيحة،
        ويرجى مراجعة الأحاديث في مصادرها عند الحاجة.
      </p>
    </div>`;
  el.querySelectorAll('[data-cat]').forEach((b) => {
    b.addEventListener('click', () => go(`#/adhkar/${b.dataset.cat}`));
  });
}

export async function renderAdhkarCategory(el, catId) {
  const d = await loadAdhkar();
  const cat = d.categories.find((c) => c.id === catId);
  if (!cat) return renderAdhkarList(el);
  touchStreak();

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow">
          <div class="strong">${esc(cat.title)}</div>
          <div class="small muted">${esc(cat.note || '')}</div>
        </div>
        <button class="icon-btn" data-reset title="تصفير العدّادات">${icon('refresh')}</button>
      </div>
      <div data-items style="margin-top:14px"></div>
    </div>`;

  const box = el.querySelector('[data-items]');

  function draw() {
    box.innerHTML = '';
    cat.items.forEach((it) => {
      const count = state.adhkar[cat.id]?.[it.id] || 0;
      const done = count >= it.repeat;
      const card = document.createElement('div');
      card.className = `dhikr ${done ? 'done' : ''}`;
      card.innerHTML = `
        <p class="d-text">${esc(it.text)}</p>
        ${it.note ? `<p class="d-note">${esc(it.note)}</p>` : ''}
        <div class="d-foot">
          <button class="counter-btn ${done ? 'done' : ''}" data-count>
            ${done ? `${icon('check', 'icon icon-sm')} تم` : `${icon('plus', 'icon icon-sm')} ${ar(count)}/${ar(it.repeat)}`}
          </button>
          <span class="small muted grow">${it.repeat > 1 ? `تُقال ${ar(it.repeat)} مرات` : 'تُقال مرة واحدة'}</span>
          <button class="icon-btn" data-copy title="نسخ">${icon('copy', 'icon icon-sm')}</button>
        </div>`;
      const btn = card.querySelector('[data-count]');
      btn.addEventListener('click', () => {
        const next = bumpAdhkar(cat.id, it.id, it.repeat);
        buzz(next === it.repeat ? 24 : 8);
        if (next === it.repeat) addPoints(2);
        if (next === it.repeat) toast('تم الذكر ✅');
        draw();
      });
      card.querySelector('[data-copy]').addEventListener('click', async () => {
        const ok = await copy(it.text);
        toast(ok ? 'تم نسخ الذكر' : 'تعذر النسخ');
      });
      box.appendChild(card);
    });
    const p = catProgress(cat);
    if (p.done === p.total) {
      const doneCard = document.createElement('div');
      doneCard.className = 'card pad center';
      doneCard.style.borderColor = 'var(--ok)';
      doneCard.innerHTML = `<div style="font-size:34px">🌿</div>
        <p class="strong" style="margin-top:4px">أتممت ${esc(cat.title)}</p>
        <p class="small muted">تقبّل الله منك</p>`;
      box.appendChild(doneCard);
    }
  }

  el.querySelector('[data-back]').addEventListener('click', () => go('#/adhkar'));
  el.querySelector('[data-reset]').addEventListener('click', () => {
    resetAdhkarCategory(cat.id, cat.items);
    draw();
    toast('تم تصفير عدّادات هذا القسم');
  });
  draw();
}

/** بحث في الأذكار (يستخدمه المساعد) */
export async function searchAdhkar(query) {
  const d = await loadAdhkar();
  const q = query.trim();
  if (!q) return [];
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  const hits = [];
  for (const cat of d.categories) {
    for (const it of cat.items) {
      let score = 0;
      for (const w of words) if (it.text.includes(w) || (it.note || '').includes(w)) score += 1;
      if (it.text.includes(q)) score += 2;
      if (score > 0) hits.push({ cat: cat.title, text: it.text, note: it.note, score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 4);
}
