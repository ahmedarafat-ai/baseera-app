/* reader.js — فهرس السور وقارئ المصحف والبحث */

import { state, setLastRead, toggleBookmark, isBookmarked, setSetting, addPoints, touchStreak } from './store.js';
import { getIndex, getSurah, searchQuran, audioUrl, audioUrlSync, altAudioUrl, getReciters, reciterName, preloadAudioMeta } from './quran.js';
import { go } from './router.js';
import { esc, icon, ar, toast, copy, h, sheet, buzz } from './ui.js';
import { t } from './gender.js';

const audio = () => document.getElementById('audio');

/* ====================== فهرس السور ====================== */
export async function renderQuranList(el) {
  const idx = await getIndex();
  const lr = state.lastRead;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="page-head row between" style="align-items:flex-end">
        <div>
          <h1 class="page-title">المصحف الشريف</h1>
          <p class="page-sub">١١٤ سورة بالرسم العثماني والتفسير الميسر</p>
        </div>
        <button class="btn btn-ghost btn-sm" data-continue>${icon('play', 'icon icon-sm')} متابعة</button>
      </div>

      <button class="continue-card" data-continue style="width:100%;text-align:start;margin-top:10px">
        <span class="cc-ring" style="--p:${Math.max(6, Math.round(((lr.surah - 1) / 114) * 100))}%"><span>${ar(lr.surah)}</span></span>
        <span class="grow col" style="gap:0">
          <span class="small muted">آخر ما قرأت</span>
          <span class="strong" data-last-name>…</span>
          <span class="small muted">الآية ${ar(lr.ayah)}</span>
        </span>
        ${icon('chevron-left', 'icon')}
      </button>

      <div class="search-box" style="margin-top:14px">
        <svg class="icon"><use href="#i-search"/></svg>
        <input class="input" data-filter placeholder="ابحث باسم السورة أو برقمها…" inputmode="search">
      </div>

      <div class="surah-grid" data-list></div>
      <p class="tiny muted center" style="margin:20px 0">النص العثماني والتفسير الميسر من alquran.cloud — التلاوات من everyayah.com</p>
    </div>`;

  const listEl = el.querySelector('[data-list]');
  const meta = idx.find((s) => s.n === lr.surah);
  el.querySelector('[data-last-name]').textContent = meta ? `سورة ${meta.name}` : 'سورة الفاتحة';

  function draw(filter = '') {
    const f = filter.trim();
    const items = idx.filter((s) => !f || s.name.includes(f) || String(s.n) === f || s.en.toLowerCase().includes(f.toLowerCase()));
    listEl.innerHTML = items.map((s) => `
      <button class="surah-item" data-s="${s.n}">
        <span class="s-num">${ar(s.n)}</span>
        <span class="grow col" style="gap:0;min-width:0">
          <span class="s-name ellipsis">${esc(s.name)}</span>
          <span class="s-meta">${s.type} • ${ar(s.count)} آية</span>
        </span>
      </button>`).join('') || '<div class="empty" style="grid-column:1/-1">لا توجد سورة بهذا الاسم</div>';
    listEl.querySelectorAll('[data-s]').forEach((b) => {
      b.addEventListener('click', () => go(`#/surah/${b.dataset.s}`));
    });
  }

  el.querySelector('[data-filter]').addEventListener('input', (e) => draw(e.target.value));
  el.querySelectorAll('[data-continue]').forEach((b) => {
    b.addEventListener('click', () => go(`#/surah/${lr.surah}/${lr.ayah}`));
  });
  draw();
}

/* ====================== القارئ ====================== */
let playQueue = [];
let playing = false;

export async function renderReader(el, surahNum, targetAyah) {
  surahNum = Number(surahNum) || 1;
  const surah = await getSurah(surahNum);
  const idx = await getIndex();
  const prev = surahNum > 1 ? idx[surahNum - 2] : null;
  const next = surahNum < 114 ? idx[surahNum] : null;
  touchStreak();

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0;min-width:0">
          <span class="strong ellipsis">سورة ${esc(surah.name)}</span>
          <span class="tiny muted">${surah.type} • ${ar(surah.ayahs.length)} آية</span>
        </div>
        <button class="icon-btn" data-search>${icon('search')}</button>
        <button class="icon-btn" data-options>${icon('settings')}</button>
        <button class="icon-btn" data-playall title="تلاوة السورة (${(state.settings.repeat || 1) > 1 ? 'تكرار ×' + state.settings.repeat : 'مرة واحدة'})">${icon('play')}</button>
      </div>

      ${surah.basmala ? '<div class="basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>' : ''}
      <div data-ayahs style="margin-top:8px"></div>

      <div class="row between" style="margin:18px 0 8px">
        <button class="btn btn-ghost btn-sm" data-prev ${prev ? '' : 'disabled'}>${icon('chevron-right', 'icon icon-sm')} ${prev ? esc(prev.name) : 'السابقة'}</button>
        <button class="btn btn-ghost btn-sm" data-next ${next ? '' : 'disabled'}>${next ? esc(next.name) : 'التالية'} ${icon('chevron-left', 'icon icon-sm')}</button>
      </div>
    </div>`;

  const box = el.querySelector('[data-ayahs]');
  const showTaf = state.settings.tafsirOn;

  function draw() {
    box.innerHTML = surah.ayahs.map((a) => {
      const marked = isBookmarked(surahNum, a.n);
      const isTarget = Number(targetAyah) === a.n;
      return `<div class="ayah ${isTarget ? 'highlight' : ''}" id="ayah-${a.n}" data-a="${a.n}">
        <div class="a-top">
          <span class="a-badge">${ar(a.n)}</span>
          <div class="a-actions">
            <button data-play="${a.n}" title="استماع">${icon('play', 'icon icon-sm')}</button>
            <button data-bookmark="${a.n}" class="${marked ? 'on' : ''}" title="حفظ">${icon('bookmark', 'icon icon-sm')}</button>
            <button data-copy="${a.n}" title="نسخ">${icon('copy', 'icon icon-sm')}</button>
            <button data-share="${a.n}" title="مشاركة">${icon('share', 'icon icon-sm')}</button>
            <button data-taf="${a.n}" title="التفسير">${icon('book', 'icon icon-sm')}</button>
          </div>
        </div>
        <p class="a-text">${esc(a.t)}<span class="a-end">${ar(a.n)}</span></p>
        <div class="a-taf ${showTaf || isTarget ? '' : 'hidden'}" data-tafbox="${a.n}">
          <b>التفسير الميسر:</b> ${esc(a.f)}
        </div>
      </div>`;
    }).join('');
    bind();
    if (targetAyah && Number(targetAyah) > 1) {
      setTimeout(() => {
        const node = document.getElementById(`ayah-${targetAyah}`);
        if (!node) return;
        const top = node.getBoundingClientRect().top + window.scrollY - 130;
        window.scrollTo({ top });
      }, 220);
    }
  }

  function bind() {
    box.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => playAyah(Number(b.dataset.play))));
    box.querySelectorAll('[data-bookmark]').forEach((b) => b.addEventListener('click', () => {
      const on = toggleBookmark(surahNum, Number(b.dataset.bookmark));
      b.classList.toggle('on', on);
      toast(on ? 'أُضيفت إلى المحفوظات' : 'أُزيلت من المحفوظات');
      buzz(10);
    }));
    box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      const a = surah.ayahs.find((x) => x.n === Number(b.dataset.copy));
      const ok = await copy(`﴿ ${a.t} ﴾\n[سورة ${surah.name}: ${a.n}]`);
      toast(ok ? 'تم النسخ' : 'تعذر النسخ');
    }));
    box.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', async () => {
      const a = surah.ayahs.find((x) => x.n === Number(b.dataset.share));
      const text = `﴿ ${a.t} ﴾\n[سورة ${surah.name}: ${a.n}]`;
      if (navigator.share) {
        try { await navigator.share({ title: `سورة ${surah.name}`, text }); } catch { /* أُلغي */ }
      } else {
        const ok = await copy(text);
        toast(ok ? 'تم النسخ للمشاركة' : 'تعذر النسخ');
      }
    }));
    box.querySelectorAll('[data-taf]').forEach((b) => b.addEventListener('click', () => {
      const n = b.dataset.taf;
      const t = box.querySelector(`[data-tafbox="${n}"]`);
      if (t) t.classList.toggle('hidden');
    }));
    box.querySelectorAll('.ayah').forEach((node) => {
      node.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const n = Number(node.dataset.a);
        setLastRead(surahNum, n);
        node.querySelector('.a-badge').textContent = `${ar(n)} •`;
      });
    });
  }

  function playAyah(n) {
    // بناء الرابط متزامناً حتى يبقى داخل نقرة المستخدم (سياسة التشغيل التلقائي)
    const url = audioUrlSync(state.settings.reciter, surahNum, n);
    const a = audio();
    a.onerror = () => {
      const alt = altAudioUrl(state.settings.reciter, surahNum, n);
      if (alt && a.src !== alt) {
        a.src = alt;
        a.play().catch(() => toast('تعذر تشغيل التلاوة'));
      } else {
        toast('تعذر تشغيل التلاوة — جرّب قارئاً آخر');
      }
    };
    a.src = url;
    const p = a.play();
    if (p && p.catch) p.catch(() => toast('تعذر تشغيل التلاوة — اضغط مرة أخرى'));
    playing = true;
    playQueue = [];
    toast(`تلاوة: ${reciterName(state.settings.reciter)} — الآية ${ar(n)}`);
    setLastRead(surahNum, n);
  }

  function playAll() {
    const times = Math.max(1, Number(state.settings.repeat) || 1);
    playQueue = [];
    for (let i = 0; i < times; i++) playQueue.push(...surah.ayahs.map((a) => a.n));
    toast(times > 1 ? `تلاوة السورة ${times} مرات` : 'تلاوة السورة');
    playNext();
  }

  function playNext() {
    if (!playQueue.length) return;
    const n = playQueue.shift();
    const url = audioUrlSync(state.settings.reciter, surahNum, n);
    const a = audio();
    a.onended = () => { if (playQueue.length) playNext(); };
    a.onerror = () => { if (playQueue.length) playNext(); };
    a.src = url;
    const p = a.play();
    if (p && p.catch) p.catch(() => toast('تعذر تشغيل التلاوة'));
    const node = document.getElementById(`ayah-${n}`);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setLastRead(surahNum, n);
  }

  el.querySelector('[data-back]').addEventListener('click', () => go('#/quran'));
  el.querySelector('[data-prev]')?.addEventListener('click', () => prev && go(`#/surah/${prev.n}`));
  el.querySelector('[data-next]')?.addEventListener('click', () => next && go(`#/surah/${next.n}`));
  el.querySelector('[data-playall]').addEventListener('click', playAll);
  el.querySelector('[data-search]').addEventListener('click', () => go('#/search'));
  el.querySelector('[data-options]').addEventListener('click', async () => {
    const recs = await getReciters();
    const body = h(`<div class="col" style="gap:14px">
      <div class="field">
        <label>حجم خط الآيات</label>
        <input type="range" min="20" max="40" step="1" value="${state.settings.quranSize}" data-size>
      </div>
      <div class="field">
        <label>القارئ</label>
        <div class="select-wrap">
          <select class="select" data-reciter>
            ${recs.reciters.map((r) => `<option value="${r.id}" ${r.id === state.settings.reciter ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label>تكرار التلاوة عند التشغيل</label>
        <div class="row wrap-gap" style="gap:6px">
          ${[1, 2, 3, 5, 10].map((n) => `<button class="chip ${(state.settings.repeat || 1) === n ? 'on' : ''}" data-repeat="${n}">${n === 1 ? 'مرة واحدة' : n + ' مرات'}</button>`).join('')}
        </div>
      </div>
      <div class="setting-row" style="border:0;padding:0">
        <div class="sr-body"><div class="sr-title">إظهار التفسير تلقائياً</div></div>
        <button class="switch ${state.settings.tafsirOn ? 'on' : ''}" data-taf></button>
      </div>
    </div>`);
    const sh = sheet('خيارات القراءة', body);
    body.querySelector('[data-size]').addEventListener('input', (e) => {
      document.documentElement.style.setProperty('--quran-size', e.target.value + 'px');
      setSetting('quranSize', Number(e.target.value));
    });
    body.querySelector('[data-reciter]').addEventListener('change', (e) => {
      setSetting('reciter', e.target.value);
      toast('تم تغيير القارئ');
    });
    body.querySelectorAll('[data-repeat]').forEach((b) => b.addEventListener('click', () => {
      setSetting('repeat', Number(b.dataset.repeat));
      body.querySelectorAll('[data-repeat]').forEach((x) => x.classList.toggle('on', x === b));
      toast(Number(b.dataset.repeat) === 1 ? 'تكرار: مرة واحدة' : `تكرار: ${b.dataset.repeat} مرات`);
    }));
    body.querySelector('[data-taf]').addEventListener('click', (e) => {
      const on = !state.settings.tafsirOn;
      setSetting('tafsirOn', on);
      e.currentTarget.classList.toggle('on', on);
      draw();
    });
  });

  draw();
}

/* ====================== البحث في المصحف ====================== */
export async function renderSearch(el, initial = '') {
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="search-box grow">
          <svg class="icon"><use href="#i-search"/></svg>
          <input class="input" data-q placeholder="ابحث في المصحف كله…" value="${esc(initial)}" autocomplete="off">
        </div>
      </div>
      <div data-results style="margin-top:14px"></div>
    </div>`;

  const input = el.querySelector('[data-q]');
  const res = el.querySelector('[data-results]');
  el.querySelector('[data-back]').addEventListener('click', () => go('#/quran'));

  let timer = null;
  async function run() {
    const q = input.value.trim();
    if (q.length < 2) {
      res.innerHTML = `<div class="empty">${icon('search', 'icon')}<p>اكتب كلمة أو أكثر للبحث في ٦٢٣٦ آية</p></div>`;
      return;
    }
    res.innerHTML = '<div class="skeleton" style="height:80px;margin-bottom:10px"></div><div class="skeleton" style="height:80px"></div>';
    const hits = await searchQuran(q, 20);
    if (!hits.length) {
      res.innerHTML = `<div class="empty">${icon('search', 'icon')}<p>لا نتائج لكلمة «${esc(q)}»</p><p class="tiny">جرّب كلمة أقصر أو مرادفاً آخر</p></div>`;
      return;
    }
    const cards = [];
    for (const hit of hits) {
      const surah = await getSurah(hit.s);
      const ay = surah.ayahs.find((x) => x.n === hit.a);
      if (!ay) continue;
      cards.push(`<button class="ayah" data-s="${hit.s}" data-a="${hit.a}" style="display:block;width:100%;text-align:start">
        <div class="a-top"><span class="a-badge">${esc(surah.name)} • ${ar(ay.n)}</span></div>
        <p class="a-text" style="font-size:22px">${esc(ay.t)}</p>
      </button>`);
    }
    res.innerHTML = `<p class="small muted" style="margin-bottom:10px">${ar(hits.length)} نتيجة</p>${cards.join('')}`;
    res.querySelectorAll('[data-s]').forEach((b) => {
      b.addEventListener('click', () => go(`#/surah/${b.dataset.s}/${b.dataset.a}`));
    });
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, 260);
  });
  if (initial) run();
  else input.focus();
}

/* ====================== المحفوظات ====================== */
export async function renderBookmarks(el) {
  const list = state.bookmarks;
  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="page-head">
        <h1 class="page-title">المحفوظات</h1>
        <p class="page-sub">${list.length ? `${ar(list.length)} آية محفوظة` : `${t('لم تحفظ', 'لم تحفظي')} آيات بعد`}</p>
      </div>
      <div data-list style="margin-top:8px"></div>
    </div>`;
  const box = el.querySelector('[data-list]');
  if (!list.length) {
    box.innerHTML = `<div class="empty">${icon('bookmark', 'icon')}<p>${t('اضغط', 'اضغطي')} أيقونة الحفظ بجانب أي آية لتظهر هنا</p></div>`;
    return;
  }
  const cards = [];
  for (const b of list) {
    const surah = await getSurah(b.s);
    const ay = surah.ayahs.find((x) => x.n === b.a);
    if (!ay) continue;
    cards.push(`<div class="ayah">
      <div class="a-top">
        <button class="a-badge" data-open="${b.s}:${b.a}" style="border:0">${esc(surah.name)} • ${ar(ay.n)}</button>
        <div class="a-actions">
          <button data-remove="${b.s}:${b.a}" title="حذف">${icon('trash', 'icon icon-sm')}</button>
        </div>
      </div>
      <p class="a-text" style="font-size:23px">${esc(ay.t)}</p>
    </div>`);
  }
  box.innerHTML = cards.join('');
  box.querySelectorAll('[data-open]').forEach((b) => {
    b.addEventListener('click', () => {
      const [s, a] = b.dataset.open.split(':');
      go(`#/surah/${s}/${a}`);
    });
  });
  box.querySelectorAll('[data-remove]').forEach((b) => {
    b.addEventListener('click', () => {
      const [s, a] = b.dataset.remove.split(':');
      toggleBookmark(Number(s), Number(a));
      renderBookmarks(el);
      toast('تم الحذف');
    });
  });
}
