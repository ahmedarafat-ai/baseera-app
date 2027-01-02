/* cards.js — مولّد كروت التهنئة وحالات واتساب (Canvas، بلا أي صور خارجية) */

import { go } from './router.js';
import { esc, icon, ar, toast, h, download, sheet } from './ui.js';
import { state, save, award } from './store.js';
import { drawBackground, BACKGROUNDS, W, H } from './studio-scene.js';

export const OCCASIONS = [
  { id: 'eid_fitr', name: 'عيد الفطر', text: 'عيد فطر مبارك\nكل عام وأنتم إلى الله أقرب' },
  { id: 'eid_adha', name: 'عيد الأضحى', text: 'عيد أضحى مبارك\nتقبّل الله منا ومنكم' },
  { id: 'ramadan', name: 'رمضان', text: 'رمضان كريم\nاللهم بلّغنا رمضان وأعنّا على صيامه وقيامه' },
  { id: 'friday', name: 'الجمعة', text: 'جمعة مباركة\nاللهم صلِّ وسلّم على نبينا محمد' },
  { id: 'thanks', name: 'شكر', text: 'جزاك الله خيراً\nوأجزل لك المثوبة' },
  { id: 'general', name: 'عام', text: 'بصيرة\nتدبّر • تلاوة • أذكار' },
];

export const STYLES = [
  { id: 'classic', name: 'كلاسيكي' },
  { id: 'gold', name: 'ذهبي' },
  { id: 'minimal', name: 'بسيط' },
];

/** كروت جاهزة — كلها من خلفياتنا ونصوص عامة الملكية */
export const CURATED = [
  { id: 'c01', bg: 'night', text: '﴿ فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ﴾', sub: 'الشرح', style: 'classic' },
  { id: 'c02', bg: 'starry_mosque', text: '﴿ وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ ﴾', sub: 'الطلاق', style: 'gold' },
  { id: 'c03', bg: 'emerald', text: '﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾', sub: 'الرعد', style: 'classic' },
  { id: 'c04', bg: 'dawnsea', text: '﴿ وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ﴾', sub: 'البقرة', style: 'minimal' },
  { id: 'c05', bg: 'gold_arabesque', text: '﴿ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ ﴾', sub: 'البقرة', style: 'gold' },
  { id: 'c06', bg: 'desert_night', text: '﴿ رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً ﴾', sub: 'البقرة', style: 'classic' },
  { id: 'c07', bg: 'lanterns', text: 'رمضان كريم\nاللهم بلّغنا رمضان', sub: '', style: 'gold' },
  { id: 'c08', bg: 'madinah', text: 'جمعة مباركة\nاللهم صلِّ وسلّم على نبينا محمد', sub: '', style: 'classic' },
  { id: 'c09', bg: 'kaaba', text: 'عيد أضحى مبارك\nتقبّل الله منا ومنكم', sub: '', style: 'gold' },
  { id: 'c10', bg: 'pattern', text: 'سبحان الله وبحمده\nسبحان الله العظيم', sub: '', style: 'minimal' },
  { id: 'c11', bg: 'sea', text: '﴿ وَقُل رَّبِّ زِدْنِي عِلْمًا ﴾', sub: 'طه', style: 'classic' },
  { id: 'c12', bg: 'fajr_minaret', text: 'أستغفر الله العظيم\nوأتوب إليه', sub: '', style: 'gold' },
  { id: 'c13', bg: 'galaxy', text: '﴿ وَهُوَ مَعَكُمْ أَيْنَ مَا كُنتُمْ ﴾', sub: 'الحديد', style: 'minimal' },
  { id: 'c14', bg: 'rain', text: 'اللهم صيّباً نافعاً', sub: '', style: 'classic' },
  { id: 'c15', bg: 'sand', text: '﴿ فَاذْكُرُونِي أَذْكُرْكُمْ ﴾', sub: 'البقرة', style: 'gold' },
  { id: 'c16', bg: 'mist', text: 'لا إله إلا الله\nوحده لا شريك له', sub: '', style: 'minimal' },
  { id: 'c17', bg: 'teal_calm', text: '﴿ إِنَّ اللَّهَ لَا يُضِيعُ أَجْرَ الْمُحْسِنِينَ ﴾', sub: 'التوبة', style: 'classic' },
  { id: 'c18', bg: 'old_paper', text: 'اللهم صلِّ على محمد\nوعلى آل محمد', sub: '', style: 'gold' },
  { id: 'c19', bg: 'crescent_glow', text: '﴿ سَلَامٌ قَوْلًا مِّن رَّبٍّ رَّحِيمٍ ﴾', sub: 'يس', style: 'minimal' },
  { id: 'c20', bg: 'sunrise_dunes', text: 'صباح الخير\nاللهم اجعله يوماً مباركاً', sub: '', style: 'classic' },
  { id: 'c21', bg: 'night_horizon', text: '﴿ إِنَّ فِي ذَلِكَ لَآيَاتٍ لِّقَوْمٍ يَتَفَكَّرُونَ ﴾', sub: 'الرعد', style: 'gold' },
  { id: 'c22', bg: 'geo_emerald', text: 'بصيرة\nتدبّر • تلاوة • أذكار', sub: '', style: 'minimal' },
  { id: 'c23', bg: 'dawn', text: '﴿ وَالْفَجْرِ ﴾', sub: 'الفجر', style: 'classic' },
  { id: 'c24', bg: 'goldpattern', text: 'عيد فطر مبارك\nكل عام وأنتم بخير', sub: '', style: 'gold' },
];

let PHOTOS = null;
const PHOTO_IMGS = new Map();

export async function getPhotos() {
  if (PHOTOS) return PHOTOS;
  try {
    const res = await fetch(new URL('data/photos.json', document.baseURI).href);
    PHOTOS = res.ok ? ((await res.json()).photos || []) : [];
  } catch { PHOTOS = []; }
  return PHOTOS;
}

function loadPhoto(photo) {
  if (PHOTO_IMGS.has(photo.id)) return Promise.resolve(PHOTO_IMGS.get(photo.id));
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { PHOTO_IMGS.set(photo.id, img); resolve(img); };
    img.onerror = () => resolve(null);
    img.src = new URL(photo.file, document.baseURI).href;
  });
}

const FONT_BODY = 'Amiri, serif';
const FONT_UI = 'Cairo, sans-serif';

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach((w) => {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

/**
 * يرسم كرتاً كاملاً 1080×1920
 */
export function drawCard(ctx, { bg = 'night', text = '', sub = '', style = 'classic', t = 0, img = null }) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  drawBackground(ctx, img ? 'user' : bg, t, img || null);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxW = W - 220;
  const blocks = String(text).split('\n').filter(Boolean);
  let size = 108;
  let laid = [];
  for (;;) {
    ctx.font = `700 ${size}px ${FONT_BODY}`;
    laid = blocks.map((b) => wrap(ctx, b, maxW));
    const lineCount = laid.reduce((n, l) => n + l.length, 0);
    if (lineCount * size * 1.55 <= 980 || size <= 46) break;
    size -= 4;
  }

  const color = style === 'gold' ? '#f0d69b' : '#ffffff';
  const accent = '#e6c988';
  const lh = size * 1.55;
  const total = laid.reduce((n, l) => n + l.length, 0) * lh + (sub ? 90 : 0);
  let y = H / 2 - total / 2 + lh / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${FONT_BODY}`;
  laid.forEach((lines) => {
    lines.forEach((line) => {
      ctx.fillText(line, W / 2, y);
      y += lh;
    });
  });
  ctx.restore();

  if (sub) {
    ctx.font = `600 ${Math.round(size * 0.42)}px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(230,201,136,0.95)';
    ctx.fillText(`— ${sub} —`, W / 2, y + 26);
  }

  // إطار
  if (style === 'classic' || style === 'gold') {
    ctx.save();
    ctx.strokeStyle = style === 'gold' ? 'rgba(230,201,136,0.85)' : 'rgba(255,255,255,0.42)';
    ctx.lineWidth = style === 'gold' ? 5 : 3;
    ctx.strokeRect(58, 58, W - 116, H - 116);
    ctx.restore();
  }

  // خط علوي زخرفي
  ctx.save();
  ctx.strokeStyle = 'rgba(230,201,136,0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 90, 210);
  ctx.lineTo(W / 2 + 90, 210);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, 210, 8, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.restore();

  // التوقيع
  ctx.save();
  ctx.font = `800 40px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('بصيرة', W / 2, H - 132);
  ctx.font = `500 26px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(230,201,136,0.85)';
  ctx.fillText('تدبّر • تلاوة • أذكار', W / 2, H - 88);
  ctx.restore();

  ctx.restore();
}

function canvasFor(opts, scale = 1) {
  const c = document.createElement('canvas');
  c.width = Math.round(W * scale);
  c.height = Math.round(H * scale);
  const ctx = c.getContext('2d');
  if (scale !== 1) ctx.scale(scale, scale);
  drawCard(ctx, opts);
  return c;
}

/* ====================== الشاشة ====================== */
export async function renderCards(el, params = {}) {
  const favs = state.cardFavs || [];
  const initial = params.get && params.get('bg');
  const cfg = {
    bg: initial || 'night',
    style: 'classic',
    text: OCCASIONS[0].text,
    sub: '',
    occasion: 'eid_fitr',
  };

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="reader-bar">
        <button class="icon-btn" data-back>${icon('chevron-right')}</button>
        <div class="grow col" style="gap:0">
          <span class="strong">كروت التهنئة وحالة واتساب</span>
          <span class="tiny muted">مقاس ١٠٨٠×١٩٢٠ — جاهز للنشر</span>
        </div>
      </div>

      <div class="row" style="gap:10px;margin-top:14px;align-items:flex-start">
        <div style="width:170px;flex:none;border-radius:18px;overflow:hidden;box-shadow:var(--shadow);background:#000">
          <canvas data-prev width="216" height="384" style="width:100%;display:block"></canvas>
        </div>
        <div class="col grow" style="gap:8px">
          <div class="row wrap-gap" style="gap:6px" data-occasions>
            ${OCCASIONS.map((o) => `<button class="chip ${o.id === cfg.occasion ? 'on' : ''}" data-occ="${o.id}">${esc(o.name)}</button>`).join('')}
          </div>
          <div class="row wrap-gap" style="gap:6px" data-styles>
            ${STYLES.map((s) => `<button class="chip ${s.id === cfg.style ? 'on' : ''}" data-style="${s.id}">${esc(s.name)}</button>`).join('')}
          </div>
          <div class="row wrap-gap" style="gap:6px">
            <button class="chip" data-pick="ayah">${icon('book', 'icon icon-sm')} آية</button>
            <button class="chip" data-pick="hadith">${icon('book-open', 'icon icon-sm')} حديث</button>
            <button class="chip" data-pick="dhikr">${icon('beads', 'icon icon-sm')} ذكر</button>
          </div>
        </div>
      </div>

      <textarea class="input" data-text rows="3" style="margin-top:14px;height:auto;padding:12px;line-height:1.9">${esc(cfg.text)}</textarea>
      <input class="input" data-sub style="margin-top:8px" placeholder="سطر صغير تحت النص (اختياري) — مثل: البقرة">

      <div class="section" style="margin-top:16px">
        <div class="section-head"><span class="section-title">${icon('image', 'icon')} الخلفية</span></div>
        <div class="bg-strip" data-bgs></div>
      </div>

      <div class="row" style="gap:8px;margin:16px 0 8px">
        <button class="btn btn-primary grow" data-dl>${icon('download', 'icon icon-sm')} تنزيل الصورة</button>
        <button class="btn btn-ghost" data-share>${icon('share', 'icon icon-sm')} مشاركة</button>
        <button class="btn btn-ghost" data-fav aria-label="حفظ في المفضلة">${icon('heart', 'icon icon-sm')}</button>
      </div>
      <p class="tiny muted" style="line-height:1.8;margin-bottom:26px">الصورة تُرسم على جهازك بالكامل، وتنزل بجودة ١٠٨٠×١٩٢٠. انشرها كحالة واتساب أو أرسلها لمن تحب.</p>
    </div>`;

  const photos = await getPhotos();
  const prev = el.querySelector('[data-prev]');
  const textEl = el.querySelector('[data-text]');
  const subEl = el.querySelector('[data-sub]');
  const bgsEl = el.querySelector('[data-bgs]');

  el.querySelector('[data-back]').addEventListener('click', () => go('#/more'));

  // شريط الخلفيات
  photos.forEach((ph) => {
    const b = document.createElement('button');
    b.className = 'bg-mini';
    b.dataset.bg = `photo:${ph.id}`;
    const im = document.createElement('img');
    im.src = new URL(ph.file, document.baseURI).href;
    im.alt = ph.name;
    im.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
    b.appendChild(im);
    b.title = `${ph.name} — ${ph.author} (${ph.licence})`;
    b.addEventListener('click', async () => {
      const img = await loadPhoto(ph);
      cfg.img = img;
      cfg.bg = 'photo';
      cfg.photo = ph;
      bgsEl.querySelectorAll('.bg-mini').forEach((x) => x.classList.toggle('on', x === b));
      paint();
    });
    bgsEl.appendChild(b);
  });

  BACKGROUNDS.forEach((bg) => {
    const b = document.createElement('button');
    b.className = `bg-mini ${bg.id === cfg.bg ? 'on' : ''}`;
    b.dataset.bg = bg.id;
    const c = document.createElement('canvas');
    c.width = 66; c.height = 117;
    const cx = c.getContext('2d');
    cx.scale(66 / W, 117 / H);
    drawBackground(cx, bg.id, 0, null);
    b.appendChild(c);
    b.title = bg.name;
    b.addEventListener('click', () => {
      cfg.bg = bg.id;
      cfg.img = null;
      bgsEl.querySelectorAll('.bg-mini').forEach((x) => x.classList.toggle('on', x === b));
      paint();
    });
    bgsEl.appendChild(b);
  });

  function paint() {
    const ctx = prev.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, prev.width, prev.height);
    ctx.scale(prev.width / W, prev.height / H);
    drawCard(ctx, cfg);
    const fav = el.querySelector('[data-fav]');
    fav.style.color = '';
  }

  el.querySelectorAll('[data-occ]').forEach((b) => b.addEventListener('click', () => {
    cfg.occasion = b.dataset.occ;
    const o = OCCASIONS.find((x) => x.id === cfg.occasion);
    cfg.text = o.text;
    textEl.value = o.text;
    el.querySelectorAll('[data-occ]').forEach((x) => x.classList.toggle('on', x === b));
    paint();
  }));

  el.querySelectorAll('[data-style]').forEach((b) => b.addEventListener('click', () => {
    cfg.style = b.dataset.style;
    el.querySelectorAll('[data-style]').forEach((x) => x.classList.toggle('on', x === b));
    paint();
  }));

  textEl.addEventListener('input', () => { cfg.text = textEl.value; paint(); });
  subEl.addEventListener('input', () => { cfg.sub = subEl.value; paint(); });

  el.querySelector('[data-dl]').addEventListener('click', () => {
    const c = canvasFor(cfg, 1);
    c.toBlob((blob) => {
      download(blob, `baseera-card-${Date.now()}.png`);
      toast('تم تنزيل الكرت');
      award('card-made', 1, { once: 'day' });
    }, 'image/png');
  });

  el.querySelector('[data-share]').addEventListener('click', async () => {
    const c = canvasFor(cfg, 1);
    c.toBlob(async (blob) => {
      const file = new File([blob], 'baseera-card.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'بصيرة' });
          return;
        } catch { /* المستخدم أغلق المشاركة */ }
      }
      download(blob, 'baseera-card.png');
      toast('تم تنزيل الصورة — شاركها من معرض الصور');
    }, 'image/png');
  });

  el.querySelector('[data-fav]').addEventListener('click', () => {
    const id = `custom:${cfg.bg}:${cfg.style}:${cfg.text.slice(0, 24)}`;
    const arr = state.cardFavs || [];
    const i = arr.indexOf(id);
    if (i >= 0) { arr.splice(i, 1); toast('أُزيل من المفضلة'); }
    else { arr.unshift(id); toast('حُفظ في المفضلة'); }
    state.cardFavs = arr.slice(0, 200);
    save();
    el.querySelector('[data-fav]').style.color = i >= 0 ? '' : 'var(--gold)';
  });

  // اختيار نص من المصحف / الحديث / الذكر
  el.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
    pickText(b.dataset.pick, (text, sub) => {
      cfg.text = text;
      cfg.sub = sub || '';
      textEl.value = text;
      subEl.value = sub || '';
      paint();
    });
  }));

  paint();
}

/* ====================== منتقي النص ====================== */
async function pickText(kind, onPick) {
  if (kind === 'ayah') {
    const body = h(`<div class="col" style="gap:10px">
      <input class="input" data-q placeholder="ابحث في القرآن…">
      <div class="col" data-res style="gap:8px;max-height:52vh;overflow:auto"></div>
    </div>`);
    const sh = sheet('اختر آية', body);
    const res = body.querySelector('[data-res]');
    const q = body.querySelector('[data-q]');
    const { searchQuran, getAyah, getSurahMeta } = await import('./quran.js');
    const show = async (term) => {
      res.innerHTML = '<p class="small muted center">جارٍ البحث…</p>';
      const hits = await searchQuran(term || 'الله', 20);
      const items = (await Promise.all(hits.map(async (x) => {
        let text = '';
        let surahName = '';
        try { const ay = await getAyah(x.s, x.a); text = ay.t; } catch { /* تجاهل */ }
        try { const m = await getSurahMeta(x.s); surahName = m.name; } catch { /* تجاهل */ }
        return { a: x.a, text, surahName };
      }))).filter((x) => x.text);
      res.innerHTML = items.map((a, i) => `<button class="card pad" data-i="${i}" style="margin:0;text-align:start">
        <p class="ayah-line" style="margin:0;font-size:16px">﴿ ${esc(a.text)} ﴾</p>
        <p class="tiny muted" style="margin-top:6px">${esc(a.surahName)} : ${ar(a.a)}</p>
      </button>`).join('') || '<p class="small muted center">لا نتائج</p>';
      res.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        const a = items[Number(b.dataset.i)];
        onPick(`﴿ ${a.text} ﴾`, a.surahName || '');
        sh.close();
      }));
    };
    let timer = null;
    q.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => show(q.value.trim()), 350);
    });
    show('');
  } else if (kind === 'hadith') {
    const idx = await fetch(new URL('data/library/index.json', document.baseURI).href).then((r) => r.json());
    const entries = [];
    for (const e of (idx.entries || []).filter((x) => x.file)) {
      try {
        const book = await fetch(new URL(e.file, document.baseURI).href).then((r) => r.json());
        entries.push({ title: e.title, items: book.items || [] });
      } catch { /* تجاهل */ }
    }
    const body = h(`<div class="col" style="gap:10px;max-height:60vh;overflow:auto">
      ${entries.flatMap((e) => (e.items || []).slice(0, 20).map((it) => `<button class="card pad" data-t="${esc(it.text.slice(0, 300))}" style="margin:0;text-align:start">
        <p class="small" style="margin:0;line-height:1.9">${esc(it.text.slice(0, 160))}${it.text.length > 160 ? '…' : ''}</p>
        <p class="tiny muted" style="margin-top:4px">${esc(e.title)} — ${ar(it.n)}</p>
      </button>`)).join('')}
    </div>`);
    const sh = sheet('اختر حديثاً', body);
    body.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => {
      onPick(b.dataset.t, 'حديث');
      sh.close();
    }));
  } else {
    const data = await fetch(new URL('data/adhkar.json', document.baseURI).href).then((r) => r.json());
    const cats = data.categories || data.adhkar || [];
    const flat = [];
    cats.forEach((c) => (c.items || []).forEach((it) => flat.push({ cat: c.name || c.title, it })));
    const body = h(`<div class="col" style="gap:10px;max-height:60vh;overflow:auto">
      ${flat.slice(0, 40).map((x, i) => `<button class="card pad" data-i="${i}" style="margin:0;text-align:start">
        <p class="small" style="margin:0;line-height:1.9">${esc((x.it.text || '').slice(0, 150))}</p>
        <p class="tiny muted" style="margin-top:4px">${esc(x.cat || '')}</p>
      </button>`).join('')}
    </div>`);
    const sh = sheet('اختر ذكراً', body);
    body.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
      const x = flat[Number(b.dataset.i)];
      onPick(x.it.text || '', x.cat || '');
      sh.close();
    }));
  }
}

/* ====================== عرض كرت جاهز ====================== */
export function openCuratedCard(card) {
  const back = h(`<div class="sheet-backdrop" style="align-items:center">
    <div class="sheet" style="max-width:430px">
      <div class="row between" style="margin-bottom:10px">
        <span class="strong">كرت جاهز</span>
        <button class="icon-btn" data-close>${icon('x', 'icon icon-sm')}</button>
      </div>
      <div style="border-radius:18px;overflow:hidden;background:#000">
        <canvas data-big width="216" height="384" style="width:100%;display:block"></canvas>
      </div>
      <div class="row" style="gap:8px;margin-top:14px">
        <button class="btn btn-primary grow" data-dl>${icon('download', 'icon icon-sm')} تنزيل PNG</button>
        <button class="btn btn-ghost" data-fav>${icon('heart', 'icon icon-sm')}</button>
        <button class="btn btn-ghost" data-edit>${icon('sparkles', 'icon icon-sm')}</button>
      </div>
    </div></div>`);
  document.body.appendChild(back);
  requestAnimationFrame(() => back.classList.add('open'));

  const big = back.querySelector('[data-big]');
  const ctx = big.getContext('2d');
  ctx.scale(big.width / W, big.height / H);
  drawCard(ctx, card);

  const isFav = () => (state.cardFavs || []).includes(card.id);
  const favBtn = back.querySelector('[data-fav]');
  favBtn.style.color = isFav() ? 'var(--gold)' : '';

  const close = () => {
    back.classList.remove('open');
    setTimeout(() => back.remove(), 240);
  };
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('[data-close]')) close();
  });
  favBtn.addEventListener('click', () => {
    const arr = state.cardFavs || [];
    const i = arr.indexOf(card.id);
    if (i >= 0) arr.splice(i, 1); else arr.unshift(card.id);
    state.cardFavs = arr;
    save();
    favBtn.style.color = i >= 0 ? '' : 'var(--gold)';
    toast(i >= 0 ? 'أُزيل من المفضلة' : 'حُفظ في المفضلة');
  });
  back.querySelector('[data-dl]').addEventListener('click', () => {
    const c = canvasFor(card, 1);
    c.toBlob((blob) => {
      download(blob, `baseera-${card.id}.png`);
      toast('تم تنزيل الكرت');
    }, 'image/png');
  });
  back.querySelector('[data-edit]').addEventListener('click', () => {
    close();
    go(`#/cards?bg=${encodeURIComponent(card.bg)}`);
  });
}
