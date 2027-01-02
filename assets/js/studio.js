/* studio.js — استوديو المقطع: آية + تلاوة + خلفية = فيديو/صورة قابلة للتنزيل والمشاركة */

import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { state, setSetting, addPoints, touchStreak } from './store.js';
import { getIndex, getSurah, getReciters, audioUrl, audioUrlSync, reciterName } from './quran.js';
import { go } from './router.js';
import { esc, icon, ar, toast, h, sheet, download, copy, fmtDuration } from './ui.js';
import { drawFrame, drawBackground, BACKGROUNDS, W, H } from './studio-scene.js';

const FPS = 30;
const GAP = 0.35; // ثانية صمت بين الآيات

/* ---------- أدوات الترميز ---------- */
async function pickVideoCodec() {
  if (typeof VideoEncoder === 'undefined') return null;
  const candidates = ['avc1.640032', 'avc1.4D0032', 'avc1.420032', 'avc1.640028', 'avc1.42E028'];
  for (const codec of candidates) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 5_000_000, framerate: FPS });
      if (r.supported) return codec;
    } catch { /* جرّب التالي */ }
  }
  return null;
}

async function pickAudioCodec(sampleRate) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const codec of ['mp4a.40.2', 'mp4a.40.5']) {
    try {
      const r = await AudioEncoder.isConfigSupported({ codec, sampleRate, numberOfChannels: 1, bitrate: 128000 });
      if (r.supported) return codec;
    } catch { /* جرّب التالي */ }
  }
  return null;
}

function pickRecorderMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const list = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const m of list) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch { /* تجاهل */ }
  }
  return null;
}

/* ---------- الصوت ---------- */
async function loadAudio(ayahs, reciter, onProgress) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const buffers = [];
  for (let i = 0; i < ayahs.length; i++) {
    const url = await audioUrl(reciter, ayahs[i].s, ayahs[i].a);
    onProgress?.(i / ayahs.length, `تحميل التلاوة ${i + 1}/${ayahs.length}`);
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`تعذر تحميل الصوت (${res.status})`);
    const arr = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(arr);
    buffers.push(buf);
  }
  const sampleRate = buffers[0].sampleRate;
  const channels = 1;
  const gapSamples = Math.floor(GAP * sampleRate);
  const total = buffers.reduce((s, b) => s + b.length + gapSamples, 0);
  const out = ctx.createBuffer(channels, total, sampleRate);
  const dest = out.getChannelData(0);
  let off = 0;
  for (const b of buffers) {
    const src = b.getChannelData(0);
    const n = Math.min(src.length, b.length);
    dest.set(src.subarray(0, n), off);
    off += b.length + gapSamples;
  }
  // مواضع بداية كل آية
  let acc = 0;
  const starts = buffers.map((b) => {
    const s = acc;
    acc += b.length + gapSamples;
    return s / sampleRate;
  });
  const durations = buffers.map((b) => b.length / sampleRate);
  await ctx.close();
  return { buffer: out, data: dest, sampleRate, starts, durations, totalSec: total / sampleRate };
}

/* ---------- ترميز MP4 عبر WebCodecs ---------- */
async function encodeMP4(canvas, ctx2d, scene, audio, onProgress) {
  const videoCodec = await pickVideoCodec();
  const audioCodec = await pickAudioCodec(audio.sampleRate);
  if (!videoCodec || !audioCodec) throw new Error('WebCodecs غير مدعوم بالكامل');

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    audio: { codec: 'aac', numberOfChannels: 1, sampleRate: audio.sampleRate },
    fastStart: 'in-memory',
  });

  let vError = null;
  let aError = null;
  const venc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { vError = e; },
  });
  venc.configure({ codec: videoCodec, width: W, height: H, bitrate: 5_000_000, framerate: FPS, latencyMode: 'quality' });

  const aenc = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (e) => { aError = e; },
  });
  aenc.configure({ codec: audioCodec, sampleRate: audio.sampleRate, numberOfChannels: 1, bitrate: 128000 });

  // الصوت
  const chunk = 4096;
  const data = audio.data;
  for (let off = 0; off < data.length; off += chunk) {
    const n = Math.min(chunk, data.length - off);
    const buf = new Float32Array(n);
    buf.set(data.subarray(off, off + n));
    const ad = new AudioData({
      format: 'f32-planar',
      sampleRate: audio.sampleRate,
      numberOfFrames: n,
      numberOfChannels: 1,
      timestamp: Math.round((off / audio.sampleRate) * 1e6),
      data: buf,
    });
    aenc.encode(ad);
    ad.close();
    if (aenc.encodeQueueSize > 20) await new Promise((r) => setTimeout(r, 0));
  }
  await aenc.flush();
  if (aError) throw aError;

  // الفيديو
  const frames = Math.ceil(scene.duration * FPS);
  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    drawFrame(ctx2d, scene.frameAt(t));
    const vf = new VideoFrame(canvas, {
      timestamp: Math.round(t * 1e6),
      duration: Math.round((1 / FPS) * 1e6),
    });
    venc.encode(vf, { keyFrame: i % (FPS * 2) === 0 });
    vf.close();
    if (i % 5 === 0) {
      onProgress?.(0.25 + 0.7 * (i / frames), `ترميز الفيديو ${Math.round((i / frames) * 100)}%`);
      await new Promise((r) => setTimeout(r, 0));
    }
    while (venc.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 4));
    }
  }
  await venc.flush();
  if (vError) throw vError;
  muxer.finalize();
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', mime: 'video/mp4', method: `MP4 (${videoCodec.split('.')[0] === 'avc1' ? 'H.264' : 'AVC'} + AAC)` };
}

/* ---------- ترميز عبر MediaRecorder (احتياطي) ---------- */
async function encodeRecorder(canvas, ctx2d, scene, audio, onProgress) {
  const mime = pickRecorderMime();
  if (!mime) throw new Error('لا يوجد مسجّل فيديو مدعوم في هذا المتصفح');
  const stream = canvas.captureStream(FPS);
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const actx = new Ctx({ sampleRate: audio.sampleRate });
  const dest = actx.createMediaStreamDestination();
  const src = actx.createBufferSource();
  src.buffer = audio.buffer;
  src.connect(dest);
  const track = dest.stream.getAudioTracks()[0];
  if (track) stream.addTrack(track);

  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_500_000, audioBitsPerSecond: 128000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((resolve) => { rec.onstop = resolve; });

  const start = performance.now();
  rec.start(200);
  src.start();
  await new Promise((resolve) => {
    function frame() {
      const t = (performance.now() - start) / 1000;
      drawFrame(ctx2d, scene.frameAt(Math.min(t, scene.duration)));
      onProgress?.(0.3 + 0.6 * Math.min(1, t / scene.duration), `تسجيل الفيديو ${Math.round(Math.min(1, t / scene.duration) * 100)}%`);
      if (t >= scene.duration + 0.15) { resolve(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  rec.stop();
  await done;
  try { src.stop(); } catch { /* تجاهل */ }
  try { await actx.close(); } catch { /* تجاهل */ }
  const type = mime.split(';')[0];
  const ext = type.includes('mp4') ? 'mp4' : 'webm';
  return { blob: new Blob(chunks, { type }), ext, mime: type, method: `${ext.toUpperCase()} (${mime.split(';')[1] || 'افتراضي'})` };
}

/* ====================== نطاقات التحديد ====================== */
let PAGES = null;
async function pagesIndex() {
  if (PAGES) return PAGES;
  try {
    const res = await fetch(new URL('data/quran/pages.json', document.baseURI).href);
    PAGES = res.ok ? (await res.json()).pages || [] : [];
  } catch { PAGES = []; }
  return PAGES;
}

/** يحوّل الاختيار (صفحة/حزب/جزء/المصحف كله) إلى نطاقات [سورة، من، إلى] */
async function partsFor(p) {
  const pages = await pagesIndex();
  const merge = (rows) => {
    const out = [];
    rows.forEach(([s, a, b]) => {
      const last = out[out.length - 1];
      if (last && last.s === s && a <= last.b + 1) last.b = Math.max(last.b, b);
      else out.push({ s, a, b });
    });
    return out;
  };
  if (p.mode === 'single' || p.mode === 'range') return [{ s: p.s, a: p.a, b: p.mode === 'single' ? p.a : p.b }];
  if (p.mode === 'custom') {
    const out = [];
    const cs = Math.min(p.cs, p.ce);
    const ce = Math.max(p.cs, p.ce);
    for (let s2 = cs; s2 <= ce; s2++) {
      const su = await getSurah(s2);
      const from = s2 === p.cs ? p.ca : 1;
      const to = s2 === p.ce ? p.cb : su.ayahs.length;
      if (to >= from) out.push({ s: s2, a: from, b: to });
    }
    return out.length ? out : [{ s: p.s, a: p.a, b: p.b }];
  }
  if (p.mode === 'surah') return [{ s: p.s, a: 1, b: 0 }];
  if (p.mode === 'page') {
    const pg = pages.find((x) => x.p === Number(p.target));
    return pg ? merge(pg.r) : [{ s: p.s, a: p.a, b: p.b }];
  }
  if (p.mode === 'hizb') return merge(pages.filter((x) => x.h === Number(p.target)).flatMap((x) => x.r));
  if (p.mode === 'juz') return merge(pages.filter((x) => x.j === Number(p.target)).flatMap((x) => x.r));
  if (p.mode === 'all') return merge(pages.flatMap((x) => x.r));
  return [{ s: p.s, a: p.a, b: p.b }];
}

/* ====================== الواجهة ====================== */
export async function renderStudio(el, params) {
  const idx = await getIndex();
  const recs = await getReciters();

  const p = {
    s: Number(params.get('s')) || 1,
    a: Number(params.get('a')) || 1,
    b: Number(params.get('b')) || 3,
    r: params.get('r') || state.settings.reciter || recs.default,
    bg: params.get('bg') || 'night',
    rep: Math.min(10, Math.max(1, Number(params.get('rep')) || Number(state.settings.repeat) || 1)),
    mode: params.get('mode') || 'range',
    target: Number(params.get('target')) || 0,
    cs: Number(params.get('cs')) || 1,
    ca: Number(params.get('ca')) || 1,
    ce: Number(params.get('ce')) || 1,
    cb: Number(params.get('cb')) || 7,
  };
  if (!['single', 'range', 'custom', 'surah', 'page', 'hizb', 'juz', 'all'].includes(p.mode)) p.mode = 'range';
  if (!recs.reciters.some((x) => x.id === p.r)) p.r = recs.default;

  let surah = await getSurah(p.s);
  p.b = Math.min(Math.max(p.b, p.a), surah.ayahs.length);
  let userImage = null;
  let userImageUrl = '';
  let rafId = 0;
  let previewing = false;

  el.innerHTML = `
    <div class="wrap fade-in">
      <div class="page-head row between" style="align-items:flex-end">
        <div>
          <h1 class="page-title">استوديو المقطع</h1>
          <p class="page-sub">اختر الآيات والقارئ والخلفية… ثم نزّل مقطعاً أو صورة جاهزة</p>
        </div>
        <button class="icon-btn" data-share-link title="مشاركة الرابط">${icon('share')}</button>
      </div>

      <div class="studio-stage" style="margin-top:12px">
        <canvas data-canvas width="${W}" height="${H}"></canvas>
      </div>

      <div class="row" style="gap:8px;margin-top:12px;justify-content:center;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" data-preview>${icon('play', 'icon icon-sm')} معاينة</button>
        <button class="btn btn-primary btn-sm" data-video>${icon('film', 'icon icon-sm')} تنزيل الفيديو</button>
        <button class="btn btn-ghost btn-sm" data-image>${icon('image', 'icon icon-sm')} تنزيل صورة</button>
        <button class="btn btn-ghost btn-sm" data-share>${icon('share', 'icon icon-sm')} مشاركة</button>
      </div>

      <div class="card pad" style="margin-top:16px">
        <div class="field">
          <label>نطاق التحديد</label>
          <div class="row wrap-gap" style="gap:6px">
            ${[['single', 'آية واحدة'], ['range', 'من آية إلى آية'], ['custom', 'مخصص'], ['surah', 'سورة كاملة'], ['page', 'صفحة'], ['hizb', 'حزب'], ['juz', 'جزء'], ['all', 'القرآن كامل']]
              .map(([k, l]) => `<button class="chip ${p.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="field" style="margin-top:12px" data-target-wrap ${['page', 'hizb', 'juz'].includes(p.mode) ? '' : 'hidden'}>
          <label data-target-label>رقم ${p.mode === 'hizb' ? 'الحزب' : p.mode === 'juz' ? 'الجزء' : 'الصفحة'}</label>
          <input class="input" type="number" min="1" max="${p.mode === 'hizb' ? 60 : p.mode === 'juz' ? 30 : 604}" data-target value="${p.target || 1}">
        </div>
        <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:12px" data-range-row ${['single', 'range'].includes(p.mode) ? '' : 'hidden'}>
          <div class="field grow" style="min-width:150px">
            <label>السورة</label>
            <div class="select-wrap">
              <select class="select" data-surah>
                ${idx.map((s) => `<option value="${s.n}" ${s.n === p.s ? 'selected' : ''}>${s.n}. ${esc(s.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field" style="width:96px">
            <label>من آية</label>
            <input class="input" type="number" min="1" data-from value="${p.a}">
          </div>
          <div class="field" style="width:96px" data-to-wrap ${p.mode === 'single' ? 'hidden' : ''}>
            <label>إلى آية</label>
            <input class="input" type="number" min="1" data-to value="${p.b}">
          </div>
        </div>
        <div class="col" data-custom-wrap ${p.mode === 'custom' ? '' : 'hidden'} style="gap:10px;margin-top:12px">
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <div class="field grow" style="min-width:130px"><label>تحديد البداية — سورة</label>
              <div class="select-wrap"><select class="select" data-cs>
                ${idx.map((s2) => `<option value="${s2.n}" ${s2.n === p.cs ? 'selected' : ''}>${s2.n}. ${esc(s2.name)}</option>`).join('')}
              </select></div>
            </div>
            <div class="field" style="width:92px"><label>آية</label><input class="input" type="number" min="1" data-ca value="${p.ca}"></div>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <div class="field grow" style="min-width:130px"><label>تحديد النهاية — سورة</label>
              <div class="select-wrap"><select class="select" data-ce>
                ${idx.map((s2) => `<option value="${s2.n}" ${s2.n === p.ce ? 'selected' : ''}>${s2.n}. ${esc(s2.name)}</option>`).join('')}
              </select></div>
            </div>
            <div class="field" style="width:92px"><label>آية</label><input class="input" type="number" min="1" data-cb value="${p.cb}"></div>
          </div>
        </div>
        <p class="tiny muted" data-range-hint style="margin-top:8px"></p>

        <div class="field" style="margin-top:12px">
          <label>عدد مرات التكرار</label>
          <div class="row wrap-gap" style="gap:6px">
            ${[1, 2, 3, 5, 10].map((n) => `<button class="chip ${p.rep === n ? 'on' : ''}" data-rep="${n}">${n === 1 ? 'مرة' : '×' + n}</button>`).join('')}
          </div>
        </div>

        <div class="field" style="margin-top:12px">
          <label>القارئ</label>
          <div class="select-wrap">
            <select class="select" data-reciter>
              ${recs.reciters.map((r) => `<option value="${r.id}" ${r.id === p.r ? 'selected' : ''}>${esc(r.name)}${r.star ? ' ★' : ''}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field" style="margin-top:14px">
          <label>الخلفية</label>
          <div class="bg-grid" data-bgs></div>
          <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" data-upload>${icon('image', 'icon icon-sm')} صورة من جهازك</button>
            <input type="file" accept="image/*" data-file hidden>
            <span class="tiny muted" data-est>—</span>
          </div>
        </div>

        <div class="progress" style="margin-top:14px"><i data-bar style="width:0%"></i></div>
        <p class="small muted" data-status style="margin-top:6px">جاهز</p>
        <p class="export-note" style="margin-top:8px" data-note></p>
      </div>

      <div class="card pad" style="margin-top:12px">
        <p class="small muted" style="line-height:1.9">
          الفيديو يُصنع داخل جهازك بالكامل (بدون سيرفر). الصوت يُحمَّل عند أول إنشاء.
          الصيغة المتاحة تظهر أعلى الزر بعد أول تجربة — MP4 هو الأنسب للمشاركة والتشغيل على الهواتف.
        </p>
      </div>
    </div>`;

  const canvas = el.querySelector('[data-canvas]');
  const ctx = canvas.getContext('2d');
  const bar = el.querySelector('[data-bar]');
  const statusEl = el.querySelector('[data-status]');
  const estEl = el.querySelector('[data-est]');
  const noteEl = el.querySelector('[data-note]');
  const bgGrid = el.querySelector('[data-bgs]');

  /* الخطوط */
  try {
    await Promise.all([
      document.fonts.load('700 80px Amiri'),
      document.fonts.load('500 40px Cairo'),
      document.fonts.load('800 40px Cairo'),
    ]);
  } catch { /* تجاهل */ }

  let list = [];

  async function refreshList() {
    const parts = await partsFor(p);
    const out = [];
    for (const pt of parts) {
      const su = await getSurah(pt.s);
      const end = pt.b || su.ayahs.length;
      su.ayahs.filter((x) => x.n >= pt.a && x.n <= end).forEach((x) => {
        out.push({ s: pt.s, a: x.n, n: x.n, t: x.t, sn: su.name });
      });
    }
    list = out;
    const hint = el.querySelector('[data-range-hint]');
    if (hint) {
      const parts2 = parts.length;
      const total = list.length;
      let label = '';
      if (p.mode === 'page') label = `الصفحة ${p.target || 1}`;
      else if (p.mode === 'hizb') label = `الحزب ${p.target || 1}`;
      else if (p.mode === 'juz') label = `الجزء ${p.target || 1}`;
      else if (p.mode === 'all') label = 'القرآن كامل';
      else if (p.mode === 'surah') label = `سورة ${surah.name}`;
      hint.textContent = `${label ? label + ' — ' : ''}${ar(total)} آية${parts2 > 1 ? ` في ${ar(parts2)} مقاطع` : ''}`;
      if (total > 300) hint.textContent += ' • المقطع طويل جداً، جرّب نطاقاً أصغر';
    }
    updateEstimate();
    drawStatic();
  }

  const rangeLabel = () => {
    if (p.mode === 'page') return `الصفحة ${p.target || 1}`;
    if (p.mode === 'hizb') return `الحزب ${p.target || 1}`;
    if (p.mode === 'juz') return `الجزء ${p.target || 1}`;
    if (p.mode === 'all') return 'القرآن كامل';
    if (p.mode === 'custom') return `من ${p.cs}:${p.ca} إلى ${p.ce}:${p.cb}`;
    if (p.mode === 'surah') return `سورة ${surah.name}`;
    if (p.a === p.b) return `الآية ${p.a}`;
    return `الآيات ${p.a}–${p.b}`;
  };
  const currentAyahs = () => list;

  function frameAt(t) {
    const ayahs = currentAyahs();
    const per = 4.5; // ثوانٍ تقديرية لكل آية في المعاينة
    const idxA = Math.min(ayahs.length - 1, Math.floor(t / per));
    const ay = ayahs[Math.max(0, idxA)];
    return {
      t,
      bg: p.bg,
      userImage,
      ayah: ay,
      surahName: (ay && ay.sn) || surah.name,
      rangeLabel: rangeLabel(),
      reciterName: reciterName(p.r),
    };
  }

  function drawStatic(t = 0.6) {
    drawFrame(ctx, { ...frameAt(t), t });
  }

  /* الخلفيات */
  function drawBgs() {
    bgGrid.innerHTML = '';
    const items = [...BACKGROUNDS, ...(userImage ? [{ id: 'user', name: 'صورتك' }] : [])];
    items.forEach((b) => {
      const div = document.createElement('button');
      div.className = `bg-thumb ${p.bg === b.id ? 'on' : ''}`;
      const c = document.createElement('canvas');
      c.width = 180;
      c.height = 320;
      const cx = c.getContext('2d');
      // نرسم خلفية مصغّرة بأبعاد صغيرة
      cx.save();
      cx.scale(180 / W, 320 / H);
      drawBackground(cx, b.id, 0.4, userImage);
      cx.restore();
      div.appendChild(c);
      const label = document.createElement('span');
      label.className = 'bg-label';
      label.textContent = b.name;
      div.appendChild(label);
      div.addEventListener('click', () => {
        p.bg = b.id;
        drawBgs();
        drawStatic();
      });
      bgGrid.appendChild(div);
    });
  }

  function updateEstimate() {
    const n = Math.max(1, list.length);
    const total = n * p.rep;
    estEl.textContent = `${ar(n)} ${n === 1 ? 'آية' : 'آيات'} × ${ar(p.rep)} = ${ar(total)} مقطع صوتي • تقدير المدة ${ar(Math.round(total * 8))} ثانية`;
  }

  function syncUrl() {
    const url = new URL(location.href);
    url.hash = `#/studio?s=${p.s}&a=${p.a}&b=${p.b}&r=${encodeURIComponent(p.r)}&bg=${p.bg}&rep=${p.rep}&mode=${p.mode}&target=${p.target || 0}&cs=${p.cs}&ca=${p.ca}&ce=${p.ce}&cb=${p.cb}`;
    history.replaceState(null, '', url);
  }

  async function refreshSurah() {
    surah = await getSurah(p.s);
    p.a = Math.min(Math.max(1, p.a), surah.ayahs.length);
    p.b = Math.min(Math.max(p.a, p.b), surah.ayahs.length);
    el.querySelector('[data-from]').value = p.a;
    el.querySelector('[data-to]').value = p.b;
    await refreshList();
    updateEstimate();
    drawStatic();
    syncUrl();
  }

  /* ---------- المعاينة ---------- */
  function stopPreview() {
    previewing = false;
    cancelAnimationFrame(rafId);
    const a = document.getElementById('audio');
    a.pause();
    el.querySelector('[data-preview]').innerHTML = `${icon('play', 'icon icon-sm')} معاينة`;
    drawStatic();
  }

  el.querySelector('[data-preview]').addEventListener('click', async () => {
    if (previewing) { stopPreview(); return; }
    previewing = true;
    el.querySelector('[data-preview]').innerHTML = `${icon('pause', 'icon icon-sm')} إيقاف`;
    const ayahs = currentAyahs();
    const url = audioUrlSync(p.r, ayahs[0].s, ayahs[0].n);
    const a = document.getElementById('audio');
    a.src = url;
    a.onended = () => stopPreview();
    a.play().catch(() => toast('تعذر تشغيل المعاينة'));
    const t0 = performance.now();
    function loop() {
      if (!previewing) return;
      const t = (performance.now() - t0) / 1000;
      drawFrame(ctx, { ...frameAt(t), t });
      rafId = requestAnimationFrame(loop);
    }
    loop();
  });

  /* ---------- الفيديو ---------- */
  el.querySelector('[data-video]').addEventListener('click', async () => {
    const btn = el.querySelector('[data-video]');
    btn.disabled = true;
    const setProgress = (v, msg) => {
      bar.style.width = `${Math.round(v * 100)}%`;
      if (msg) statusEl.textContent = msg;
    };
    try {
      stopPreview();
      setProgress(0.02, 'تجهيز المشهد…');
      const base = currentAyahs().map((a) => ({ s: a.s, a: a.n, t: a.t, n: a.n }));
      const ayahs = [];
      for (let i = 0; i < p.rep; i++) ayahs.push(...base);
      const audio = await loadAudio(ayahs, p.r, (v, m) => setProgress(0.02 + v * 0.18, m));
      if (audio.totalSec > 120) toast('المقطع طويل (أكثر من دقيقتين) — قد يستغرق وقتاً', 4000);
      setProgress(0.22, 'تجهيز الصوت…');

      const scene = {
        duration: audio.totalSec + 1.2,
        starts: audio.starts,
        frameAt: (t) => {
          let i = 0;
          for (let k = 0; k < audio.starts.length; k++) if (t >= audio.starts[k]) i = k;
          const ay = ayahs[Math.min(i, ayahs.length - 1)];
          return {
            t,
            bg: p.bg,
            userImage,
            ayah: { n: ay.n, t: ay.t },
            surahName: ay.sn || surah.name,
            rangeLabel: rangeLabel(),
            reciterName: reciterName(p.r),
          };
        },
      };

      let result;
      try {
        result = await encodeMP4(canvas, ctx, scene, audio, setProgress);
      } catch (e) {
        console.warn('تعذر MP4 عبر WebCodecs، سنستخدم المسجّل', e);
        setProgress(0.25, 'استخدام المسجّل المدمج…');
        result = await encodeRecorder(canvas, ctx, scene, audio, setProgress);
      }
      setProgress(1, 'تم');
      const name = `baseera-${p.s}-${p.a}-${p.b}.${result.ext}`;
      download(result.blob, name);
      noteEl.textContent = `الصيغة: ${result.method} • الحجم: ${(result.blob.size / 1048576).toFixed(1)} م.ب`;
      statusEl.textContent = 'تم إنشاء المقطع وتنزيله ✅';
      addPoints(5);
      touchStreak();
      toast('تم تنزيل المقطع');
      // نحتفظ بآخر ملف للمشاركة
      lastFile = { blob: result.blob, name, mime: result.mime };
    } catch (e) {
      console.error(e);
      statusEl.textContent = `تعذر إنشاء الفيديو: ${e.message || e}`;
      bar.style.width = '0%';
      toast('تعذر إنشاء الفيديو — جرّب «تنزيل صورة»');
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- الصورة ---------- */
  el.querySelector('[data-image]').addEventListener('click', () => {
    stopPreview();
    drawFrame(ctx, { ...frameAt(0.6), t: 0.6 });
    canvas.toBlob((blob) => {
      download(blob, `baseera-${p.s}-${p.a}-${p.b}.png`);
      toast('تم تنزيل الصورة');
      addPoints(2);
    }, 'image/png');
  });

  /* ---------- المشاركة ---------- */
  let lastFile = null;
  const shareLink = () => {
    const url = new URL(location.href);
    url.hash = `#/studio?s=${p.s}&a=${p.a}&b=${p.b}&r=${encodeURIComponent(p.r)}&bg=${p.bg}&rep=${p.rep}&mode=${p.mode}&target=${p.target || 0}&cs=${p.cs}&ca=${p.ca}&ce=${p.ce}&cb=${p.cb}`;
    return url.href;
  };

  el.querySelector('[data-share]').addEventListener('click', async () => {
    const link = shareLink();
    const files = lastFile ? [new File([lastFile.blob], lastFile.name, { type: lastFile.mime })] : [];
    if (navigator.canShare && files.length && navigator.canShare({ files })) {
      try {
        await navigator.share({ files, title: 'مقطع من بصيرة', text: `مقطع من سورة ${surah.name} — ${rangeLabel()}\n${link}` });
        return;
      } catch { /* أُلغي أو فشل */ }
    }
    if (!lastFile && navigator.share) {
      try {
        await navigator.share({ title: 'مقطع من بصيرة', text: `مقطع من سورة ${surah.name} — ${rangeLabel()}`, url: link });
        return;
      } catch { /* تجاهل */ }
    }
    const ok = await copy(link);
    toast(ok ? 'تم نسخ رابط المقطع — أرسله لمن تشاء' : 'تعذر النسخ');
  });

  el.querySelector('[data-share-link]').addEventListener('click', async () => {
    const ok = await copy(shareLink());
    toast(ok ? 'تم نسخ رابط المقطع' : 'تعذر النسخ');
  });

  /* ---------- المدخلات ---------- */
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', async () => {
    p.mode = b.dataset.mode;
    el.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
    el.querySelector('[data-target-wrap]').hidden = !['page', 'hizb', 'juz'].includes(p.mode);
    const label = el.querySelector('[data-target-label]');
    if (label) label.textContent = `رقم ${p.mode === 'hizb' ? 'الحزب' : p.mode === 'juz' ? 'الجزء' : 'الصفحة'}`;
    const tInp = el.querySelector('[data-target]');
    if (tInp) {
      tInp.max = p.mode === 'hizb' ? 60 : p.mode === 'juz' ? 30 : 604;
      if (!p.target) p.target = 1;
      tInp.value = p.target;
    }
    el.querySelector('[data-range-row]').hidden = !['single', 'range'].includes(p.mode);
    const cw = el.querySelector('[data-custom-wrap]');
    if (cw) cw.hidden = p.mode !== 'custom';
    el.querySelector('[data-to-wrap]').hidden = p.mode === 'single';
    syncUrl();
    await refreshList();
  }));
  ['cs', 'ce'].forEach((k) => el.querySelector(`[data-${k}]`)?.addEventListener('change', async (e) => {
    p[k] = Number(e.target.value) || 1;
    syncUrl();
    await refreshList();
  }));
  ['ca', 'cb'].forEach((k) => el.querySelector(`[data-${k}]`)?.addEventListener('change', async (e) => {
    p[k] = Math.max(1, Number(e.target.value) || 1);
    syncUrl();
    await refreshList();
  }));
  el.querySelector('[data-target]')?.addEventListener('change', async (e) => {
    const max = p.mode === 'hizb' ? 60 : p.mode === 'juz' ? 30 : 604;
    p.target = Math.min(max, Math.max(1, Number(e.target.value) || 1));
    e.target.value = p.target;
    syncUrl();
    await refreshList();
  });
  el.querySelector('[data-surah]').addEventListener('change', async (e) => {
    p.s = Number(e.target.value);
    p.a = 1;
    p.b = 3;
    await refreshSurah();
  });
  el.querySelector('[data-from]').addEventListener('change', async (e) => {
    p.a = Math.max(1, Number(e.target.value) || 1);
    if (p.b < p.a) p.b = p.a;
    await refreshSurah();
  });
  el.querySelector('[data-to]').addEventListener('change', async (e) => {
    p.b = Math.max(p.a, Number(e.target.value) || p.a);
    await refreshSurah();
  });
  el.querySelectorAll('[data-rep]').forEach((b) => b.addEventListener('click', () => {
    p.rep = Number(b.dataset.rep);
    setSetting('repeat', p.rep);
    el.querySelectorAll('[data-rep]').forEach((x) => x.classList.toggle('on', x === b));
    updateEstimate();
    drawStatic();
    syncUrl();
  }));
  el.querySelector('[data-reciter]').addEventListener('change', (e) => {
    p.r = e.target.value;
    setSetting('reciter', p.r);
    drawStatic();
    syncUrl();
  });
  el.querySelector('[data-upload]').addEventListener('click', () => el.querySelector('[data-file]').click());
  el.querySelector('[data-file]').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      userImage = img;
      p.bg = 'user';
      drawBgs();
      drawStatic();
      syncUrl();
      toast('تم استخدام صورتك كخلفية');
    };
    img.onerror = () => toast('تعذر قراءة الصورة');
    userImageUrl = URL.createObjectURL(f);
    img.src = userImageUrl;
  });

  drawBgs();
  await refreshList();
  syncUrl();

  // تنظيف عند مغادرة الصفحة
  window.addEventListener('hashchange', function cleanup() {
    stopPreview();
    window.removeEventListener('hashchange', cleanup);
  }, { once: true });
}
