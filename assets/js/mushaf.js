/* mushaf.js — وضع الصفحات: صفحة كاملة من المصحف المدني (٦٠٤ صفحات) مع تحديد الآيات على الصفحة */

import { state, setLastRead, setLastPage, setSetting, touchStreak } from './store.js';
import { getSurah, getPages, getIndex, pageOf, audioUrlSync, altAudioUrl, reciterName, EDITIONS, currentRiwaya, pagesAvailable, riwayaName } from './quran.js';
import { go, q } from './router.js';
import { cachedUrl, ensureUrl } from './offline-audio.js';
import { READ_BGS, READ_FONTS } from './reader.js';
import { esc, icon, ar, toast, copy, buzz, h, sheet } from './ui.js';

const TOTAL = 604;

/* آخر صفحة عُرضت — لمعرفة اتجاه تقليب الصفحة */
let shownPage = 0;

/* ====================== تحميل صفحة ====================== */
async function loadPage(p) {
  const pages = await getPages();
  const meta = pages[p - 1];
  const items = [];
  const names = [];
  const cache = new Map();
  for (const [s, from, to] of meta.r) {
    let surah = cache.get(s);
    if (!surah) {
      surah = await getSurah(s);
      cache.set(s, surah);
      names.push(surah.name);
    }
    for (let n = from; n <= to; n++) {
      const ay = surah.ayahs.find((x) => x.n === n);
      if (!ay) continue;
      items.push({
        s,
        a: n,
        t: ay.t,
        f: ay.f,
        name: surah.name,
        basmala: n === 1 && surah.basmala,
        startSurah: n === 1,
      });
    }
  }
  return { meta, items, names, surahs: cache };
}

const num = (n) => `<span class="mp-num">${ar(n)}</span>`;

function bodyHTML(items) {
  return items.map((it) => {
    const head = it.startSurah
      ? `<div class="mp-surah-band"><span>سورة ${esc(it.name)}</span></div>`
      : '';
    const basmala = it.basmala
      ? `<div class="mp-basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>`
      : '';
    return `${head}${basmala}<span class="mp-ayah" data-s="${it.s}" data-a="${it.a}">${esc(it.t)}${num(it.a)}</span> `;
  }).join('');
}

/* ====================== الشاشة ====================== */
export async function renderMushaf(el, pageParam) {
  touchStreak();
  if (!pagesAvailable()) {
    const rw = currentRiwaya();
    el.innerHTML = `
      <div class="wrap fade-in">
        <div class="reader-bar">
          <button class="icon-btn" data-back>${icon('chevron-right')}</button>
          <div class="grow col" style="gap:0"><span class="strong">وضع الصفحات</span>
          <span class="tiny muted">${esc(riwayaName(rw))}</span></div>
        </div>
        <div class="card pad" style="margin-top:14px">
          <div class="row" style="gap:10px;align-items:flex-start">
            <span class="sr-ic" style="background:var(--gold-soft);color:var(--gold)">${icon('book-open', 'icon icon-sm')}</span>
            <div class="grow">
              <div class="strong">صفحات المصحف المدني محسوبة على رواية حفص</div>
              <p class="small muted" style="margin-top:6px">الرواية المختارة الآن ${esc(riwayaName(rw))}، ونصها معروض كاملاً في شاشة السورة آية آية مع التفسير. وضع الصفحة الكاملة (٦٠٤ صفحة) متاح لرواية حفص، ولسه محتاج صفحات طبعة ${esc(riwayaName(rw))} نفسها.</p>
              <div class="row wrap-gap" style="gap:8px;margin-top:12px">
                <button class="btn btn-primary btn-sm" data-open-surah>افتح السورة آية آية</button>
                <button class="btn btn-ghost btn-sm" data-switch-hafs>ارجع لرواية حفص</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    el.querySelector('[data-back]').addEventListener('click', () => go('#/quran'));
    el.querySelector('[data-open-surah]').addEventListener('click', async () => {
      const s = state.lastRead.surah || 1;
      go(`#/surah/${s}/${state.lastRead.ayah || 1}`);
    });
    el.querySelector('[data-switch-hafs]').addEventListener('click', () => {
      setSetting('riwaya', 'hafs');
      toast('تم اختيار رواية حفص');
      go(`#/mushaf/${state.lastPage || 1}`);
    });
    return;
  }
  const pages = await getPages();
  let p = Number(pageParam) || state.lastPage || 1;
  p = Math.min(TOTAL, Math.max(1, p));

  const page = await loadPage(p);
  const dir = shownPage && p < shownPage ? 'prev' : 'next';
  shownPage = p;
  setLastPage(p);

  const firstJuz = page.meta.j;
  const sel = { anchor: null, mode: 'ayah', count: 1 };
  {
    const rs = Number(q('rs')) || 0;
    const ra = Number(q('ra')) || 0;
    const es = Number(q('es')) || 0;
    const ea = Number(q('ea')) || 0;
    if (rs && es) {
      sel.mode = 'range';
      sel.rs = rs; sel.ra = ra || 1; sel.es = es; sel.ea = ea || 1;
      sel.anchor = { s: rs, a: ra || 1 };
      sel.label = q('lbl') || '';
    }
  }

  const bgKey = READ_BGS[state.settings.readBg] ? state.settings.readBg : 'paper';
  const fontKey = READ_FONTS[state.settings.readFont] ? state.settings.readFont : 'amiri';
  el.innerHTML = `
    <div class="wrap mp-wrap fade-in reader-paper ${READ_BGS[bgKey].cls} ${bgKey === 'night' ? 'mp-night' : ''}" style="--font-quran:${READ_FONTS[fontKey].css}">
      <div class="reader-bar">
        <button class="icon-btn" data-back title="رجوع">${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0;min-width:0">
          <span class="strong ellipsis">وضع الصفحات</span>
          <span class="tiny muted ellipsis" data-sub>${page.names.map((n) => `سورة ${esc(n)}`).join(' • ')} — الجزء ${ar(firstJuz)}</span>
        </div>
        <button class="icon-btn" data-edition title="طبعة المصحف">${icon('layers')}</button>
        <button class="icon-btn" data-range title="نطاق التحديد">${icon('book')}</button>
        <button class="icon-btn" data-jump title="انتقل إلى صفحة">${icon('grid')}</button>
        <button class="icon-btn" data-ayahmode title="قراءة الآيات بالتفسير">${icon('book-open')}</button>
      </div>

      <div class="mp-stage ${dir === 'prev' ? 'mp-in-prev' : 'mp-in-next'}" data-stage>
        <div class="mp-frame">
          <div class="mp-head">
            <span class="mp-hjuz">الجزء ${ar(firstJuz)}</span>
            <span class="mp-hname">${page.names.map((n) => esc(n)).join(' • ')}</span>
            <span class="mp-hhizb">الحزب ${ar(Math.ceil(page.meta.h / 4))}</span>
          </div>
          <div class="mp-body" data-body>${bodyHTML(page.items)}</div>
          <div class="mp-foot"><span class="mp-pgnum">${ar(p)}</span></div>
        </div>
      </div>

      <div class="mp-pager">
        <button class="btn btn-ghost btn-sm" data-prev ${p <= 1 ? 'disabled' : ''}>${icon('chevron-right', 'icon icon-sm')} السابقة</button>
        <button class="mp-count" data-jump>صفحة ${ar(p)} من ${ar(TOTAL)}</button>
        <button class="btn btn-ghost btn-sm" data-next ${p >= TOTAL ? 'disabled' : ''}>التالية ${icon('chevron-left', 'icon icon-sm')}</button>
      </div>
    </div>

    <div class="mp-selbar" data-selbar>
      <div class="mp-selhead">
        <span class="small muted" data-selinfo>اضغط على أي آية في الصفحة لتحديدها</span>
        <button class="mp-clear" data-clear hidden>${icon('x', 'icon icon-sm')} إلغاء</button>
      </div>
      <div class="row wrap-gap mp-chips">
        <button class="chip" data-m="ayah">آية واحدة</button>
        <button class="chip" data-m="ten">١٠ آيات</button>
        <button class="chip" data-m="half">نصف الصفحة</button>
        <button class="chip" data-m="page">الصفحة كاملة</button>
      </div>
      <div class="row mp-acts" data-acts>
        <button class="mp-act" data-act="play">${icon('play', 'icon icon-sm')} استماع</button>
        <button class="mp-act" data-act="copy">${icon('copy', 'icon icon-sm')} نسخ</button>
        <button class="mp-act" data-act="share">${icon('share', 'icon icon-sm')} مشاركة</button>
        <button class="mp-act" data-act="taf">${icon('book', 'icon icon-sm')} تفسير</button>
      </div>
    </div>`;

  const stage = el.querySelector('[data-stage]');
  const bodyEl = el.querySelector('[data-body]');
  const infoEl = el.querySelector('[data-selinfo]');
  const clearBtn = el.querySelector('[data-clear]');
  const acts = el.querySelector('[data-acts]');
  const selbar = el.querySelector('[data-selbar]');
  const audioEl = document.getElementById('audio');

  /* ---------- حساب التحديد ---------- */
  function range() {
    const n = page.items.length;
    const ai = sel.anchor
      ? Math.max(0, page.items.findIndex((i) => i.s === sel.anchor.s && i.a === sel.anchor.a))
      : 0;
    if (sel.mode === 'page') return [0, n - 1];
    if (sel.mode === 'half') {
      const mid = Math.ceil(n / 2);
      return ai < mid ? [0, mid - 1] : [mid, n - 1];
    }
    return [ai, Math.min(n - 1, ai + sel.count - 1)];
  }

  function inRange(s, a) {
    if (sel.mode !== 'range') return false;
    const afterStart = s > sel.rs || (s === sel.rs && a >= sel.ra);
    const beforeEnd = s < sel.es || (s === sel.es && a <= sel.ea);
    return afterStart && beforeEnd;
  }

  function paint() {
    if (sel.mode === 'range') {
      const nodes = bodyEl.querySelectorAll('.mp-ayah');
      let first = -1;
      let last = -1;
      nodes.forEach((n, i) => {
        const on = inRange(Number(n.dataset.s), Number(n.dataset.a));
        n.classList.toggle('on', on);
        if (on && first < 0) first = i;
        if (on) last = i;
        n.classList.toggle('edge-s', on && i === first);
        n.classList.toggle('edge-e', on && i === last);
      });
      infoEl.textContent = sel.label || 'نطاق محدد';
      clearBtn.hidden = false;
      selbar.classList.add('has-sel');
      el.querySelectorAll('.mp-chips .chip').forEach((c) => c.classList.remove('on'));
      acts.classList.remove('dim');
      return [];
    }
    const [from, to] = range();
    const nodes = bodyEl.querySelectorAll('.mp-ayah');
    nodes.forEach((node, i) => {
      node.classList.toggle('on', i >= from && i <= to);
      node.classList.toggle('edge-s', i === from);
      node.classList.toggle('edge-e', i === to);
    });
    const list = page.items.slice(from, to + 1);
    const a = list[0];
    const b = list[list.length - 1];
    const many = list.length > 1;
    infoEl.textContent = `${a.name} ${ar(a.a)}${many ? ` – ${ar(b.a)}` : ''} • ${ar(list.length)} ${list.length === 1 ? 'آية' : 'آيات'}`;
    clearBtn.hidden = !sel.anchor && sel.mode === 'ayah';
    selbar.classList.add('has-sel');
    el.querySelectorAll('.mp-chips .chip').forEach((c) => {
      const m = c.dataset.m;
      const on = m === 'ayah' ? sel.mode === 'ayah' && sel.count === 1
        : m === 'ten' ? sel.mode === 'ayah' && sel.count === 10
          : sel.mode === m;
      c.classList.toggle('on', on);
    });
    acts.classList.toggle('dim', !sel.anchor && sel.mode === 'ayah');
    return list;
  }

  function selectAyah(s, a) {
    sel.anchor = { s, a };
    if (sel.mode !== 'ayah') sel.mode = 'ayah';
    sel.count = sel.mode === 'ayah' ? sel.count : 1;
    paint();
  }

  /* ---------- الأحداث ---------- */
  bodyEl.addEventListener('click', (e) => {
    const node = e.target.closest('.mp-ayah');
    if (!node) return;
    buzz(8);
    selectAyah(Number(node.dataset.s), Number(node.dataset.a));
  });

  el.querySelectorAll('.mp-chips [data-m]').forEach((c) => {
    c.addEventListener('click', () => {
      const m = c.dataset.m;
      if (m === 'ten') { sel.mode = 'ayah'; sel.count = 10; }
      else if (m === 'ayah') { sel.mode = 'ayah'; sel.count = 1; }
      else { sel.mode = m; }
      if (!sel.anchor) sel.anchor = { s: page.items[0].s, a: page.items[0].a };
      paint();
    });
  });

  clearBtn.addEventListener('click', () => {
    sel.anchor = null;
    sel.mode = 'ayah';
    sel.count = 1;
    paint();
    bodyEl.querySelectorAll('.mp-ayah').forEach((n) => n.classList.remove('playing'));
    audioEl.pause();
  });

  let queue = [];
  function playList(list) {
    queue = list.slice();
    const step = async () => {
      const it = queue.shift();
      if (!it) {
        bodyEl.querySelectorAll('.mp-ayah').forEach((n) => n.classList.remove('playing'));
        return;
      }
      const rw = state.settings.reciter;
      const url = cachedUrl(rw, it.s, it.a) || await ensureUrl(rw, it.s, it.a) || audioUrlSync(rw, it.s, it.a);
      audioEl.onerror = () => {
        const alt = altAudioUrl(state.settings.reciter, it.s, it.a);
        if (alt && audioEl.src !== alt) {
          audioEl.src = alt;
          audioEl.play().catch(() => {});
        } else step();
      };
      audioEl.onended = step;
      audioEl.src = url;
      audioEl.play().catch(() => toast('تعذر تشغيل التلاوة — اضغط مرة أخرى'));
      bodyEl.querySelectorAll('.mp-ayah').forEach((n) => n.classList.remove('playing'));
      const node = bodyEl.querySelector(`.mp-ayah[data-s="${it.s}"][data-a="${it.a}"]`);
      if (node) node.classList.add('playing');
      setLastRead(it.s, it.a);
    };
    step();
  }

  async function rangeAyahs(rs, ra, es, ea) {
    const out = [];
    for (let s = rs; s <= es; s++) {
      const su = await getSurah(s);
      const from = s === rs ? ra : 1;
      const to = s === es ? ea : su.ayahs.length;
      su.ayahs.filter((x) => x.n >= from && x.n <= to).forEach((x) => {
        out.push({ s, a: x.n, n: x.n, t: x.t, name: su.name });
      });
    }
    return out;
  }

  async function currentList() {
    if (sel.mode === 'range') return rangeAyahs(sel.rs, sel.ra, sel.es, sel.ea);
    return paint();
  }

  acts.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const list = await currentList();
    if (!list.length) { toast('اختر آية أولاً'); return; }
    const act = btn.dataset.act;
    if (act === 'play') {
      playList(list);
      return;
    }
    const text = list.map((i) => i.t).join(' ');
    const a = list[0];
    const b = list[list.length - 1];
    const src = list.length > 1 ? `[سورة ${a.name}: ${a.a}–${b.a}]` : `[سورة ${a.name}: ${a.a}]`;
    if (act === 'copy') {
      const ok = await copy(`﴿ ${text} ﴾\n${src}`);
      toast(ok ? 'تم نسخ التحديد' : 'تعذر النسخ');
    } else if (act === 'share') {
      const payload = `﴿ ${text} ﴾\n${src}`;
      if (navigator.share) {
        try { await navigator.share({ title: `سورة ${a.name}`, text: payload }); } catch { /* أُلغي */ }
      } else {
        const ok = await copy(payload);
        toast(ok ? 'تم النسخ للمشاركة' : 'تعذر النسخ');
      }
    } else if (act === 'taf') {
      go(`#/surah/${a.s}/${a.a}`);
    }
  });

  el.querySelector('[data-back]').addEventListener('click', () => go('#/quran'));
  el.querySelectorAll('[data-prev]').forEach((b) => b.addEventListener('click', () => p > 1 && go(`#/mushaf/${p - 1}`)));
  el.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => p < TOTAL && go(`#/mushaf/${p + 1}`)));
  el.querySelector('[data-ayahmode]').addEventListener('click', () => go(`#/surah/${page.items[0].s}/${page.items[0].a}`));

  /* ---------- تقليب بالسحب ---------- */
  let tx = 0;
  let ty = 0;
  let moved = false;
  stage.addEventListener('touchstart', (e) => {
    tx = e.touches[0].clientX;
    ty = e.touches[0].clientY;
    moved = false;
  }, { passive: true });
  stage.addEventListener('touchmove', () => { moved = true; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!moved) return;
    const dx = e.changedTouches[0].clientX - tx;
    const dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) < 55 || Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0 && p < TOTAL) go(`#/mushaf/${p + 1}`);
    else if (dx > 0 && p > 1) go(`#/mushaf/${p - 1}`);
  });

  /* ---------- نطاق التحديد ---------- */
  async function openRange() {
    const idx = await getPages();
    const surahNames = (await getIndex()).map((x) => x.name);
    const firstPageOfJuz = {};
    const firstPageOfHizb = {};
    let lj = 0;
    let lh = 0;
    for (const pg of idx) {
      if (pg.j !== lj) { firstPageOfJuz[pg.j] = pg.p; lj = pg.j; }
      const hz = Math.ceil(pg.h / 4);
      if (hz !== lh) { firstPageOfHizb[hz] = pg.p; lh = hz; }
    }
    const state2 = { mode: 'page', page: 1, juz: 1, hizb: 1, surah: 1, from: 1, to: 1, single: 1, cs: 1, ca: 1, ce: 1, cb: 7 };
    const body = h(`<div class="col" style="gap:12px">
      <div class="field">
        <label>نطاق التحديد</label>
        <div class="row wrap-gap" style="gap:6px">
          ${[['single', 'آية واحدة'], ['range', 'من آية إلى آية'], ['custom', 'مخصص'], ['surah', 'سورة كاملة'], ['page', 'صفحة'], ['hizb', 'حزب'], ['juz', 'جزء'], ['all', 'القرآن كامل']]
            .map(([k, l]) => `<button class="chip ${k === 'page' ? 'on' : ''}" data-rm="${k}">${l}</button>`).join('')}
        </div>
      </div>
      <div data-rbody></div>
      <button class="btn btn-primary btn-block" data-rok>اذهب إلى النطاق</button>
    </div>`);
    const sh = sheet('نطاق التحديد في المصحف', body);
    const rbody = body.querySelector('[data-rbody]');
    const draw = () => {
      const m = state2.mode;
      if (m === 'page') {
        rbody.innerHTML = `<div class="field"><label>رقم الصفحة (١ – ٦٠٤)</label><input class="input" type="number" min="1" max="604" data-v="page" value="${state2.page}"></div>`;
      } else if (m === 'juz') {
        rbody.innerHTML = `<div class="field"><label>رقم الجزء (١ – ٣٠)</label><input class="input" type="number" min="1" max="30" data-v="juz" value="${state2.juz}"></div>`;
      } else if (m === 'hizb') {
        rbody.innerHTML = `<div class="field"><label>رقم الحزب (١ – ٦٠)</label><input class="input" type="number" min="1" max="60" data-v="hizb" value="${state2.hizb}"></div>`;
      } else if (m === 'surah') {
        rbody.innerHTML = `<div class="field"><label>السورة</label><div class="select-wrap"><select class="select" data-v="surah"></select></div></div>`;
        const selEl = rbody.querySelector('select');
        selEl.innerHTML = Array.from({ length: 114 }, (_, i) => `<option value="${i + 1}" ${state2.surah === i + 1 ? 'selected' : ''}>${i + 1}. ${surahNames[i] || ''}</option>`).join('');
      } else if (m === 'single' || m === 'range') {
        rbody.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap">
          <div class="field grow" style="min-width:140px"><label>السورة</label>
            <div class="select-wrap"><select class="select" data-v="surah">${Array.from({ length: 114 }, (_, i) => `<option value="${i + 1}" ${state2.surah === i + 1 ? 'selected' : ''}>${i + 1}. ${surahNames[i] || ''}</option>`).join('')}</select></div>
          </div>
          <div class="field" style="width:96px"><label>${m === 'single' ? 'الآية' : 'من آية'}</label><input class="input" type="number" min="1" data-v="from" value="${state2.from}"></div>
          ${m === 'range' ? `<div class="field" style="width:96px"><label>إلى آية</label><input class="input" type="number" min="1" data-v="to" value="${state2.to}"></div>` : ''}
        </div>`;
      } else if (m === 'custom') {
        const opts = (sel2) => Array.from({ length: 114 }, (_, i) => `<option value="${i + 1}" ${sel2 === i + 1 ? 'selected' : ''}>${i + 1}. ${surahNames[i] || ''}</option>`).join('');
        rbody.innerHTML = `<div class="col" style="gap:10px">
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <div class="field grow" style="min-width:130px"><label>تحديد البداية — سورة</label>
              <div class="select-wrap"><select class="select" data-v="cs">${opts(state2.cs)}</select></div></div>
            <div class="field" style="width:92px"><label>آية</label><input class="input" type="number" min="1" data-v="ca" value="${state2.ca}"></div>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <div class="field grow" style="min-width:130px"><label>تحديد النهاية — سورة</label>
              <div class="select-wrap"><select class="select" data-v="ce">${opts(state2.ce)}</select></div></div>
            <div class="field" style="width:92px"><label>آية</label><input class="input" type="number" min="1" data-v="cb" value="${state2.cb}"></div>
          </div>
        </div>`;
      } else {
        rbody.innerHTML = `<p class="small muted" style="line-height:1.8">يبدأ من الفاتحة آية ١ وينتهي بالناس آية ٦ — التحديد كامل، والاستماع أو النسخ سيأخذ وقتاً طويلاً.</p>`;
      }
      rbody.querySelectorAll('[data-v]').forEach((inp) => inp.addEventListener('change', () => {
        const k = inp.dataset.v;
        state2[k] = k === 'surah' ? Number(inp.value) : Math.max(1, Number(inp.value) || 1);
      }));
    };
    draw();
    body.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => {
      state2.mode = b.dataset.rm;
      body.querySelectorAll('[data-rm]').forEach((x) => x.classList.toggle('on', x === b));
      draw();
    }));
    body.querySelector('[data-rok]').addEventListener('click', async () => {
      sh.close();
      const m = state2.mode;
      let target = 1;
      let qs = '';
      if (m === 'page') {
        target = Math.min(604, Math.max(1, state2.page));
      } else if (m === 'juz') {
        target = firstPageOfJuz[Math.min(30, Math.max(1, state2.juz))] || 1;
      } else if (m === 'hizb') {
        target = firstPageOfHizb[Math.min(60, Math.max(1, state2.hizb))] || 1;
      } else if (m === 'surah') {
        const su = await getSurah(state2.surah);
        target = pageOf(state2.surah, 1);
        qs = `?rs=${state2.surah}&ra=1&es=${state2.surah}&ea=${su.ayahs.length}&lbl=${encodeURIComponent('سورة ' + su.name)}`;
      } else if (m === 'single') {
        const su = await getSurah(state2.surah);
        const a = Math.min(su.ayahs.length, Math.max(1, state2.from));
        target = pageOf(state2.surah, a);
        qs = `?rs=${state2.surah}&ra=${a}&es=${state2.surah}&ea=${a}&lbl=${encodeURIComponent(su.name + ' ' + ar(a))}`;
      } else if (m === 'range') {
        const su = await getSurah(state2.surah);
        const a = Math.min(su.ayahs.length, Math.max(1, state2.from));
        const b = Math.min(su.ayahs.length, Math.max(a, state2.to));
        target = pageOf(state2.surah, a);
        qs = `?rs=${state2.surah}&ra=${a}&es=${state2.surah}&ea=${b}&lbl=${encodeURIComponent(su.name + ' ' + ar(a) + '–' + ar(b))}`;
      } else if (m === 'custom') {
        const cs = Math.min(state2.cs, state2.ce);
        const ce = Math.max(state2.cs, state2.ce);
        const sFrom = state2.cs, sTo = state2.ce;
        const su1 = await getSurah(sFrom);
        const su2 = await getSurah(sTo);
        const a = Math.min(su1.ayahs.length, Math.max(1, state2.ca));
        const b = Math.min(su2.ayahs.length, Math.max(1, state2.cb));
        target = pageOf(sFrom, a);
        const lbl = sFrom === sTo ? `${su1.name} ${ar(a)}–${ar(b)}` : `من ${su1.name} ${ar(a)} إلى ${su2.name} ${ar(b)}`;
        qs = `?rs=${sFrom}&ra=${a}&es=${sTo}&ea=${b}&lbl=${encodeURIComponent(lbl)}`;
      } else {
        target = 1;
        qs = `?rs=1&ra=1&es=114&ea=6&lbl=${encodeURIComponent('القرآن كامل')}`;
      }
      go(`#/mushaf/${target}${qs}`);
    });
  }

  el.querySelector('[data-range]').addEventListener('click', openRange);

  /* ---------- الانتقال إلى صفحة ---------- */
  async function openJump() {
    const idx = await getPages();
    const juzFirst = [];
    let lastJ = 0;
    for (const pg of idx) {
      if (pg.j !== lastJ) { juzFirst.push(pg.p); lastJ = pg.j; }
    }
    const body = h(`<div class="col" style="gap:14px">
      <div class="field">
        <label>رقم الصفحة (١ – ٦٠٤)</label>
        <div class="row" style="gap:8px">
          <input class="input grow" type="number" inputmode="numeric" min="1" max="604" value="${p}" data-pnum>
          <button class="btn btn-primary" data-pgo>اذهب</button>
        </div>
      </div>
      <div class="field">
        <label>الجزء</label>
        <div class="row wrap-gap" style="gap:6px">
          ${juzFirst.map((pg, i) => `<button class="chip ${i + 1 === firstJuz ? 'on' : ''}" data-juz="${pg}">${ar(i + 1)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label>حجم خط الصفحة</label>
        <input type="range" min="18" max="34" step="1" value="${state.settings.pageSize || 24}" data-psize>
      </div>
      <p class="tiny muted">حدود الصفحات هي صفحات المصحف المدني (٦٠٤)، والنص هو نفسه المكتوب في المصحف بالرسم العثماني.</p>
    </div>`);
    const sh = sheet('انتقل إلى صفحة', body);
    const goPage = (n) => { sh.close(); go(`#/mushaf/${n}`); };
    body.querySelector('[data-pgo]').addEventListener('click', () => {
      const n = Math.min(TOTAL, Math.max(1, Number(body.querySelector('[data-pnum]').value) || 1));
      goPage(n);
    });
    body.querySelector('[data-pnum]').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') goPage(Math.min(TOTAL, Math.max(1, Number(e.target.value) || 1)));
    });
    body.querySelectorAll('[data-juz]').forEach((b) => b.addEventListener('click', () => goPage(Number(b.dataset.juz))));
    body.querySelector('[data-psize]').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.documentElement.style.setProperty('--mp-size', v + 'px');
      setPageSize(v);
    });
  }

  el.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', openJump));
  el.querySelector('[data-edition]').addEventListener('click', () => openMushafSettings(() => go(`#/mushaf/${p}`)));

  paint();
}

function setPageSize(v) {
  state.settings.pageSize = v;
  try {
    localStorage.setItem('baseera.state.v2', JSON.stringify(state));
  } catch { /* تجاهل */ }
}

/** أول صفحة في سورة معيّنة */
export async function firstPageOfSurah(s) {
  return pageOf(s, 1);
}

/* ====================== اختيار طبعة المصحف ====================== */
const EDITION_SIZE = { hafs: '٢.٠ ميجا', warsh: '١.٤ ميجا', qalun: '١.٤ ميجا', indopak: '١.٣ ميجا' };

const PAGE_SIZES = [
  { v: 20, label: 'صغير' },
  { v: 24, label: 'وسط' },
  { v: 28, label: 'كبير' },
];

export function openMushafSettings(onDone) {
  let riwaya = currentRiwaya();
  let size = Number(state.settings.pageSize) || 24;
  let filter = 'all';

  const body = h(`<div class="col" style="gap:14px">
    <div class="row wrap-gap ed-filter" data-filter>
      <button class="chip ${filter === 'all' ? 'on' : ''}" data-f="all">الكل</button>
      <button class="chip" data-f="hafs">حفص</button>
      <button class="chip" data-f="warsh">ورش</button>
      <button class="chip" data-f="qalun">قالون</button>
      <button class="chip" data-f="indopak">هندوباك</button>
    </div>

    <div class="col ed-list" data-list></div>

    <div class="field">
      <label>حجم خط الصفحة</label>
      <div class="row wrap-gap" style="gap:6px">
        ${PAGE_SIZES.map((p) => `<button class="chip ${p.v === size ? 'on' : ''}" data-sz="${p.v}">${p.label}</button>`).join('')}
      </div>
    </div>

    <p class="tiny muted" data-note></p>
    <button class="btn btn-primary btn-block" data-ok>تأكيد</button>
  </div>`);

  const listEl = body.querySelector('[data-list]');
  const noteEl = body.querySelector('[data-note]');

  function draw() {
    const ids = Object.keys(EDITIONS).filter((id) => filter === 'all' || id === filter);
    listEl.innerHTML = ids.map((id) => {
      const e = EDITIONS[id];
      const on = id === riwaya;
      const size = EDITION_SIZE[id] || '';
      return `<button class="ed-card ${on ? 'on' : ''}" data-ed="${id}">
        <img class="ed-thumb" src="assets/img/ed-${id}.png" alt="" loading="lazy" decoding="async">
        <span class="grow col" style="gap:3px;min-width:0">
          <span class="ed-name">${esc(e.name)}</span>
          <span class="ed-sub">${esc(e.sub)}${size ? ` • ${size}` : ''}</span>
          ${id === 'hafs' ? '<span class="pill gold" style="align-self:flex-start;margin-top:2px">الافتراضي</span>' : ''}
        </span>
        <span class="ed-radio ${on ? 'on' : ''}"></span>
      </button>`;
    }).join('');

    noteEl.innerHTML = riwaya === 'hafs'
      ? 'نص حفص بالرسم العثماني من مجمع الملك فهد عبر مشروع quran-api، وصفحاته هي صفحات المصحف المدني (٦٠٤ صفحة).'
      : `رواية ${esc(riwayaName(riwaya))} نص كامل لـ١١٤ سورة، ويُعرض آية آية مع التفسير. وضع الصفحة الكاملة (٦٠٤) محسوب على رواية حفص لحد ما تتوفر صفحات طبعة ${esc(riwayaName(riwaya))}. التلاوات المتاحة كلها برواية حفص.`;

    listEl.querySelectorAll('[data-ed]').forEach((b) => {
      b.addEventListener('click', () => {
        riwaya = b.dataset.ed;
        draw();
      });
    });
  }

  body.querySelectorAll('[data-filter] [data-f]').forEach((b) => {
    b.addEventListener('click', () => {
      filter = b.dataset.f;
      body.querySelectorAll('[data-filter] [data-f]').forEach((x) => x.classList.toggle('on', x === b));
      draw();
    });
  });

  body.querySelectorAll('[data-sz]').forEach((b) => {
    b.addEventListener('click', () => {
      size = Number(b.dataset.sz);
      body.querySelectorAll('[data-sz]').forEach((x) => x.classList.toggle('on', x === b));
    });
  });

  const sh = sheet('اختر طبعة المصحف', body);

  body.querySelector('[data-ok]').addEventListener('click', () => {
    const changed = riwaya !== currentRiwaya();
    setSetting('riwaya', riwaya);
    setSetting('pageSize', size);
    document.documentElement.style.setProperty('--mp-size', size + 'px');
    sh.close();
    toast(changed ? `تم اختيار ${riwayaName(riwaya)}` : 'تم الحفظ');
    if (onDone) onDone();
  });

  draw();
  return sh;
}
