/* gallery.js — معرض الخلفيات الإسلامية (مرسومة داخل التطبيق) */

import { go } from './router.js';
import { esc, icon, ar, toast, h, download } from './ui.js';
import { drawBackground, BACKGROUNDS, W, H } from './studio-scene.js';
import { CURATED, openCuratedCard, drawCard, getPhotos } from './cards.js';
import { state } from './store.js';

const LICENCE = 'كل الخلفيات مرسومة برمجياً داخل التطبيق (Canvas) ولا تستخدم أي صورة من أي مصدر خارجي — حرة الاستخدام والتعديل بلا قيود ولا نسبة.';

export async function renderGallery(el) {
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">خلفيات إسلامية</span>
          <span class="tiny muted">${ar(BACKGROUNDS.length)} خلفية بدقة ١٠٨٠×١٩٢٠</span>
        </div>
      </div>

      <div class="row" style="gap:8px;margin-top:14px">
        <button class="btn btn-primary grow" data-make>${icon('sparkles', 'icon icon-sm')} اصنع كرتك</button>
        <button class="btn btn-ghost" data-cards>${icon('image', 'icon icon-sm')} حالة واتساب</button>
      </div>

      <div class="section" style="margin-top:18px">
        <div class="section-head"><span class="section-title">${icon('heart', 'icon')} كروت جاهزة</span></div>
        <div class="card-grid" data-cards-grid></div>
      </div>

      <div class="section">
        <div class="section-head"><span class="section-title">${icon('image', 'icon')} صور فوتوغرافية</span></div>
        <div class="photo-grid" data-photos></div>
        <p class="tiny muted" style="margin-top:8px;line-height:1.8">صور من ويكيميديا كومنز بترخيص حر — اسم المصور والرخصة مكتوبان في صفحة كل صورة.</p>
      </div>

      <div class="section">
        <div class="section-head"><span class="section-title">${icon('image', 'icon')} خلفيات مرسومة</span></div>
        <div class="bg-grid" data-grid style="grid-template-columns:repeat(3,1fr)"></div>
      </div>

      <div class="card pad" style="margin-top:16px">
        <div class="row" style="gap:8px;align-items:flex-start">
          <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon('shield', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">الترخيص والمصدر</div>
            <div class="sr-sub" style="line-height:1.8">${esc(LICENCE)}</div>
          </div>
        </div>
      </div>
    </div>`;

  const grid = el.querySelector('[data-grid]');
  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelector('[data-make]').addEventListener('click', () => go('#/cards'));
  el.querySelector('[data-cards]').addEventListener('click', () => go('#/cards'));

  // الصور الفوتوغرافية
  const photosGrid = el.querySelector('[data-photos]');
  getPhotos().then((photos) => {
    if (!photos.length) { photosGrid.innerHTML = ''; return; }
    photos.forEach((ph) => {
      const b = document.createElement('button');
      b.className = 'photo-thumb';
      const im = document.createElement('img');
      im.loading = 'lazy';
      im.src = new URL(ph.file, document.baseURI).href;
      im.alt = ph.name;
      const cap = document.createElement('span');
      cap.className = 'photo-cap';
      cap.textContent = ph.name;
      b.append(im, cap);
      b.addEventListener('click', () => openPhoto(ph));
      photosGrid.appendChild(b);
    });
  });

  function openPhoto(ph) {
    const back = h(`<div class="sheet-backdrop" style="align-items:center">
      <div class="sheet" style="max-width:430px">
        <div class="row between" style="margin-bottom:10px">
          <span class="strong">${esc(ph.name)}</span>
          <button class="icon-btn" data-close>${icon('x', 'icon icon-sm')}</button>
        </div>
        <div style="border-radius:18px;overflow:hidden;background:#000">
          <img src="${esc(new URL(ph.file, document.baseURI).href)}" alt="${esc(ph.name)}" style="width:100%;display:block">
        </div>
        <div class="card pad" style="margin:12px 0 0;box-shadow:none">
          <div class="small"><b>المصور:</b> ${esc(ph.author)}</div>
          <div class="small" style="margin-top:4px"><b>الرخصة:</b> ${esc(ph.licence)}${ph.licenceUrl ? ` — <a href="${esc(ph.licenceUrl)}" target="_blank" rel="noopener" style="color:var(--brand)">نص الرخصة</a>` : ''}</div>
          <div class="tiny muted" style="margin-top:6px">المصدر: <a href="${esc(ph.source)}" target="_blank" rel="noopener" style="color:var(--brand)">صفحة الصورة على ويكيميديا كومنز</a></div>
        </div>
        <div class="row" style="gap:8px;margin-top:12px">
          <button class="btn btn-primary grow" data-use>${icon('sparkles', 'icon icon-sm')} استخدمها في كرت</button>
          <a class="btn btn-ghost" href="${esc(new URL(ph.file, document.baseURI).href)}" download="${esc(ph.id)}.jpg">${icon('download', 'icon icon-sm')}</a>
        </div>
      </div></div>`);
    document.body.appendChild(back);
    requestAnimationFrame(() => back.classList.add('open'));
    const close = () => { back.classList.remove('open'); setTimeout(() => back.remove(), 240); };
    back.addEventListener('click', (e) => {
      if (e.target === back || e.target.closest('[data-close]')) close();
    });
    back.querySelector('[data-use]').addEventListener('click', () => {
      close();
      go('#/cards');
      setTimeout(() => { document.querySelector(`.bg-mini[data-bg="photo:${ph.id}"]`)?.click(); }, 500);
    });
  }

  // الكروت الجاهزة
  const cardsGrid = el.querySelector('[data-cards-grid]');
  CURATED.forEach((card) => {
    const item = document.createElement('button');
    item.className = 'card-thumb';
    const c = document.createElement('canvas');
    c.width = 132; c.height = 234;
    const cx = c.getContext('2d');
    cx.scale(132 / W, 234 / H);
    drawCard(cx, card);
    item.appendChild(c);
    if ((state.cardFavs || []).includes(card.id)) {
      const heart = document.createElement('span');
      heart.className = 'card-fav';
      heart.innerHTML = '<svg class="icon icon-sm"><use href="#i-heart"/></svg>';
      item.appendChild(heart);
    }
    item.addEventListener('click', () => openCuratedCard(card));
    cardsGrid.appendChild(item);
  });

  // نرسم كل خلفية مرة واحدة على canvas مصغّر
  BACKGROUNDS.forEach((bg) => {
    const wrapEl = document.createElement('div');
    wrapEl.className = 'bg-thumb';
    const c = document.createElement('canvas');
    c.width = 216;
    c.height = 384;
    const cx = c.getContext('2d');
    cx.save();
    cx.scale(216 / W, 384 / H);
    drawBackground(cx, bg.id, 0.8, null);
    cx.restore();
    wrapEl.appendChild(c);
    const label = document.createElement('span');
    label.className = 'bg-label';
    label.textContent = bg.name;
    wrapEl.appendChild(label);
    wrapEl.addEventListener('click', () => openPreview(bg));
    grid.appendChild(wrapEl);
  });

  function openPreview(bg) {
    const back = h(`<div class="sheet-backdrop" style="align-items:center">
      <div class="sheet" style="max-width:430px">
        <div class="row between" style="margin-bottom:10px">
          <span class="strong">${esc(bg.name)}</span>
          <button class="icon-btn" data-close>${icon('x', 'icon icon-sm')}</button>
        </div>
        <div style="border-radius:18px;overflow:hidden;background:#000">
          <canvas data-big width="${W}" height="${H}" style="width:100%;height:auto;display:block"></canvas>
        </div>
        <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
          <button class="btn btn-primary grow" data-dl>${icon('download', 'icon icon-sm')} تنزيل PNG</button>
          <button class="btn btn-ghost" data-studio>${icon('film', 'icon icon-sm')} في الاستوديو</button>
        </div>
        <p class="tiny muted" style="margin-top:10px;line-height:1.7">${esc(LICENCE)}</p>
      </div></div>`);
    document.body.appendChild(back);
    requestAnimationFrame(() => back.classList.add('open'));

    const big = back.querySelector('[data-big]');
    const ctx = big.getContext('2d');
    drawBackground(ctx, bg.id, 1.2, null);

    const close = () => {
      back.classList.remove('open');
      setTimeout(() => back.remove(), 240);
    };
    back.addEventListener('click', (e) => {
      if (e.target === back || e.target.closest('[data-close]')) close();
    });
    back.querySelector('[data-dl]').addEventListener('click', () => {
      big.toBlob((blob) => {
        download(blob, `baseera-bg-${bg.id}.png`);
        toast('تم تنزيل الخلفية');
      }, 'image/png');
    });
    back.querySelector('[data-studio]').addEventListener('click', () => {
      close();
      go(`#/studio?bg=${bg.id}`);
    });
  }
}
