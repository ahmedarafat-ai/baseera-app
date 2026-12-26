/* library.js — المكتبة الإسلامية: نصوص محققة المصدر، والكتب الكبيرة تُنزَّل عند أول فتح */

import { go } from './router.js';
import { esc, icon, ar, toast, h, sheet } from './ui.js';
import { state, save } from './store.js';

const ROOT = new URL('../../', import.meta.url);
const CACHE = 'baseera-library-v1';
const PAGE = 40;

let catalog = null;

export async function getCatalog() {
  if (catalog) return catalog;
  const res = await fetch(new URL('data/library/index.json', ROOT));
  catalog = res.ok ? await res.json() : { entries: [] };
  return catalog;
}

/* ---------- تنزيل وحفظ الكتب الكبيرة ---------- */
async function cacheGet(key) {
  try {
    const c = await caches.open(CACHE);
    const hit = await c.match(key);
    if (!hit) return null;
    return await hit.json();
  } catch { return null; }
}

async function cachePut(key, data) {
  try {
    const c = await caches.open(CACHE);
    await c.put(key, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* المساحة ممتلئة أو غير مدعومة */ }
}

export async function isCached(entry) {
  if (entry.file) return true;
  return !!(await cacheGet(entry.remote));
}

export async function loadBook(entry, onProgress) {
  if (entry.file) {
    const res = await fetch(new URL(entry.file, ROOT));
    return res.ok ? await res.json() : { items: [] };
  }
  const cached = await cacheGet(entry.remote);
  if (cached) return cached;
  onProgress && onProgress('جارٍ التنزيل…');
  const res = await fetch(entry.remote);
  if (!res.ok) throw new Error('تعذر تنزيل الكتاب — تأكد من الإنترنت');
  const raw = await res.json();
  const items = (raw.hadiths || []).map((x) => ({ n: x.hadithnumber, text: (x.text || '').trim() })).filter((x) => x.text);
  const data = { id: entry.id, title: entry.title, items };
  await cachePut(entry.remote, data);
  return data;
}

/* ---------- الشاشة ---------- */
export async function renderLibrary(el) {
  const cat = await getCatalog();
  const entries = cat.entries || [];

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">المكتبة الإسلامية</span>
          <span class="tiny muted">${ar(entries.filter((e) => e.type === 'read').length)} كتب • ${ar(entries.reduce((n, e) => n + (e.count || 0), 0))} نصاً</span>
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
                <span class="chip">${e.type === 'read' ? `${ar(e.count)} حديثاً` : 'داخل التطبيق'}</span>
                <span class="chip" data-cached="${esc(e.id)}">${e.remote ? 'يُنزَّل عند الفتح' : 'جاهز أوفلاين'}</span>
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
            <div class="sr-title">المصدر والترخيص</div>
            <div class="sr-sub" style="line-height:1.9">نصوص الكتب التراثية ملك عام — مؤلفوها ماتوا من قرون. المصدر الرقمي لكل كتاب مكتوب في صفحته، وكلها من مستودع <b>hadith-api</b> على GitHub بترخيص <b>Unlicense</b> (إهداء للملكية العامة). الكتب الكبيرة تُنزَّل عند أول فتح مرة واحدة وتُحفظ على جهازك للقراءة بدون إنترنت.</div>
          </div>
        </div>
      </div>
    </div>`;

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));
  el.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
    const entry = entries.find((x) => x.id === b.dataset.id);
    if (!entry) return;
    if (entry.type === 'link') go(entry.to);
    else openBook(entry);
  }));

  // حالة الحفظ على الجهاز
  entries.filter((e) => e.remote).forEach(async (e) => {
    if (await isCached(e)) {
      const chip = el.querySelector(`[data-cached="${e.id}"]`);
      if (chip) { chip.textContent = 'محفوظ على جهازك'; chip.classList.add('on'); }
    }
  });
}

/* ---------- قارئ الكتاب ---------- */
async function openBook(entry) {
  const view = document.getElementById('view');
  view.innerHTML = `<div class="wrap"><div class="empty"><p>جارٍ فتح ${esc(entry.title)}…</p></div></div>`;
  let book;
  try {
    book = await loadBook(entry, (msg) => {
      view.innerHTML = `<div class="wrap"><div class="empty"><p>${esc(msg)}</p><p class="tiny">${esc(entry.title)} — ${ar(entry.count)} حديثاً، مرة واحدة فقط</p></div></div>`;
    });
  } catch (e) {
    view.innerHTML = `<div class="wrap"><div class="empty">${icon('info', 'icon')}
      <p>${esc(e.message)}</p>
      <button class="btn btn-ghost btn-sm" data-back>رجوع</button></div></div>`;
    view.querySelector('[data-back]').addEventListener('click', () => { view.innerHTML = ''; renderLibrary(view); });
    return;
  }

  const items = book.items || [];
  const last = (state.library && state.library[entry.id]) || null;
  let shown = 0;
  let filter = '';

  view.innerHTML = `<div class="wrap fade-in">
    <div class="reader-bar">
      <button class="icon-btn" data-back>${icon('chevron-right')}</button>
      <div class="grow col" style="gap:0">
        <span class="strong">${esc(entry.title)}</span>
        <span class="tiny muted">${ar(items.length)} حديثاً • ${esc(entry.author || '')}</span>
      </div>
    </div>

    <div class="row" style="gap:8px;margin-top:12px">
      <div class="search-box grow"><svg class="icon"><use href="#i-search"/></svg>
        <input class="input" data-q placeholder="ابحث داخل الكتاب…"></div>
      ${last ? `<button class="btn btn-ghost btn-sm" data-continue>متابعة</button>` : ''}
    </div>

    <div class="col" style="gap:10px;margin-top:12px" data-list></div>
    <button class="btn btn-ghost btn-block" style="margin:14px 0" data-more>عرض المزيد</button>

    <div class="card pad" style="margin:16px 0 30px">
      <div class="tiny muted" style="line-height:1.9">
        المصدر: <a href="${esc(entry.source)}" target="_blank" rel="noopener" style="color:var(--brand)">${esc(entry.sourceLabel || entry.source)}</a> —
        الترخيص: ${esc(entry.licence)}${entry.licenceUrl ? ` (<a href="${esc(entry.licenceUrl)}" target="_blank" rel="noopener" style="color:var(--brand)">النص</a>)` : ''}
      </div>
    </div>
  </div>`;

  const list = view.querySelector('[data-list]');
  const moreBtn = view.querySelector('[data-more]');
  const qEl = view.querySelector('[data-q]');

  function source() {
    if (!filter) return items;
    const q = filter;
    return items.filter((it) => it.text.includes(q));
  }

  function card(it) {
    return `<article class="card pad" style="margin:0" data-n="${esc(it.n)}">
      <div class="row between" style="margin-bottom:6px">
        <span class="chip on">${ar(it.n)}</span>
        <button class="icon-btn" data-copy="${esc(it.n)}" aria-label="نسخ">${icon('copy', 'icon icon-sm')}</button>
      </div>
      <p class="lib-text" style="margin:0">${esc(it.text)}</p>
    </article>`;
  }

  function render(reset = false) {
    const src = source();
    if (reset) { list.innerHTML = ''; shown = 0; }
    const next = src.slice(shown, shown + PAGE);
    list.insertAdjacentHTML('beforeend', next.map(card).join(''));
    shown += next.length;
    moreBtn.style.display = shown < src.length ? '' : 'none';
    if (reset && !src.length) {
      list.innerHTML = '<p class="small muted center" style="padding:20px">مفيش نتيجة للبحث ده</p>';
      moreBtn.style.display = 'none';
    }
    list.querySelectorAll('[data-copy]').forEach((b) => {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', async () => {
        const it = items.find((x) => String(x.n) === b.dataset.copy);
        if (!it) return;
        try { await navigator.clipboard.writeText(it.text); toast('تم نسخ الحديث'); }
        catch { toast('تعذر النسخ'); }
      });
    });
  }

  render(true);

  moreBtn.addEventListener('click', () => render(false));

  let timer = null;
  qEl.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { filter = qEl.value.trim(); render(true); }, 300);
  });

  view.querySelector('[data-continue]')?.addEventListener('click', () => {
    const idx = items.findIndex((x) => String(x.n) === String(last.n));
    if (idx >= 0) {
      filter = '';
      qEl.value = '';
      render(true);
      const target = Math.ceil((idx + 1) / PAGE) * PAGE;
      while (shown < target && shown < items.length) render(false);
      const node = list.querySelector(`[data-n="${last.n}"]`);
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  view.querySelector('[data-back]').addEventListener('click', () => {
    view.innerHTML = '';
    renderLibrary(view);
  });

  // حفظ آخر موضع
  view.addEventListener('scroll', () => {}, { passive: true });
  const savePos = () => {
    const firstVisible = list.querySelector('[data-n]');
    if (!firstVisible) return;
    state.library = state.library || {};
    state.library[entry.id] = { n: firstVisible.dataset.n, at: Date.now() };
    save();
  };
  view.querySelectorAll('[data-n]').forEach((n) => n.addEventListener('click', () => {
    state.library = state.library || {};
    state.library[entry.id] = { n: n.dataset.n, at: Date.now() };
    save();
    toast(`تم حفظ موضعك عند الحديث ${ar(n.dataset.n)}`);
  }));
  window.addEventListener('beforeunload', savePos, { once: true });
}
