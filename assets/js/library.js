/* library.js — المكتبة الإسلامية: نصوص محققة المصدر والترخيص */

import { go } from './router.js';
import { esc, icon, ar, h, toast } from './ui.js';

let cache = null;

async function getLibrary() {
  if (cache) return cache;
  const res = await fetch(new URL('data/library.json', document.baseURI).href);
  cache = res.ok ? await res.json() : { entries: [] };
  return cache;
}

export async function renderLibrary(el) {
  const lib = await getLibrary();
  const entries = lib.entries || [];

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">المكتبة الإسلامية</span>
          <span class="tiny muted">${ar(entries.length)} مواد — كل واحدة بمصدرها وترخيصها</span>
        </div>
      </div>

      <div class="col" style="gap:10px;margin-top:14px">
        ${entries.map((e) => `<button class="card pad" data-id="${esc(e.id)}" style="margin:0;text-align:start">
          <div class="row" style="gap:12px;align-items:flex-start">
            <span class="sr-ic" style="background:var(--brand-soft);color:var(--brand)">${icon(e.type === 'read' ? 'book-open' : 'book', 'icon icon-sm')}</span>
            <div class="sr-body">
              <div class="sr-title">${esc(e.title)}</div>
              <div class="sr-sub">${esc(e.author || '')}</div>
              <div class="tiny muted" style="margin-top:4px">${esc(e.desc || '')}</div>
              <div class="row wrap-gap" style="gap:6px;margin-top:8px">
                <span class="chip">${e.type === 'read' ? `${ar(e.items.length)} نصاً` : 'داخل التطبيق'}</span>
                <span class="chip">${esc(e.licence.split('—')[0].trim())}</span>
              </div>
            </div>
            ${icon('chevron-left', 'icon icon-sm')}
          </div>
        </button>`).join('')}
      </div>

      <div class="card pad" style="margin-top:18px">
        <div class="row" style="gap:8px;align-items:flex-start">
          <span class="sr-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('shield', 'icon icon-sm')}</span>
          <div class="sr-body">
            <div class="sr-title">لماذا المكتبة صغيرة؟</div>
            <div class="sr-sub" style="line-height:1.8">كل نص هنا مصدره وترخيصه معلنان. النصوص الشرعية نفسها تراث عام، لكن طبعاتها المحققة الحديثة عليها حقوق ناشرين، ولذلك لا نضيف كتاباً إلا إذا كان مصدره الرقمي حرّاً صريحاً.</div>
          </div>
        </div>
      </div>
    </div>`;

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
    const entry = entries.find((x) => x.id === b.dataset.id);
    if (!entry) return;
    if (entry.type === 'link') go(entry.to);
    else openReader(entry);
  }));
}

function openReader(entry) {
  const wrap = h(`<div class="wrap fade-in" style="padding-bottom:40px">
    <div class="reader-bar">
      <button class="icon-btn" data-back>${icon('chevron-right')}</button>
      <div class="grow col" style="gap:0">
        <span class="strong">${esc(entry.title)}</span>
        <span class="tiny muted">${esc(entry.author || '')}</span>
      </div>
    </div>

    <div class="card pad" style="margin-top:14px">
      <div class="small" style="line-height:1.8">${esc(entry.desc || '')}</div>
      <div class="row wrap-gap" style="gap:6px;margin-top:10px">
        <span class="chip on">${icon('shield', 'icon icon-sm')} ${esc(entry.licence)}</span>
      </div>
      <div class="tiny muted" style="margin-top:8px">المصدر: <a href="${esc(entry.source)}" target="_blank" rel="noopener" style="color:var(--brand)">${esc(entry.sourceLabel || entry.source)}</a></div>
    </div>

    <div class="col" style="gap:12px;margin-top:16px">
      ${(entry.items || []).map((it) => `<article class="card pad" style="margin:0">
        <div class="row between" style="margin-bottom:8px">
          <span class="chip on">${ar(it.n)}</span>
          <button class="icon-btn" data-copy="${it.n}" aria-label="نسخ">${icon('copy', 'icon icon-sm')}</button>
        </div>
        <p class="lib-text" style="margin:0">${esc(it.text)}</p>
      </article>`).join('')}
    </div>

    <p class="tiny muted center" style="margin-top:20px;line-height:1.8">${esc(entry.licence)}${entry.licenceUrl ? ` — <a href="${esc(entry.licenceUrl)}" target="_blank" rel="noopener" style="color:var(--brand)">نص الترخيص</a>` : ''}</p>
  </div>`);

  const view = document.getElementById('view');
  view.innerHTML = '';
  view.appendChild(wrap);
  wrap.querySelector('[data-back]').addEventListener('click', () => {
    view.innerHTML = '';
    renderLibrary(view);
  });
  wrap.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const it = (entry.items || []).find((x) => String(x.n) === b.dataset.copy);
    if (!it) return;
    try {
      await navigator.clipboard.writeText(it.text);
      toast('تم نسخ النص');
    } catch {
      toast('تعذر النسخ');
    }
  }));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}
