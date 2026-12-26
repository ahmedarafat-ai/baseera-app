/* names.js — أسماء الله الحسنى التسعة والتسعون */

import { state, save } from './store.js';
import { go } from './router.js';
import { esc, icon, ar, toast, h, copy } from './ui.js';

const ROOT = new URL('../../', import.meta.url);
let data = null;

async function load() {
  if (!data) data = await fetch(new URL('data/names.json', ROOT)).then((r) => r.json());
  return data;
}

export async function renderNames(el) {
  const d = await load();
  const favs = state.namesFav || [];
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">أسماء الله الحسنى</span>
          <span class="tiny muted">${ar(d.names.length)} اسماً — رواية الترمذي</span>
        </div>
        <button class="icon-btn" data-info>${icon('info')}</button>
      </div>

      <div class="search-box" style="margin-top:12px">
        <svg class="icon"><use href="#i-search"/></svg>
        <input class="input" data-q placeholder="ابحث عن اسم أو معنى…">
      </div>

      <div data-list style="margin-top:12px"></div>

      <p class="tiny muted" style="margin:18px 4px;line-height:1.8">${esc(d.source)}</p>
    </div>`;

  const listEl = el.querySelector('[data-list]');

  function draw(filter = '') {
    const f = filter.trim();
    const items = d.names.filter((n) => !f || n.name.includes(f) || n.meaning.includes(f));
    if (!items.length) {
      listEl.innerHTML = '<div class="empty">لا يوجد اسم بهذا البحث</div>';
      return;
    }
    listEl.innerHTML = items.map((n) => `
      <div class="card pad" style="margin-bottom:10px" data-id="${n.id}">
        <div class="row between" style="gap:10px">
          <div class="col" style="gap:2px">
            <span style="font-family:var(--font-quran);font-size:24px;font-weight:700">${esc(n.name)}</span>
            <span class="small muted">${esc(n.meaning)}</span>
          </div>
          <div class="row" style="gap:2px">
            <button class="icon-btn" data-fav="${n.id}" title="حفظ">${icon('bookmark', 'icon icon-sm')}</button>
            <button class="icon-btn" data-copy="${n.id}" title="نسخ">${icon('copy', 'icon icon-sm')}</button>
          </div>
        </div>
      </div>`).join('');

    listEl.querySelectorAll('[data-fav]').forEach((b) => {
      const id = Number(b.dataset.fav);
      if (favs.includes(id)) b.style.color = 'var(--gold)';
      b.addEventListener('click', () => {
        const i = favs.indexOf(id);
        if (i >= 0) favs.splice(i, 1);
        else favs.push(id);
        state.namesFav = favs;
        save();
        b.style.color = favs.includes(id) ? 'var(--gold)' : '';
        toast(favs.includes(id) ? 'أُضيف إلى المحفوظات' : 'أُزيل');
      });
    });
    listEl.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async () => {
        const n = d.names.find((x) => x.id === Number(b.dataset.copy));
        const ok = await copy(`${n.name}\n${n.meaning}`);
        toast(ok ? 'تم النسخ' : 'تعذر النسخ');
      });
    });
  }

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-q]').addEventListener('input', (e) => draw(e.target.value));
  el.querySelector('[data-info]').addEventListener('click', () => {
    toast(d.note, 6000);
  });
  draw();
}
